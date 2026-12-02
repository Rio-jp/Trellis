import {
  CheckCircle2,
  Circle,
  Code2,
  Columns2,
  Download,
  Eye,
  FolderOpen,
  GraduationCap,
  Keyboard,
  Languages,
  Minus,
  Monitor,
  Moon,
  MousePointerClick,
  Package,
  Plus,
  RefreshCw,
  Sparkles,
  Sun,
  Type,
  Workflow,
  XCircle,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useT, type MessageKey } from "../lib/i18n";
import { clearRenderCache, forceRerender } from "../lib/renderService";
import { appEdition, configureEngine, engineStatus, isTauri, restartEngine, type AppEdition, type EngineStatus } from "../lib/tauri";
import { appVersion, checkForUpdates } from "../lib/updater";
import { MODES, useApp, type Mode } from "../store";
import { Modal } from "./Dialogs";
import { CommitInput, Kbd, Toggle } from "./ui";

/* ------------------------------------------------------------ building blocks */

/** One setting: title and explanation on the left, its control on the right. */
function Row(props: { title: string; description?: ReactNode; children: ReactNode; stacked?: boolean }) {
  return (
    <div className={`setting-row ${props.stacked ? "stacked" : ""}`}>
      <div className="setting-text">
        <div className="setting-title">{props.title}</div>
        {props.description && <div className="setting-desc">{props.description}</div>}
      </div>
      <div className="setting-control">{props.children}</div>
    </div>
  );
}

/** A row of mutually exclusive buttons. */
function Segmented<T extends string | number>(props: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={props.value === o.value}
          className={props.value === o.value ? "on" : ""}
          onClick={() => props.onChange(o.value)}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Large radio options with a description each. */
function ChoiceCards<T extends string>(props: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; title: string; description: string; badge?: string }>;
  label: string;
}) {
  return (
    <div className="choice-cards" role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => {
        const on = props.value === o.value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} className={`choice-card ${on ? "on" : ""}`} onClick={() => props.onChange(o.value)}>
            <span className="choice-radio">{on ? <CheckCircle2 size={16} /> : <Circle size={16} />}</span>
            <span className="choice-body">
              <span className="choice-title">
                {o.title}
                {o.badge && <span className="choice-badge">{o.badge}</span>}
              </span>
              <span className="choice-desc">{o.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Stepper(props: { value: number; min: number; max: number; onChange: (v: number) => void; unit?: string; label: string }) {
  const set = (v: number) => props.onChange(Math.min(props.max, Math.max(props.min, v)));
  return (
    <div className="stepper" aria-label={props.label}>
      <button type="button" onClick={() => set(props.value - 1)} disabled={props.value <= props.min} aria-label="-">
        <Minus size={14} />
      </button>
      <span className="stepper-value">
        {props.value}
        {props.unit && <small>{props.unit}</small>}
      </span>
      <button type="button" onClick={() => set(props.value + 1)} disabled={props.value >= props.max} aria-label="+">
        <Plus size={14} />
      </button>
    </div>
  );
}

function StatusLine(props: { ok: boolean | null; name: string; value: string; title?: string }) {
  const icon = props.ok === null ? <Circle size={14} /> : props.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />;
  return (
    <div className={`status-line ${props.ok === null ? "neutral" : props.ok ? "ok" : "bad"}`}>
      <span className="status-icon">{icon}</span>
      <span className="status-name">{props.name}</span>
      <span className="status-value" title={props.title ?? props.value}>
        {props.value}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ settings */

type Section = "general" | "editor" | "engine" | "updates";

const SECTIONS: Array<{ id: Section; label: MessageKey; icon: ReactNode }> = [
  { id: "general", label: "settings.nav.general", icon: <Languages size={16} /> },
  { id: "editor", label: "settings.nav.editor", icon: <Type size={16} /> },
  { id: "engine", label: "settings.nav.engine", icon: <Workflow size={16} /> },
  { id: "updates", label: "settings.nav.updates", icon: <Download size={16} /> },
];

const DEBOUNCE_PRESETS = [0, 200, 500, 1000];

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [section, setSection] = useState<Section>("general");
  return (
    <Modal title={t("settings.title")} onClose={onClose} className="settings-modal" bodyClassName="settings-body">
      <nav className="settings-nav" aria-label={t("settings.title")}>
        {SECTIONS.map((s) => (
          <button key={s.id} type="button" className={section === s.id ? "on" : ""} aria-current={section === s.id} onClick={() => setSection(s.id)}>
            {s.icon}
            {t(s.label)}
          </button>
        ))}
      </nav>
      <div className="settings-page" key={section}>
        {section === "general" && <GeneralSettings />}
        {section === "editor" && <EditorSettings />}
        {section === "engine" && <EngineSettings />}
        {section === "updates" && <UpdateSettings />}
      </div>
    </Modal>
  );
}

function GeneralSettings() {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  return (
    <>
      <h3 className="settings-heading">{t("settings.nav.general")}</h3>
      <Row title={t("settings.language")} description={t("settings.languageDesc")}>
        <Segmented
          label={t("settings.language")}
          value={settings.language}
          onChange={(v) => update({ language: v })}
          options={[
            { value: "auto", label: t("settings.languageAuto") },
            { value: "ja", label: "日本語" },
            { value: "en", label: "English" },
          ]}
        />
      </Row>
      <Row title={t("settings.theme")} description={t("settings.themeDesc")}>
        <Segmented
          label={t("settings.theme")}
          value={settings.uiTheme}
          onChange={(v) => update({ uiTheme: v })}
          options={[
            { value: "system", label: t("settings.themeSystem"), icon: <Monitor size={14} /> },
            { value: "light", label: t("settings.themeLight"), icon: <Sun size={14} /> },
            { value: "dark", label: t("settings.themeDark"), icon: <Moon size={14} /> },
          ]}
        />
      </Row>
    </>
  );
}

function EditorSettings() {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  return (
    <>
      <h3 className="settings-heading">{t("settings.nav.editor")}</h3>
      <Row title={t("settings.fontSize")} description={t("settings.fontSizeDesc")}>
        <Stepper label={t("settings.fontSize")} value={settings.fontSize} min={9} max={32} unit="px" onChange={(v) => update({ fontSize: v })} />
      </Row>
      <Row title={t("settings.wordWrap")} description={t("settings.wordWrapDesc")}>
        <Toggle label="" checked={settings.wordWrap} onChange={(v) => update({ wordWrap: v })} />
      </Row>
      <Row title={t("settings.debounce")} description={t("settings.debounceDesc")} stacked>
        <Segmented
          label={t("settings.debounce")}
          value={settings.debounceMs}
          onChange={(v) => update({ debounceMs: v })}
          options={DEBOUNCE_PRESETS.map((ms) => ({ value: ms, label: ms === 0 ? t("settings.debounceInstant") : t("settings.debounceSeconds", { seconds: ms / 1000 }) }))}
        />
      </Row>
    </>
  );
}

function EngineSettings() {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [customJava, setCustomJava] = useState(settings.javaPath !== "");

  const refresh = () => {
    if (!isTauri) {
      setStatusError(t("settings.browserOnly"));
      return;
    }
    engineStatus().then((s) => {
      setStatus(s);
      setStatusError(null);
    }, (e) => setStatusError(String(e)));
  };
  useEffect(refresh, []);

  const applyJava = async (path: string) => {
    update({ javaPath: path });
    await configureEngine(path);
    forceRerender();
    setTimeout(refresh, 300);
  };
  const browseJava = async () => {
    if (!isTauri) return;
    const { open } = await import("@tauri-apps/plugin-dialog");
    const picked = await open({ multiple: false, directory: false, filters: [{ name: "java.exe", extensions: ["exe"] }] });
    if (typeof picked === "string") await applyJava(picked);
  };

  return (
    <>
      <h3 className="settings-heading">{t("settings.nav.engine")}</h3>
      <Row title={t("settings.layout")} description={t("settings.layoutDesc")} stacked>
        <ChoiceCards
          label={t("settings.layout")}
          value={settings.layout}
          onChange={(v) => {
            update({ layout: v });
            clearRenderCache();
          }}
          options={[
            { value: "smetana", title: t("settings.layoutSmetana"), description: t("settings.layoutSmetanaDesc"), badge: t("settings.recommended") },
            { value: "auto", title: t("settings.layoutAuto"), description: t("settings.layoutAutoDesc") },
            { value: "graphviz", title: t("settings.layoutGraphviz"), description: t("settings.layoutGraphvizDesc") },
          ]}
        />
      </Row>
      <Row title={t("settings.java")} description={t("settings.javaDesc")} stacked>
        <ChoiceCards
          label={t("settings.java")}
          value={customJava ? "custom" : "bundled"}
          onChange={(v) => {
            setCustomJava(v === "custom");
            if (v === "bundled" && settings.javaPath) void applyJava("");
          }}
          options={[
            { value: "bundled", title: t("settings.javaBundled"), description: t("settings.javaBundledDesc"), badge: t("settings.recommended") },
            { value: "custom", title: t("settings.javaCustom"), description: t("settings.javaCustomDesc") },
          ]}
        />
        {customJava && (
          <div className="java-path">
            <CommitInput value={settings.javaPath} placeholder="C:\\Program Files\\Java\\jdk-21\\bin\\java.exe" mono onCommit={(v) => void applyJava(v.trim())} />
            <button type="button" className="btn" onClick={browseJava} disabled={!isTauri}>
              <FolderOpen size={14} /> {t("settings.browse")}
            </button>
          </div>
        )}
      </Row>
      <div className="engine-panel">
        <div className="engine-panel-head">
          <span>{t("settings.status")}</span>
          <button
            type="button"
            className="btn ghost"
            onClick={async () => {
              await restartEngine();
              forceRerender();
              setTimeout(refresh, 300);
            }}
          >
            <RefreshCw size={14} /> {t("settings.restartEngine")}
          </button>
        </div>
        {statusError && <div className="engine-panel-note">{statusError}</div>}
        {status && (
          <>
            <StatusLine ok={!!status.java} name="Java" value={status.java ?? t("settings.javaMissing")} />
            <StatusLine ok={!!status.jar} name="PlantUML" value={status.jar ?? t("settings.jarMissing")} />
            <StatusLine ok={status.graphviz ? true : null} name="Graphviz" value={status.graphviz ?? t("settings.graphvizNone")} />
            <StatusLine ok={status.running ? true : null} name={t("settings.engineProcess")} value={status.running ? t("settings.running") : t("settings.stopped")} />
          </>
        )}
      </div>
    </>
  );
}

function UpdateSettings() {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const [version, setVersion] = useState("");
  const [edition, setEdition] = useState<AppEdition>("installer");
  useEffect(() => {
    appVersion().then(setVersion, () => {});
    appEdition().then(setEdition, () => {});
  }, []);
  return (
    <>
      <h3 className="settings-heading">{t("settings.nav.updates")}</h3>
      <div className="version-card">
        <Sparkles size={18} />
        <div>
          <div className="version-card-title">Trellis {version || "dev"}</div>
          <div className="version-card-sub">{edition === "portable" ? t("settings.editionPortable") : t("settings.editionInstaller")}</div>
        </div>
        <button type="button" className="btn primary" onClick={() => checkForUpdates({ manual: true })}>
          <RefreshCw size={14} /> {t("settings.checkNow")}
        </button>
      </div>
      <Row title={t("settings.checkOnStartup")} description={edition === "portable" ? t("settings.checkOnStartupPortableDesc") : t("settings.checkOnStartupDesc")}>
        <Toggle label="" checked={settings.checkUpdates} onChange={(v) => update({ checkUpdates: v, skippedVersion: "" })} />
      </Row>
    </>
  );
}

/* ---------------------------------------------------------------------- help */

const MODE_ICONS: Record<Mode, ReactNode> = {
  preview: <Eye size={18} />,
  split: <Columns2 size={18} />,
  code: <Code2 size={18} />,
  visual: <MousePointerClick size={18} />,
};

/** [keys, description]; a key starting with "shortcutKey." is a message key too. */
const SHORTCUT_GROUPS: Array<{ title: MessageKey; items: Array<[string, MessageKey]> }> = [
  {
    title: "help.group.file",
    items: [
      ["Ctrl+N", "shortcut.new"],
      ["Ctrl+O", "shortcut.open"],
      ["Ctrl+S / Ctrl+Shift+S", "shortcut.save"],
      ["Ctrl+E", "shortcut.exportPng"],
      ["Ctrl+Shift+C", "shortcut.copyImage"],
    ],
  },
  {
    title: "help.group.edit",
    items: [
      ["Ctrl+Z / Ctrl+Y", "shortcut.undo"],
      ["Delete", "shortcut.delete"],
      ["Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+D", "shortcut.clipboard"],
      ["Alt+←→↑↓", "shortcut.altArrow"],
      ["shortcutKey.rename", "shortcut.rename"],
      ["Esc", "shortcut.esc"],
      ["Ctrl+Space", "shortcut.complete"],
      ["Ctrl+F", "shortcut.find"],
    ],
  },
  {
    title: "help.group.view",
    items: [
      ["Ctrl+1 / 2 / 3 / 4", "shortcut.modes"],
      ["shortcutKey.zoom", "shortcut.zoom"],
      ["Ctrl+0 / Ctrl+Shift+F", "shortcut.fit"],
      ["shortcutKey.pan", "shortcut.pan"],
    ],
  },
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [tab, setTab] = useState<"basics" | "shortcuts">("basics");
  const [version, setVersion] = useState("");
  useEffect(() => {
    appVersion().then(setVersion, () => {});
  }, []);
  return (
    <Modal title={t("help.title")} onClose={onClose} className="help-modal">
      <div className="help">
        <div className="help-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "basics"} className={tab === "basics" ? "on" : ""} onClick={() => setTab("basics")}>
            <Package size={14} /> {t("help.tab.basics")}
          </button>
          <button type="button" role="tab" aria-selected={tab === "shortcuts"} className={tab === "shortcuts" ? "on" : ""} onClick={() => setTab("shortcuts")}>
            <Keyboard size={14} /> {t("help.shortcuts")}
          </button>
        </div>

        {tab === "basics" && (
          <>
            <button type="button" className="tut-entry" onClick={() => useApp.getState().openTutorials(null)}>
              <GraduationCap size={18} />
              <span>
                <b>{t("tutorial.title")}</b>
                <span>{t("tutorial.entry")}</span>
              </span>
            </button>
            <p className="help-intro">
              {t("help.intro").split("{trellis}").map((part, i) => (
                <span key={i}>
                  {i > 0 && <b>Trellis</b>}
                  {part}
                </span>
              ))}
            </p>
            <h3>{t("help.modes")}</h3>
            <div className="mode-cards">
              {MODES.map((m) => (
                <div key={m.mode} className="mode-card">
                  <div className="mode-card-head">
                    {MODE_ICONS[m.mode]}
                    <b>{t(m.label)}</b>
                    <Kbd>{m.shortcut}</Kbd>
                  </div>
                  <p>{t(`help.mode.${m.mode}` as MessageKey)}</p>
                </div>
              ))}
            </div>
            <div className="help-version">
              <span>{t("help.version", { version: version || "-" })}</span>
              <button type="button" className="btn" onClick={() => checkForUpdates({ manual: true })}>
                <RefreshCw size={14} /> {t("help.checkUpdates")}
              </button>
            </div>
          </>
        )}

        {tab === "shortcuts" && (
          <div className="shortcut-groups">
            {SHORTCUT_GROUPS.map((g) => (
              <section key={g.title}>
                <h3>{t(g.title)}</h3>
                {g.items.map(([k, v]) => (
                  <div key={k} className="shortcut-row">
                    <span className="shortcut-desc">{t(v)}</span>
                    <span className="shortcut-keys">
                      {(k.startsWith("shortcutKey.") ? t(k as MessageKey) : k).split(" / ").map((part, i) => (
                        <span key={i}>
                          {i > 0 && <span className="shortcut-or">/</span>}
                          <Kbd>{part}</Kbd>
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
