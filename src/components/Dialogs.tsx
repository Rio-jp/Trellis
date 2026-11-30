import { RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { applyEdit, getText } from "../lib/editorBridge";
import { newDocument } from "../lib/fileOps";
import { findBlocks } from "../lib/plantuml/blocks";
import { sanitizeSvg } from "../lib/plantuml/svgMap";
import { getTemplates, TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABELS, templateCategory, type Template } from "../lib/plantuml/templates";
import { clearRenderCache, forceRerender, renderBlock } from "../lib/renderService";
import { configureEngine, engineStatus, isTauri, restartEngine, type EngineStatus } from "../lib/tauri";
import { MODES, useApp } from "../store";
import { useLang, useT, type MessageKey } from "../lib/i18n";
import { appVersion, checkForUpdates } from "../lib/updater";
import { CommitInput, Field, Kbd, Select, Toggle } from "./ui";

export function Modal(props: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className={`modal ${props.wide ? "wide" : ""}`} role="dialog" aria-label={props.title}>
        <div className="modal-header">
          <h2>{props.title}</h2>
          <button className="icon-btn" onClick={props.onClose} title={t("common.close")}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{props.children}</div>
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
  return null;
}

function TemplatePreview({ source }: { source: string }) {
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
      app.setMode(["class", "object", "sequence"].includes(tpl.type) ? "visual" : "split");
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

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const refresh = () => {
    if (!isTauri) {
      setStatusError(t("settings.browserOnly"));
      return;
    }
    engineStatus().then(setStatus, (e) => setStatusError(String(e)));
  };
  useEffect(refresh, []);

  return (
    <Modal title={t("settings.title")} onClose={onClose}>
      <div className="settings">
        <div className="subsection-title">{t("settings.display")}</div>
        <Field label={t("settings.language")}>
          <Select
            value={settings.language}
            options={[
              { value: "auto", label: t("settings.languageAuto") },
              { value: "ja", label: "日本語" },
              { value: "en", label: "English" },
            ]}
            onChange={(v) => update({ language: v as typeof settings.language })}
          />
        </Field>
        <Field label={t("settings.theme")}>
          <Select
            value={settings.uiTheme}
            options={[
              { value: "system", label: t("settings.themeSystem") },
              { value: "light", label: t("settings.themeLight") },
              { value: "dark", label: t("settings.themeDark") },
            ]}
            onChange={(v) => update({ uiTheme: v as typeof settings.uiTheme })}
          />
        </Field>
        <div className="field-pair">
          <Field label={t("settings.fontSize")}>
            <CommitInput value={String(settings.fontSize)} onCommit={(v) => update({ fontSize: Math.min(32, Math.max(9, Number(v) || 14)) })} />
          </Field>
          <Field label={t("settings.debounce")} hint={t("settings.debounceHint")}>
            <CommitInput value={String(settings.debounceMs)} onCommit={(v) => update({ debounceMs: Math.min(3000, Math.max(0, Number(v) || 0)) })} />
          </Field>
        </div>
        <Toggle label={t("settings.wordWrap")} checked={settings.wordWrap} onChange={(v) => update({ wordWrap: v })} />

        <div className="subsection-title">{t("settings.engine")}</div>
        <Field label={t("settings.layout")} hint={t("settings.layoutHint")}>
          <Select
            value={settings.layout}
            options={[
              { value: "smetana", label: t("settings.layoutSmetana") },
              { value: "auto", label: t("settings.layoutAuto") },
              { value: "graphviz", label: t("settings.layoutGraphviz") },
            ]}
            onChange={(v) => {
              update({ layout: v as typeof settings.layout });
              clearRenderCache();
            }}
          />
        </Field>
        <Field label={t("settings.java")} hint={t("settings.javaHint")}>
          <CommitInput
            value={settings.javaPath}
            placeholder="C:\\Program Files\\Java\\bin\\java.exe"
            mono
            onCommit={async (v) => {
              update({ javaPath: v.trim() });
              await configureEngine(v.trim());
              forceRerender();
              refresh();
            }}
          />
        </Field>
        <div className="engine-status">
          {statusError && <div className="error-text">{statusError}</div>}
          {status && (
            <dl>
              <dt>Java</dt>
              <dd className={status.java ? "" : "error-text"}>{status.java ?? t("settings.javaMissing")}</dd>
              <dt>PlantUML</dt>
              <dd className={status.jar ? "" : "error-text"}>{status.jar ?? t("settings.jarMissing")}</dd>
              <dt>Graphviz</dt>
              <dd>{status.graphviz ?? t("settings.graphvizNone")}</dd>
              <dt>{t("settings.status")}</dt>
              <dd>{status.running ? t("settings.running") : t("settings.stopped")}</dd>
            </dl>
          )}
          <button
            className="btn"
            onClick={async () => {
              await restartEngine();
              forceRerender();
              setTimeout(refresh, 300);
            }}
          >
            <RefreshCw size={14} /> {t("settings.restartEngine")}
          </button>
        </div>

        <div className="subsection-title">{t("settings.updates")}</div>
        <Toggle label={t("settings.checkOnStartup")} checked={settings.checkUpdates} onChange={(v) => update({ checkUpdates: v, skippedVersion: "" })} />
        <div className="button-row">
          <button className="btn" onClick={() => checkForUpdates({ manual: true })}>
            <RefreshCw size={14} /> {t("settings.checkNow")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** [keys, description]; a key starting with "shortcutKey." is a message key too. */
const SHORTCUTS: Array<[string, MessageKey]> = [
  ["Ctrl+1 / 2 / 3 / 4", "shortcut.modes"],
  ["Ctrl+N", "shortcut.new"],
  ["Ctrl+O", "shortcut.open"],
  ["Ctrl+S / Ctrl+Shift+S", "shortcut.save"],
  ["Ctrl+E", "shortcut.exportPng"],
  ["Ctrl+Shift+C", "shortcut.copyImage"],
  ["Ctrl+Z / Ctrl+Y", "shortcut.undo"],
  ["shortcutKey.zoom", "shortcut.zoom"],
  ["Ctrl+0 / Ctrl+Shift+F", "shortcut.fit"],
  ["shortcutKey.pan", "shortcut.pan"],
  ["Delete", "shortcut.delete"],
  ["shortcutKey.rename", "shortcut.rename"],
  ["Esc", "shortcut.esc"],
  ["Ctrl+Space", "shortcut.complete"],
  ["Ctrl+F", "shortcut.find"],
];

function HelpDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [version, setVersion] = useState("");
  useEffect(() => {
    appVersion().then(setVersion, () => {});
  }, []);
  return (
    <Modal title={t("help.title")} onClose={onClose}>
      <div className="help">
        <div className="help-version">
          <span>{t("help.version", { version: version || "-" })}</span>
          <button className="btn" onClick={() => checkForUpdates({ manual: true })}>
            <RefreshCw size={14} /> {t("help.checkUpdates")}
          </button>
        </div>
        <p>
          {t("help.intro").split("{trellis}").map((part, i) => (
            <span key={i}>
              {i > 0 && <b>Trellis</b>}
              {part}
            </span>
          ))}
        </p>
        <h3>{t("help.modes")}</h3>
        <ul>
          {MODES.map((m) => (
            <li key={m.mode}>
              <b>{t(m.label)}</b> — {t(`help.mode.${m.mode}` as MessageKey)}
            </li>
          ))}
        </ul>
        <h3>{t("help.shortcuts")}</h3>
        <table className="shortcuts">
          <tbody>
            {SHORTCUTS.map(([k, v]) => (
              <tr key={k}>
                <td>
                  {(k.startsWith("shortcutKey.") ? t(k as MessageKey) : k).split(" / ").map((part, i) => (
                    <span key={i}>
                      {i > 0 && " / "}
                      <Kbd>{part}</Kbd>
                    </span>
                  ))}
                </td>
                <td>{t(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
