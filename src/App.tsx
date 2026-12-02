import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeEditor } from "./components/CodeEditor";
import { DiagramView } from "./components/DiagramView";
import { Dialogs } from "./components/Dialogs";
import { TutorialCoach } from "./components/Tutorials";
import { UpdateDialog } from "./components/UpdateDialog";
import { checkForUpdates } from "./lib/updater";
import { Inspector } from "./components/Inspector";
import { Palette } from "./components/Palette";
import { StatusBar } from "./components/StatusBar";
import { StylePanel } from "./components/StylePanel";
import { TopBar } from "./components/TopBar";
import { editorRedo, editorUndo, getView } from "./lib/editorBridge";
import { TabBar } from "./components/TabBar";
import { anyDirty, closeTab, cycleTab, loadSession, saveSession } from "./lib/documents";
import { confirmDiscardAll, copyImage, exportPng, openFile, openPath, saveFile, windowTitle } from "./lib/fileOps";
import { blockIndexAtLine } from "./lib/plantuml/blocks";
import { useAutoRender } from "./lib/renderService";
import { configureEngine, isTauri, takeLaunchFile } from "./lib/tauri";
import { useDiagram } from "./lib/useDiagram";
import { modelFor, paletteTypeFor } from "./lib/actions";
import { isDirty, MODES, useApp } from "./store";
import { useT } from "./lib/i18n";

let startupDone = false;
let updateCheckScheduled = false;

function useThemeClass() {
  const pref = useApp((s) => s.settings.uiTheme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSystemDark(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const dark = pref === "dark" || (pref === "system" && systemDark);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
}

/** On the very first launch, show the tutorials once (not when the URL picks a mode, e.g. in tests). */
function useTutorialIntro() {
  useEffect(() => {
    const app = useApp.getState();
    if (app.settings.tutorialIntroShown || new URLSearchParams(window.location.search).has("mode")) return;
    app.updateSettings({ tutorialIntroShown: true });
    app.openTutorials(null);
  }, []);
}

function useGlobalShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const app = useApp.getState();
      const mod = e.ctrlKey || e.metaKey;
      const inEditor = !!(e.target as HTMLElement).closest?.(".cm-editor");
      const inInput = !!(e.target as HTMLElement).closest?.("input, textarea, select");
      if (e.key === "F1") {
        e.preventDefault();
        app.setDialog("help");
        return;
      }
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (e.key === "Tab") {
        e.preventDefault();
        cycleTab(e.shiftKey ? -1 : 1);
        return;
      }
      if (key === "w") {
        e.preventDefault();
        closeTab(app.activeDocId);
        return;
      }
      const modeIdx = ["1", "2", "3", "4"].indexOf(e.key);
      if (modeIdx >= 0 && !e.shiftKey) {
        e.preventDefault();
        app.setMode(MODES[modeIdx].mode);
      } else if (key === "s") {
        e.preventDefault();
        saveFile(e.shiftKey);
      } else if (key === "o") {
        e.preventDefault();
        openFile();
      } else if (key === "n") {
        e.preventDefault();
        app.setDialog("new");
      } else if (key === "e") {
        e.preventDefault();
        exportPng();
      } else if (key === "c" && e.shiftKey) {
        e.preventDefault();
        copyImage();
      } else if (key === "f" && e.shiftKey) {
        e.preventDefault();
        app.requestFit();
      } else if ((key === "=" || key === "+" || e.key === ";") && app.mode !== "code") {
        e.preventDefault();
        app.setZoom(app.zoom * 1.2);
      } else if (key === "-" && app.mode !== "code") {
        e.preventDefault();
        app.setZoom(app.zoom / 1.2);
      } else if (key === "0" && app.mode !== "code") {
        e.preventDefault();
        app.setZoom(1);
      } else if (!inEditor && !inInput && (key === "z" || key === "y")) {
        // Outside the code editor, undo/redo still act on the document.
        e.preventDefault();
        if (key === "y" || (key === "z" && e.shiftKey)) editorRedo();
        else editorUndo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function useDesktopIntegration() {
  const filePath = useApp((s) => s.filePath);
  const dirty = useApp(isDirty);

  useEffect(() => {
    const title = windowTitle(filePath, dirty);
    document.title = title;
    if (isTauri) getCurrentWindow().setTitle(title).catch(() => {});
  }, [filePath, dirty]);

  useEffect(() => {
    // Startup update check, after the window and the engine are up.
    if (!updateCheckScheduled) {
      updateCheckScheduled = true;
      setTimeout(() => checkForUpdates(), 3000);
    }
    if (!isTauri) {
      const onBefore = (e: BeforeUnloadEvent) => {
        if (anyDirty()) e.preventDefault();
      };
      window.addEventListener("beforeunload", onBefore);
      return () => window.removeEventListener("beforeunload", onBefore);
    }
    const unlisteners: Array<Promise<() => void>> = [];
    const win = getCurrentWindow();
    unlisteners.push(
      win.onCloseRequested(async (event) => {
        saveSession();
        if (!anyDirty()) return;
        event.preventDefault();
        if (await confirmDiscardAll()) await win.destroy();
      }),
    );
    unlisteners.push(
      getCurrentWebview().onDragDropEvent(async (event) => {
        if (event.payload.type !== "drop") return;
        for (const path of event.payload.paths) await openPath(path);
      }),
    );
    if (!startupDone) {
      startupDone = true;
      configureEngine(useApp.getState().settings.javaPath);
      // Reopen the files of the previous session, then the file the app was launched with.
      (async () => {
        const session = loadSession();
        for (const p of session.paths) await openPath(p, { silent: true });
        const launch = await takeLaunchFile();
        if (launch) await openPath(launch);
        else if (session.active) await openPath(session.active, { silent: true });
      })();
    }
    return () => unlisteners.forEach((u) => u.then((f) => f()));
  }, []);
}

/** In code/split modes the previewed diagram follows the cursor. */
function useActiveBlockFollowsCursor(blocks: ReturnType<typeof useDiagram>["blocks"]) {
  const cursorLine = useApp((s) => s.cursorLine);
  const mode = useApp((s) => s.mode);
  useEffect(() => {
    if (mode !== "code" && mode !== "split") return;
    if (blocks.length > 1) useApp.getState().setActiveBlock(blockIndexAtLine(blocks, cursorLine));
  }, [cursorLine, blocks, mode]);
}

function Splitter({ onDrag }: { onDrag: (ratio: number) => void }) {
  const dragging = useRef(false);
  return (
    <div
      className="splitter"
      role="separator"
      aria-orientation="vertical"
      onPointerDown={(e) => {
        dragging.current = true;
        (e.target as Element).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        const parent = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
        onDrag(Math.min(0.8, Math.max(0.2, (e.clientX - parent.left) / parent.width)));
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
    />
  );
}

export default function App() {
  // Re-render the whole UI when the language changes.
  const t = useT();
  useThemeClass();
  useGlobalShortcuts();
  useDesktopIntegration();
  useAutoRender();
  const detected = useDiagram();
  const paletteType = useApp((s) => s.paletteType);
  // An empty / undetected diagram still gets an editable model of the palette type.
  const info = useMemo(
    () => (detected.model ? detected : { ...detected, model: modelFor(detected, paletteTypeFor(detected, paletteType)) }),
    [detected, paletteType],
  );
  useActiveBlockFollowsCursor(info.blocks);
  useTutorialIntro();

  const mode = useApp((s) => s.mode);
  const stylePanelOpen = useApp((s) => s.stylePanelOpen);
  const sidePanel = useApp((s) => s.sidePanel);
  const setSidePanel = useApp((s) => s.setSidePanel);
  const [ratio, setRatio] = useState(0.42);

  const showCode = mode === "code" || mode === "split";
  const showPreview = mode !== "code";
  const showSide = mode === "visual" || (stylePanelOpen && showPreview);

  useEffect(() => {
    // Keep CodeMirror's layout right after it becomes visible again.
    if (showCode) requestAnimationFrame(() => getView()?.requestMeasure());
  }, [showCode]);

  const gridColumns = [
    mode === "visual" ? "var(--palette-w)" : null,
    // The hidden code pane is display:none, so it takes no grid column.
    showCode ? (mode === "split" ? `${ratio}fr` : "1fr") : null,
    mode === "split" ? "6px" : null,
    showPreview ? (mode === "split" ? `${1 - ratio}fr` : "1fr") : null,
    showSide ? "var(--side-w)" : null,
  ]
    .filter((c) => c !== null)
    .join(" ");

  return (
    <div className="app">
      <TopBar info={info} />
      <TabBar />
      <main className={`workspace mode-${mode}`} style={{ gridTemplateColumns: gridColumns }}>
        {mode === "visual" && <Palette info={info} />}
        <section className={`pane code-pane ${showCode ? "" : "hidden"}`} aria-hidden={!showCode}>
          <CodeEditor />
        </section>
        {mode === "split" && <Splitter onDrag={setRatio} />}
        {showPreview && (
          <section className="pane preview-pane">
            <DiagramView info={info} />
          </section>
        )}
        {showSide && (
          <aside className="side-panel">
            {mode === "visual" ? (
              <>
                <div className="side-tabs" role="tablist">
                  <button role="tab" className={sidePanel === "inspector" ? "active" : ""} onClick={() => setSidePanel("inspector")}>
                    {t("side.properties")}
                  </button>
                  <button role="tab" className={sidePanel === "style" ? "active" : ""} onClick={() => setSidePanel("style")}>
                    {t("side.style")}
                  </button>
                </div>
                {sidePanel === "inspector" ? <Inspector info={info} /> : <StylePanel info={info} />}
              </>
            ) : (
              <>
                <div className="side-tabs">
                  <button className="active">{t("side.style")}</button>
                </div>
                <StylePanel info={info} />
              </>
            )}
          </aside>
        )}
      </main>
      <StatusBar />
      <TutorialCoach info={info} />
      <Dialogs />
      <UpdateDialog />
      <Toasts />
    </div>
  );
}

function Toasts() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismissToast);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
