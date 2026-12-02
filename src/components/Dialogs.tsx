import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { applyEdit, getText } from "../lib/editorBridge";
import { newDocument } from "../lib/fileOps";
import { findBlocks } from "../lib/plantuml/blocks";
import { VISUAL_TYPES } from "../lib/plantuml/detect";
import { sanitizeSvg } from "../lib/plantuml/svgMap";
import { getTemplates, TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABELS, templateCategory, type Template } from "../lib/plantuml/templates";
import { renderBlock } from "../lib/renderService";
import { useApp } from "../store";
import { useLang, useT } from "../lib/i18n";
import { HelpDialog, SettingsDialog } from "./SettingsDialog";
import { TutorialsDialog } from "./Tutorials";

export function Modal(props: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; className?: string; bodyClassName?: string }) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className={`modal ${props.wide ? "wide" : ""} ${props.className ?? ""}`} role="dialog" aria-label={props.title}>
        <div className="modal-header">
          <h2>{props.title}</h2>
          <button className="icon-btn" onClick={props.onClose} title={t("common.close")}>
            <X size={18} />
          </button>
        </div>
        <div className={`modal-body ${props.bodyClassName ?? ""}`}>{props.children}</div>
      </div>
    </div>
  );
}

export function Dialogs() {
  const dialog = useApp((s) => s.dialog);
  const close = () => useApp.getState().setDialog(null);
  if (dialog === "new") return <NewDialog onClose={close} />;
  if (dialog === "settings") return <SettingsDialog onClose={close} />;
  if (dialog === "help") return <HelpDialog onClose={close} />;
  if (dialog === "tutorials") return <TutorialsDialog onClose={close} />;
  return null;
}

export function TemplatePreview({ source }: { source: string }) {
  const t = useT();
  const layout = useApp((s) => s.settings.layout);
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  useEffect(() => {
    let alive = true;
    setState("loading");
    renderBlock(source, layout)
      .then((res) => {
        if (!alive || !ref.current) return;
        const svg = res.svg ? sanitizeSvg(res.svg) : null;
        ref.current.replaceChildren();
        if (!svg) return setState("error");
        svg.style.maxWidth = "100%";
        svg.style.height = "auto";
        ref.current.appendChild(svg);
        setState("ok");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [source, layout]);
  return (
    <div className="template-render">
      <div ref={ref} className="template-render-svg" />
      {state === "loading" && <span className="template-render-msg">{t("newDialog.rendering")}</span>}
      {state === "error" && <span className="template-render-msg">{t("newDialog.previewFailed")}</span>}
    </div>
  );
}

function NewDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const templates = getTemplates(useLang());
  const blank = templates.find((x) => x.id === "blank")!;
  const [selectedId, setSelectedId] = useState(templates.find((x) => x.id !== "blank")!.id);
  // Follows a language switch while the dialog is open (same id in both languages).
  const selected = templates.find((x) => x.id === selectedId) ?? blank;
  const setSelected = (x: Template) => setSelectedId(x.id);
  const [showCode, setShowCode] = useState(false);

  const createNew = (tpl: Template = selected) => {
    newDocument(tpl.source);
    const app = useApp.getState();
    // A blank diagram keeps the current mode (the start screen works everywhere except code mode).
    if (tpl.id === "blank") {
      if (app.mode === "code") app.setMode("visual");
    } else {
      app.setMode(VISUAL_TYPES.includes(tpl.type) ? "visual" : "split");
    }
    onClose();
  };

  const appendToCurrent = () => {
    // Appended as an undoable edit, as a new diagram block at the end of the file.
    const lines = getText().split("\n");
    applyEdit({ edits: [{ kind: "insert", before: lines.length, lines: ["", ...selected.source.trimEnd().split("\n")] }] });
    useApp.getState().setActiveBlock(findBlocks(getText()).length - 1);
    useApp.getState().requestFit();
    onClose();
  };

  return (
    <Modal title={t("newDialog.title")} onClose={onClose} wide>
      <div className="template-layout">
        <div className="template-list">
          <button className="template-card blank" onClick={() => createNew(blank)}>
            <span className="template-label">{t("newDialog.blank")}</span>
            <span className="template-desc">{t("newDialog.blankDesc")}</span>
          </button>
          {TEMPLATE_CATEGORIES.map((cat) => (
            <section key={cat} className="template-section">
              <h3>{t(TEMPLATE_CATEGORY_LABELS[cat])}</h3>
              <div className="template-grid">
                {templates.filter((x) => x.id !== "blank" && templateCategory(x) === cat).map((x) => (
                  <button
                    key={x.id}
                    className={`template-card ${selected.id === x.id ? "active" : ""}`}
                    onClick={() => setSelected(x)}
                    onDoubleClick={() => createNew(x)}
                  >
                    <span className="template-label">{x.label}</span>
                    <span className="template-desc">{x.description}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="template-preview">
          <div className="template-preview-head">
            <b>{selected.label}</b>
            <button className="btn ghost" onClick={() => setShowCode(!showCode)}>
              {showCode ? t("newDialog.showDiagram") : t("newDialog.showCode")}
            </button>
          </div>
          {showCode ? <pre>{selected.source}</pre> : <TemplatePreview source={selected.source} />}
          <div className="button-row end">
            <button className="btn ghost" onClick={appendToCurrent} title={t("newDialog.appendTitle")}>
              {t("newDialog.append")}
            </button>
            <button className="btn primary" onClick={() => createNew()}>
              {t("newDialog.create")}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
