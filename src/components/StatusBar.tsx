import { AlertTriangle, CheckCircle2, Loader2, Maximize, Minus, Plus } from "lucide-react";
import { revealLine } from "../lib/editorBridge";
import { useT } from "../lib/i18n";
import { useApp, isDirty } from "../store";

export function StatusBar() {
  const t = useT();
  const render = useApp((s) => s.render);
  const zoom = useApp((s) => s.zoom);
  const setZoom = useApp((s) => s.setZoom);
  const requestFit = useApp((s) => s.requestFit);
  const cursorLine = useApp((s) => s.cursorLine);
  const filePath = useApp((s) => s.filePath);
  const dirty = useApp(isDirty);
  const mode = useApp((s) => s.mode);

  let status: React.ReactNode;
  if (render.pending) {
    status = (
      <span className="status-item">
        <Loader2 size={13} className="spin" /> {t("status.rendering")}
      </span>
    );
  } else if (render.engineError) {
    status = (
      <span className="status-item error" title={render.engineError}>
        <AlertTriangle size={13} /> {t("status.engineError")}
      </span>
    );
  } else if (render.errorMessage) {
    status = (
      <button
        className="status-item error clickable"
        onClick={() => {
          if (render.errorLine === null) return;
          if (mode === "preview" || mode === "visual") useApp.getState().setMode("split");
          setTimeout(() => revealLine(render.errorLine!), 0);
        }}
        title={t("status.jumpToError")}
      >
        <AlertTriangle size={13} /> {render.errorMessage}
        {render.errorLine !== null && t("status.atLine", { line: render.errorLine + 1 })}
      </button>
    );
  } else if (render.svg) {
    status = (
      <span className="status-item ok">
        <CheckCircle2 size={13} /> {render.elapsedMs} ms
      </span>
    );
  }

  return (
    <footer className="statusbar">
      {status}
      <span className="status-item muted" title={filePath ?? undefined}>
        {filePath ?? t("doc.untitled")}
        {dirty && " ●"}
      </span>
      <span className="spacer" />
      {(mode === "code" || mode === "split") && <span className="status-item muted">{t("status.line", { line: cursorLine + 1 })}</span>}
      {mode !== "code" && (
        <span className="zoom-controls">
          <button className="mini-btn" title={t("zoom.out")} onClick={() => setZoom(zoom / 1.2)}>
            <Minus size={13} />
          </button>
          <button className="zoom-value" title={t("zoom.reset")} onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <button className="mini-btn" title={t("zoom.in")} onClick={() => setZoom(zoom * 1.2)}>
            <Plus size={13} />
          </button>
          <button className="mini-btn" title={t("zoom.fit")} onClick={requestFit}>
            <Maximize size={13} />
          </button>
        </span>
      )}
    </footer>
  );
}
