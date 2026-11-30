//! Long-running PlantUML engine.
//!
//! PlantUML is started once in `-pipe` mode and kept alive, so every render
//! after the first one avoids the JVM start-up cost. Each request is a single
//! `@startxxx ... @endxxx` block written to stdin; the response is read from
//! stdout until the configured delimiter line appears.

use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::collections::VecDeque;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;

/// Error messages the UI recognizes and shows translated (keep in sync with the frontend).
pub const ERR_JAVA_NOT_FOUND: &str = "Java was not found.";
pub const ERR_JAR_NOT_FOUND: &str = "The PlantUML engine (plantuml.jar) was not found.";

/// Only accept `java.exe` / `javaw.exe` as a custom Java, so the setting cannot be used
/// to start an arbitrary program.
pub fn is_java_executable(path: &Path) -> bool {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("").to_ascii_lowercase();
    if cfg!(windows) {
        name == "java.exe" || name == "javaw.exe"
    } else {
        name == "java"
    }
}

const DELIMITER: &str = "TRELLIS_END_OF_DIAGRAM_7F3A";
const RENDER_TIMEOUT: Duration = Duration::from_secs(45);

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum LayoutEngine {
    /// Graphviz if `dot` is available, otherwise Smetana.
    #[default]
    Auto,
    /// Pure-Java port of Graphviz bundled in PlantUML (always offline).
    Smetana,
    /// External Graphviz `dot` executable.
    Graphviz,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderResult {
    pub svg: String,
    /// 0-based line (relative to the submitted source) reported by PlantUML.
    pub error_line: Option<i64>,
    pub error_message: Option<String>,
    /// Number of lines Trellis injected after the `@start` line.
    pub line_offset: i64,
    pub elapsed_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineStatus {
    pub java: Option<String>,
    pub jar: Option<String>,
    pub graphviz: Option<String>,
    pub running: bool,
}

struct EngineProcess {
    child: Child,
    stdin: ChildStdin,
    stdout_rx: Receiver<String>,
    /// Last lines written to stderr, used to explain unexpected exits.
    stderr_tail: Arc<Mutex<VecDeque<String>>>,
}

impl EngineProcess {
    fn is_alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    fn kill(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }

    /// Describes why the process stopped: exit code and the tail of stderr.
    fn diagnose(&mut self) -> String {
        // Give the process a moment to exit and flush stderr.
        let deadline = Instant::now() + Duration::from_millis(1500);
        let mut status = None;
        while Instant::now() < deadline {
            if let Ok(Some(s)) = self.child.try_wait() {
                status = Some(s);
                break;
            }
            thread::sleep(Duration::from_millis(50));
        }
        thread::sleep(Duration::from_millis(100));
        let mut msg = match status.and_then(|s| s.code()) {
            Some(code) => format!("The PlantUML process exited (exit code {code})."),
            None => "The PlantUML process stopped responding.".to_string(),
        };
        if let Ok(tail) = self.stderr_tail.lock() {
            if !tail.is_empty() {
                msg.push_str("\n");
                msg.push_str(&tail.iter().cloned().collect::<Vec<_>>().join("\n"));
            }
        }
        msg
    }
}

impl Drop for EngineProcess {
    fn drop(&mut self) {
        self.kill();
    }
}

pub struct Engine {
    jar: Option<PathBuf>,
    java_override: Option<PathBuf>,
    process: Option<EngineProcess>,
}

impl Engine {
    pub fn new(jar: Option<PathBuf>) -> Self {
        Self { jar, java_override: None, process: None }
    }

    pub fn set_java_override(&mut self, java: Option<PathBuf>) {
        if self.java_override != java {
            self.java_override = java;
            self.shutdown();
        }
    }

    pub fn shutdown(&mut self) {
        if let Some(mut p) = self.process.take() {
            p.kill();
        }
    }

    pub fn status(&mut self) -> EngineStatus {
        let running = self.process.as_mut().map(|p| p.is_alive()).unwrap_or(false);
        EngineStatus {
            java: self.find_java().map(|p| p.display().to_string()),
            jar: self.jar.as_ref().filter(|p| p.exists()).map(|p| p.display().to_string()),
            graphviz: find_graphviz().map(|p| p.display().to_string()),
            running,
        }
    }

    fn find_java(&self) -> Option<PathBuf> {
        if let Some(p) = &self.java_override {
            if is_java_executable(p) && p.is_file() {
                return Some(p.clone());
            }
        }
        let exe = if cfg!(windows) { "java.exe" } else { "java" };
        // A JRE bundled next to the jar (optional, e.g. created with jlink).
        if let Some(dir) = self.jar.as_ref().and_then(|j| j.parent()) {
            let bundled = dir.join("jre").join("bin").join(exe);
            if bundled.exists() {
                return Some(bundled);
            }
        }
        if let Ok(home) = std::env::var("JAVA_HOME") {
            let p = Path::new(&home).join("bin").join(exe);
            if p.exists() {
                return Some(p);
            }
        }
        which(exe)
    }

    fn spawn(&mut self) -> Result<(), String> {
        let jar = self
            .jar
            .clone()
            .filter(|p| p.exists())
            .ok_or_else(|| ERR_JAR_NOT_FOUND.to_string())?;
        let java = self.find_java().ok_or_else(|| ERR_JAVA_NOT_FOUND.to_string())?;

        let mut cmd = Command::new(&java);
        cmd.arg("-Djava.awt.headless=true")
            // Diagrams may come from untrusted files that are rendered as soon as they are
            // opened: forbid !include of local files / URLs, %getenv and other access outside
            // the bundled standard library.
            .arg("-DPLANTUML_SECURITY_PROFILE=SANDBOX")
            .arg("-Dfile.encoding=UTF-8")
            .arg("-XX:+UseSerialGC")
            .arg("-XX:TieredStopAtLevel=1")
            .arg("-jar")
            .arg(&jar)
            .arg("-pipe")
            .arg("-tsvg")
            .arg("-charset")
            .arg("UTF-8")
            .arg("-pipenostderr")
            .arg("-pipedelimitor")
            .arg(DELIMITER)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if let Some(dot) = find_graphviz() {
            cmd.arg("--dot-path").arg(dot);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = cmd.spawn().map_err(|e| format!("Failed to start PlantUML: {e}"))?;
        let stdin = child.stdin.take().ok_or("cannot open the stdin of PlantUML")?;
        let stdout = child.stdout.take().ok_or("cannot open the stdout of PlantUML")?;
        let stderr = child.stderr.take().ok_or("cannot open the stderr of PlantUML")?;

        let (tx, rx) = mpsc::channel::<String>();
        thread::spawn(move || {
            let mut reader = BufReader::new(stdout);
            let mut buf = Vec::new();
            loop {
                buf.clear();
                match reader.read_until(b'\n', &mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {
                        let line = String::from_utf8_lossy(&buf).into_owned();
                        if tx.send(line).is_err() {
                            break;
                        }
                    }
                }
            }
        });
        // Drain stderr so the child never blocks on a full pipe, keeping the tail for diagnostics.
        let stderr_tail = Arc::new(Mutex::new(VecDeque::new()));
        let tail = Arc::clone(&stderr_tail);
        thread::spawn(move || {
            let mut reader = BufReader::new(stderr);
            let mut buf = Vec::new();
            loop {
                buf.clear();
                match reader.read_until(b'\n', &mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {
                        let line = String::from_utf8_lossy(&buf).trim_end().to_string();
                        eprintln!("[plantuml] {line}");
                        if let Ok(mut t) = tail.lock() {
                            t.push_back(line);
                            while t.len() > 15 {
                                t.pop_front();
                            }
                        }
                    }
                }
            }
        });
        eprintln!("[trellis] started PlantUML: {} -jar {}", java.display(), jar.display());

        self.process = Some(EngineProcess { child, stdin, stdout_rx: rx, stderr_tail });
        Ok(())
    }

    pub fn render(&mut self, source: &str, layout: LayoutEngine) -> Result<RenderResult, String> {
        let started = Instant::now();
        let use_smetana = match layout {
            LayoutEngine::Smetana => true,
            LayoutEngine::Graphviz => false,
            LayoutEngine::Auto => find_graphviz().is_none(),
        };
        let (prepared, line_offset) = prepare_source(source, use_smetana);

        let alive = self.process.as_mut().map(|p| p.is_alive()).unwrap_or(false);
        if !alive {
            self.process = None;
            self.spawn()?;
        }

        let result = self.exchange(&prepared);
        let raw = match result {
            Ok(raw) => raw,
            Err(e) => {
                // The engine is in an unknown state: restart on next request.
                self.shutdown();
                return Err(e);
            }
        };

        let (error_line, error_message, svg) = split_response(&raw);
        Ok(RenderResult {
            svg,
            error_line,
            error_message,
            line_offset,
            elapsed_ms: started.elapsed().as_millis() as u64,
        })
    }

    fn exchange(&mut self, source: &str) -> Result<String, String> {
        let proc = self.process.as_mut().ok_or("PlantUML が起動していません")?;
        // Discard leftovers of a previous (timed-out) exchange.
        while proc.stdout_rx.try_recv().is_ok() {}

        if let Err(e) = proc.stdin.write_all(source.as_bytes()).and_then(|_| proc.stdin.flush()) {
            return Err(format!("PlantUML への書き込みに失敗しました: {e}\n{}", proc.diagnose()));
        }

        let deadline = Instant::now() + RENDER_TIMEOUT;
        let mut out = String::new();
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            match proc.stdout_rx.recv_timeout(remaining) {
                Ok(line) => {
                    // PlantUML prints the delimiter right after `</svg>` without a newline.
                    if let Some(body) = line.trim_end().strip_suffix(DELIMITER) {
                        out.push_str(body);
                        return Ok(out);
                    }
                    out.push_str(&line);
                }
                Err(RecvTimeoutError::Timeout) => {
                    return Err("描画がタイムアウトしました。図が大きすぎる可能性があります。".into())
                }
                Err(RecvTimeoutError::Disconnected) => return Err(proc.diagnose()),
            }
        }
    }
}

/// Normalises the block and optionally injects the Smetana pragma right after
/// the `@start` line. Returns the prepared text and the number of injected lines.
fn prepare_source(source: &str, use_smetana: bool) -> (String, i64) {
    let text = source.replace("\r\n", "\n");
    let lines: Vec<&str> = text.lines().collect();
    let start_idx = lines.iter().position(|l| l.trim_start().starts_with("@start"));

    let mut out = String::with_capacity(text.len() + 64);
    let mut offset = 0;
    match start_idx {
        Some(idx) => {
            let kind = lines[idx].trim_start()[6..]
                .split(|c: char| c.is_whitespace() || c == '(')
                .next()
                .unwrap_or("uml")
                .to_ascii_lowercase();
            let needs_layout = kind == "uml";
            for (i, line) in lines.iter().enumerate() {
                out.push_str(line);
                out.push('\n');
                if i == idx && use_smetana && needs_layout && !text.contains("!pragma layout") {
                    out.push_str("!pragma layout smetana\n");
                    offset = 1;
                }
            }
            if !lines.iter().any(|l| l.trim_start().starts_with("@end")) {
                out.push_str(&format!("@end{kind}\n"));
            }
        }
        None => {
            out.push_str("@startuml\n");
            if use_smetana && !text.contains("!pragma layout") {
                out.push_str("!pragma layout smetana\n");
                offset = 1;
            }
            out.push_str(&text);
            if !text.ends_with('\n') {
                out.push('\n');
            }
            out.push_str("@enduml\n");
            // The caller's line 0 is now at index 1 (+offset).
            offset += 1;
        }
    }
    (out, offset)
}

/// With `-pipenostderr`, errors are reported on stdout as
/// `ERROR\n<line>\n<message>\n` before the (error) image.
fn split_response(raw: &str) -> (Option<i64>, Option<String>, String) {
    let svg_start = [raw.find("<?xml"), raw.find("<svg")].into_iter().flatten().min();
    let svg_end = raw.rfind("</svg>").map(|i| i + "</svg>".len());
    let (head, body, tail) = match (svg_start, svg_end) {
        (Some(s), Some(e)) if e > s => (&raw[..s], &raw[s..e], &raw[e..]),
        (Some(s), _) => (&raw[..s], &raw[s..], ""),
        _ => (raw, "", ""),
    };
    let mut error_line = None;
    let mut error_message = None;
    for part in [head, tail] {
        let mut it = part.lines().map(str::trim).filter(|l| !l.is_empty());
        while let Some(l) = it.next() {
            if l == "ERROR" {
                error_line = it.next().and_then(|n| n.parse::<i64>().ok());
                error_message = it.next().map(|s| s.to_string()).or(Some("Syntax Error".into()));
                break;
            }
        }
    }
    if svg_start.is_none() && error_message.is_none() && !raw.trim().is_empty() {
        error_message = Some(raw.trim().chars().take(400).collect());
    }
    (error_line, error_message, body.trim().to_string())
}

fn which(exe: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path).map(|dir| dir.join(exe)).find(|p| p.is_file())
}

pub fn find_graphviz() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("GRAPHVIZ_DOT") {
        let p = PathBuf::from(p);
        if p.is_file() {
            return Some(p);
        }
    }
    which(if cfg!(windows) { "dot.exe" } else { "dot" })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn custom_java_must_be_java() {
        assert!(is_java_executable(Path::new("C:/jdk/bin/java.exe")));
        assert!(is_java_executable(Path::new("C:/jdk/bin/JAVAW.EXE")));
        assert!(!is_java_executable(Path::new("C:/tmp/evil.exe")));
        assert!(!is_java_executable(Path::new("C:/tmp/java.exe.bat")));
        assert!(!is_java_executable(Path::new("C:/tmp/java")));
    }

    #[test]
    fn injects_smetana_after_start() {
        let (s, off) = prepare_source("@startuml\nA -> B\n@enduml\n", true);
        assert_eq!(s, "@startuml\n!pragma layout smetana\nA -> B\n@enduml\n");
        assert_eq!(off, 1);
    }

    #[test]
    fn keeps_non_uml_blocks_untouched() {
        let (s, off) = prepare_source("@startmindmap\n* a\n@endmindmap", true);
        assert_eq!(s, "@startmindmap\n* a\n@endmindmap\n");
        assert_eq!(off, 0);
    }

    #[test]
    fn wraps_bare_source() {
        let (s, off) = prepare_source("A -> B", false);
        assert_eq!(s, "@startuml\nA -> B\n@enduml\n");
        assert_eq!(off, 1);
    }

    #[test]
    fn closes_missing_end() {
        let (s, _) = prepare_source("@startuml\nclass A", false);
        assert_eq!(s, "@startuml\nclass A\n@enduml\n");
    }

    #[test]
    fn parses_error_header() {
        let (line, msg, svg) = split_response("ERROR\n3\nSyntax Error?\n<svg a='1'></svg>\n");
        assert_eq!(line, Some(3));
        assert_eq!(msg.as_deref(), Some("Syntax Error?"));
        assert!(svg.starts_with("<svg"));
    }

    #[test]
    fn parses_trailing_error() {
        let (line, msg, svg) = split_response("<svg></svg>\nERROR\n5\nboom\n");
        assert_eq!(line, Some(5));
        assert_eq!(msg.as_deref(), Some("boom"));
        assert_eq!(svg, "<svg></svg>");
    }

    /// End-to-end check against the bundled jar (skipped when jar or Java is missing).
    #[test]
    fn renders_with_real_engine() {
        let jar = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources").join("plantuml.jar");
        let mut engine = Engine::new(Some(jar.clone()));
        if !jar.exists() || engine.find_java().is_none() {
            eprintln!("skipped: jar or java not found");
            return;
        }
        let first = engine.render("@startuml\nA -> B : hi\n@enduml\n", LayoutEngine::Smetana).expect("first render");
        assert!(first.svg.starts_with("<svg") || first.svg.starts_with("<?xml"), "{}", &first.svg[..80.min(first.svg.len())]);
        assert!(first.error_message.is_none());

        let mut times = Vec::new();
        for i in 0..20 {
            let src = format!("@startuml\nclass A{i} {{\n  +x : int\n}}\nA{i} <|-- B\n@enduml\n");
            let r = engine.render(&src, LayoutEngine::Smetana).expect("render");
            assert!(r.svg.contains("</svg>"));
            times.push(r.elapsed_ms);
        }
        times.sort_unstable();
        eprintln!("first={}ms warm median={}ms max={}ms", first.elapsed_ms, times[10], times[19]);

        let err = engine.render("@startuml\nclass A\nthis is broken ((\n@enduml\n", LayoutEngine::Smetana).expect("error render");
        // 0-based line in the submitted text; one pragma line was injected.
        assert_eq!(err.error_line, Some(3));
        assert_eq!(err.line_offset, 1);
        assert!(err.error_message.unwrap().contains("Syntax Error"));

        // The engine keeps working after an error.
        let ok = engine.render("@startuml\nA -> B\n@enduml\n", LayoutEngine::Smetana).expect("after error");
        assert!(ok.svg.contains("</svg>"));
        engine.shutdown();
    }

    #[test]
    fn plain_svg_has_no_error() {
        let (line, msg, svg) = split_response("<?xml version=\"1.0\"?><svg></svg>");
        assert_eq!(line, None);
        assert_eq!(msg, None);
        assert!(svg.starts_with("<?xml"));
    }
}
