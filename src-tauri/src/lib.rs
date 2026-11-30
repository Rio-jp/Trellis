mod plantuml;

use std::path::PathBuf;
use std::sync::Mutex;

use base64::Engine as _;
use plantuml::{Engine, EngineStatus, LayoutEngine, RenderResult};
use tauri::{Manager, State};

const WARMUP_ROUNDS: usize = 12;
const WARMUP_SAMPLES: [&str; 3] = [
    "@startuml\nclass A {\n  +x : int\n  +f() : void\n}\ninterface B\nA ..|> B\nA \"1\" o-- \"*\" C : has\n@enduml\n",
    "@startuml\nactor U\nparticipant S\nU -> S : req\nalt ok\n  S --> U : res\nelse ng\n  S --> U : err\nend\n@enduml\n",
    "@startuml\nobject o {\n  a = 1\n}\nmap m {\n  k => v\n}\no --> m\n@enduml\n",
];

struct AppState {
    engine: Mutex<Engine>,
    launch_file: Mutex<Option<String>>,
}

#[tauri::command]
async fn render(
    app: tauri::AppHandle,
    source: String,
    layout: Option<LayoutEngine>,
) -> Result<RenderResult, String> {
    // Rendering is blocking I/O against the child process; keep it off the main thread.
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let mut engine = state.engine.lock().map_err(|_| "engine lock poisoned".to_string())?;
        engine.render(&source, layout.unwrap_or_default())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn engine_status(state: State<'_, AppState>) -> Result<EngineStatus, String> {
    let mut engine = state.engine.lock().map_err(|_| "engine lock poisoned".to_string())?;
    Ok(engine.status())
}

#[tauri::command]
fn configure_engine(state: State<'_, AppState>, java_path: Option<String>) -> Result<(), String> {
    let mut engine = state.engine.lock().map_err(|_| "engine lock poisoned".to_string())?;
    engine.set_java_override(java_path.filter(|s| !s.trim().is_empty()).map(PathBuf::from));
    Ok(())
}

#[tauri::command]
fn restart_engine(state: State<'_, AppState>) -> Result<(), String> {
    let mut engine = state.engine.lock().map_err(|_| "engine lock poisoned".to_string())?;
    engine.shutdown();
    Ok(())
}

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("{path}: {e}"))?;
    // Accept UTF-8 with or without BOM.
    let bytes = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&bytes);
    Ok(String::from_utf8_lossy(bytes).into_owned())
}

/// Extensions the app may write as text (diagram sources and SVG export). Writing is
/// limited so that the webview can never drop an executable or script onto the disk.
const TEXT_EXTENSIONS: &[&str] = &["puml", "plantuml", "pu", "iuml", "wsd", "txt", "md", "svg"];
/// Extensions the app may write as binary (PNG export).
const BINARY_EXTENSIONS: &[&str] = &["png"];

fn check_writable(path: &str, allowed: &[&str]) -> Result<(), String> {
    let ext = std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase());
    match ext {
        Some(e) if allowed.contains(&e.as_str()) => Ok(()),
        // A file without an extension is not executable on Windows.
        None if allowed == TEXT_EXTENSIONS => Ok(()),
        _ => Err(format!("{path}: saving files of this type is not allowed")),
    }
}

#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    check_writable(&path, TEXT_EXTENSIONS)?;
    std::fs::write(&path, contents).map_err(|e| format!("{path}: {e}"))
}

#[tauri::command]
fn write_base64_file(path: String, data: String) -> Result<(), String> {
    check_writable(&path, BINARY_EXTENSIONS)?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.as_bytes())
        .map_err(|e| e.to_string())?;
    std::fs::write(&path, bytes).map_err(|e| format!("{path}: {e}"))
}

/// The portable edition (zip) is marked by this file next to the executable. It keeps its
/// data next to the executable and cannot update itself, so it only offers the download page.
const PORTABLE_MARKER: &str = "trellis.portable";
const DOWNLOAD_PAGE: &str = "https://github.com/Rio-jp/Trellis/releases/latest";

fn exe_dir() -> Option<PathBuf> {
    std::env::current_exe().ok().and_then(|p| p.parent().map(simplify_path_ref))
}

fn simplify_path_ref(p: &std::path::Path) -> PathBuf {
    simplify_path(p.to_path_buf())
}

fn is_portable() -> bool {
    exe_dir().map(|d| d.join(PORTABLE_MARKER).is_file()).unwrap_or(false)
}

/// "portable" or "installer".
#[tauri::command]
fn app_edition() -> &'static str {
    if is_portable() {
        "portable"
    } else {
        "installer"
    }
}

/// Opens the download page of the latest release in the default browser (fixed URL only).
#[tauri::command]
fn open_download_page() -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", DOWNLOAD_PAGE])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    {
        std::process::Command::new("xdg-open").arg(DOWNLOAD_PAGE).spawn().map(|_| ()).map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn take_launch_file(state: State<'_, AppState>) -> Option<String> {
    state.launch_file.lock().ok().and_then(|mut f| f.take())
}

fn resolve_jar(app: &tauri::AppHandle) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(dir) = app.path().resource_dir() {
        candidates.push(dir.join("plantuml.jar"));
        candidates.push(dir.join("resources").join("plantuml.jar"));
    }
    // `tauri dev`: fall back to the source tree.
    candidates.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources").join("plantuml.jar"));
    candidates.into_iter().find(|p| p.exists()).map(simplify_path)
}

/// Converts Windows verbatim paths (`\\?\E:\...`) into regular ones.
/// Java cannot open a jar given as a verbatim path.
fn simplify_path(path: PathBuf) -> PathBuf {
    let s = path.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{rest}"));
    }
    if let Some(rest) = s.strip_prefix(r"\\?\") {
        if rest.as_bytes().get(1) == Some(&b':') {
            return PathBuf::from(rest);
        }
    }
    path
}

#[cfg(test)]
mod tests {
    use super::{check_writable, simplify_path, BINARY_EXTENSIONS, TEXT_EXTENSIONS};
    use std::path::PathBuf;

    #[test]
    fn only_document_types_are_writable() {
        assert!(check_writable("C:/a/diagram.puml", TEXT_EXTENSIONS).is_ok());
        assert!(check_writable("C:/a/DIAGRAM.PUML", TEXT_EXTENSIONS).is_ok());
        assert!(check_writable("C:/a/export.svg", TEXT_EXTENSIONS).is_ok());
        assert!(check_writable("C:/a/noext", TEXT_EXTENSIONS).is_ok());
        assert!(check_writable("C:/a/run.bat", TEXT_EXTENSIONS).is_err());
        assert!(check_writable("C:/a/java.exe", TEXT_EXTENSIONS).is_err());
        assert!(check_writable("C:/a/script.ps1", TEXT_EXTENSIONS).is_err());
        assert!(check_writable("C:/a/image.png", BINARY_EXTENSIONS).is_ok());
        assert!(check_writable("C:/a/java.exe", BINARY_EXTENSIONS).is_err());
        assert!(check_writable("C:/a/noext", BINARY_EXTENSIONS).is_err());
    }

    #[test]
    fn strips_verbatim_prefix() {
        assert_eq!(simplify_path(PathBuf::from(r"\\?\E:\a\plantuml.jar")), PathBuf::from(r"E:\a\plantuml.jar"));
        assert_eq!(simplify_path(PathBuf::from(r"\\?\UNC\srv\share\x.jar")), PathBuf::from(r"\\srv\share\x.jar"));
        assert_eq!(simplify_path(PathBuf::from(r"E:\a\b.jar")), PathBuf::from(r"E:\a\b.jar"));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let launch_file = std::env::args()
        .skip(1)
        .find(|a| !a.starts_with('-') && std::path::Path::new(a).is_file());

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(move |app| {
            // The main window is created here (not from tauri.conf.json) so that the portable
            // edition can keep its WebView data (settings, open tabs) next to the executable.
            let window_config = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .cloned()
                .ok_or("main window config missing")?;
            let mut builder = tauri::WebviewWindowBuilder::from_config(app.handle(), &window_config)?;
            if is_portable() {
                if let Some(dir) = exe_dir() {
                    builder = builder.data_directory(dir.join("data"));
                }
            }
            builder.build()?;

            let jar = resolve_jar(app.handle());
            app.manage(AppState {
                engine: Mutex::new(Engine::new(jar)),
                launch_file: Mutex::new(launch_file.clone()),
            });
            // Warm up the JVM in the background so the first real render is fast.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                // Start the JVM, then let the JIT compile the hot paths of the common
                // diagram types. The lock is released between samples so that a real
                // render request never waits for more than one warm-up render.
                let state = handle.state::<AppState>();
                for i in 0..WARMUP_ROUNDS {
                    let sample = WARMUP_SAMPLES[i % WARMUP_SAMPLES.len()];
                    let Ok(mut engine) = state.engine.lock() else { return };
                    if engine.render(sample, LayoutEngine::Auto).is_err() {
                        return;
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            render,
            engine_status,
            configure_engine,
            restart_engine,
            read_text_file,
            write_text_file,
            write_base64_file,
            take_launch_file,
            app_edition,
            open_download_page
        ])
        .build(tauri::generate_context!())
        .expect("error while building Trellis")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                if let Ok(mut engine) = app.state::<AppState>().engine.lock() {
                    engine.shutdown();
                }
            }
        });
}
