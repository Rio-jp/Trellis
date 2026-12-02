import { create } from "zustand";
import type { Selection } from "./lib/plantuml/lineEdits";
import type { RelationType } from "./lib/plantuml/classEdits";
import type { LayoutEngine } from "./lib/tauri";
import type { DiagramType } from "./lib/plantuml/detect";
import type { FragmentKind } from "./lib/plantuml/sequenceEdits";
import type { StylePrefs } from "./lib/plantuml/style";
import { getTemplates } from "./lib/plantuml/templates";
import { resolveLang, setLang, urlLang, type LangSetting, type MessageKey } from "./lib/i18n";

export type Mode = "preview" | "split" | "code" | "visual";

/** `label` is a message key (translate with `t`). */
export const MODES: Array<{ mode: Mode; label: MessageKey; shortcut: string }> = [
  { mode: "preview", label: "mode.preview", shortcut: "Ctrl+1" },
  { mode: "split", label: "mode.split", shortcut: "Ctrl+2" },
  { mode: "code", label: "mode.code", shortcut: "Ctrl+3" },
  { mode: "visual", label: "mode.visual", shortcut: "Ctrl+4" },
];

/**
 * Drawing tool. A tool picked with one click draws once and then returns to
 * selection; `sticky` (double-click on the palette) keeps it for several drawings.
 */
export type Tool =
  | { kind: "select" }
  | { kind: "relation"; relation: RelationType; from?: string; sticky?: boolean }
  | { kind: "message"; arrow: string; sticky?: boolean };

/** A palette part being dragged onto the diagram (placed where it is dropped). */
export type PlaceItem =
  | { kind: "participant"; participant: string; label: string }
  | { kind: "entity"; keyword: string; base: string; label: string }
  | { kind: "package"; label: string }
  | { kind: "fragment"; fragment: FragmentKind; label: string }
  | { kind: "note"; label: string };

export interface RenderState {
  svg: string;
  errorLine: number | null;
  errorMessage: string | null;
  /** Error from the engine itself (Java missing, timeout, ...). */
  engineError: string | null;
  lineOffset: number;
  elapsedMs: number;
  pending: boolean;
  /** Source text the svg was produced from. */
  renderedText: string;
}

export interface Settings {
  uiTheme: "light" | "dark" | "system";
  layout: LayoutEngine;
  javaPath: string;
  debounceMs: number;
  fontSize: number;
  wordWrap: boolean;
  /** Remembered look per diagram type, applied when rendering (the file's own settings win). */
  styles: Partial<Record<DiagramType, StylePrefs>>;
  /** Check GitHub for a newer version on startup. */
  checkUpdates: boolean;
  /** Version the user chose to skip (no startup prompt for it). */
  skippedVersion: string;
  /** UI language ("auto": Japanese if the OS/browser is Japanese, otherwise English). */
  language: LangSetting;
  /** Mode used last time: the app starts in it. */
  lastMode: Mode;
  /** Finished steps per tutorial (indexes). */
  tutorialProgress: Record<string, number[]>;
  /** The tutorial list was shown once on first launch. */
  tutorialIntroShown: boolean;
}

const SETTINGS_KEY = "trellis.settings";
const RECENT_KEY = "trellis.recent";

const DEFAULT_SETTINGS: Settings = {
  uiTheme: "system",
  layout: "smetana",
  javaPath: "",
  debounceMs: 0,
  fontSize: 14,
  wordWrap: false,
  styles: {},
  checkUpdates: true,
  skippedVersion: "",
  language: "auto",
  lastMode: "split",
  tutorialProgress: {},
  tutorialIntroShown: false,
};

function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
}

/** A document open in a tab. The active document's live state is in the top-level fields. */
export interface DocTab {
  id: string;
  path: string | null;
  /** Snapshot of the text (only meaningful while the tab is inactive). */
  source: string;
  savedSource: string;
  activeBlock: number;
  zoom: number;
  untitled: number;
}

export interface Toast {
  id: number;
  text: string;
  kind: "info" | "error";
}

interface AppState {
  mode: Mode;
  source: string;
  savedSource: string;
  filePath: string | null;
  cursorLine: number;
  activeBlock: number;
  render: RenderState;
  /** Primary selection (shown in the inspector). */
  selection: Selection | null;
  /** All selected items, including the primary one (Ctrl+click / marquee). */
  multi: Selection[];
  tool: Tool;
  /** Palette part being dragged onto the diagram. */
  placing: PlaceItem | null;
  zoom: number;
  fitToken: number;
  renderToken: number;
  /** Selection key whose name field should receive focus once (right after adding it). */
  pendingFocus: string | null;
  /** A line that was just drawn: its label editor opens once it is on the diagram. */
  pendingLabel: Selection | null;
  /** Palette diagram type chosen by the user (null: follow the detected type). */
  paletteType: DiagramType | null;
  docs: DocTab[];
  activeDocId: string;
  sidePanel: "inspector" | "style";
  stylePanelOpen: boolean;
  dialog: null | "new" | "settings" | "help" | "tutorials";
  /** Tutorial being done on the diagram (the small guide card), and which tutorial the list page shows. */
  coach: { id: string; step: number } | null;
  tutorialPage: string | null;
  settings: Settings;
  recent: string[];
  toasts: Toast[];

  setMode: (m: Mode) => void;
  setSource: (s: string) => void;
  setCursorLine: (l: number) => void;
  setActiveBlock: (i: number) => void;
  setRender: (r: Partial<RenderState>) => void;
  select: (s: Selection | null) => void;
  toggleSelect: (s: Selection) => void;
  setMulti: (list: Selection[]) => void;
  setTool: (t: Tool) => void;
  setPlacing: (p: PlaceItem | null) => void;
  setZoom: (z: number) => void;
  requestFit: () => void;
  bumpRender: () => void;
  requestFocus: (key: string) => void;
  consumeFocus: () => void;
  setPendingLabel: (s: Selection | null) => void;
  setPaletteType: (t: DiagramType | null) => void;
  setSidePanel: (p: "inspector" | "style") => void;
  toggleStylePanel: () => void;
  setDialog: (d: AppState["dialog"]) => void;
  setCoach: (c: AppState["coach"]) => void;
  openTutorials: (id?: string | null) => void;
  setFile: (path: string | null, saved: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setStylePref: (type: DiagramType, key: string, value: string) => void;
  resetStylePrefs: (type: DiagramType) => void;
  pushRecent: (path: string) => void;
  toast: (text: string, kind?: Toast["kind"]) => void;
  dismissToast: (id: number) => void;
}

let toastId = 0;
const isMode = (m: unknown): m is Mode => m === "preview" || m === "split" || m === "code" || m === "visual";
const initialSettings = loadSettings();
/** `?mode=` (tests, screenshots) wins; otherwise the mode used last time. */
const initialMode = ((): Mode => {
  const m = new URLSearchParams(window.location.search).get("mode");
  return isMode(m) ? m : isMode(initialSettings.lastMode) ? initialSettings.lastMode : "split";
})();
// `?lang=ja|en` (tests, screenshots) wins over the setting for this session.
setLang(urlLang() ?? resolveLang(initialSettings.language));
const initialSource = getTemplates().find((t) => t.id === "class")!.source;

export const useApp = create<AppState>((set, get) => ({
  mode: initialMode,
  source: initialSource,
  savedSource: initialSource,
  filePath: null,
  cursorLine: 0,
  activeBlock: 0,
  render: {
    svg: "",
    errorLine: null,
    errorMessage: null,
    engineError: null,
    lineOffset: 0,
    elapsedMs: 0,
    pending: false,
    renderedText: "",
  },
  selection: null,
  multi: [],
  tool: { kind: "select" },
  placing: null,
  zoom: 1,
  fitToken: 0,
  renderToken: 0,
  pendingFocus: null,
  pendingLabel: null,
  paletteType: null,
  docs: [{ id: "doc-1", path: null, source: initialSource, savedSource: initialSource, activeBlock: 0, zoom: 1, untitled: 1 }],
  activeDocId: "doc-1",
  sidePanel: "inspector",
  stylePanelOpen: false,
  dialog: null,
  coach: null,
  tutorialPage: null,
  settings: initialSettings,
  recent: loadRecent(),
  toasts: [],

  setMode: (mode) => {
    set({ mode, tool: { kind: "select" } });
    if (get().settings.lastMode !== mode) get().updateSettings({ lastMode: mode });
  },
  setSource: (source) => set({ source }),
  setCursorLine: (cursorLine) => set({ cursorLine }),
  setActiveBlock: (activeBlock) =>
    get().activeBlock === activeBlock ? undefined : set({ activeBlock, selection: null, multi: [] }),
  setRender: (r) => set({ render: { ...get().render, ...r } }),
  select: (selection) => set({ selection, multi: selection ? [selection] : [] }),
  toggleSelect: (s) => {
    const key = selKey(s);
    const cur = get().multi;
    const multi = cur.some((x) => selKey(x) === key) ? cur.filter((x) => selKey(x) !== key) : [...cur, s];
    set({ multi, selection: multi[multi.length - 1] ?? null });
  },
  setMulti: (multi) => set({ multi, selection: multi[multi.length - 1] ?? null }),
  setTool: (tool) => set({ tool }),
  setPlacing: (placing) => set({ placing }),
  setZoom: (zoom) => set({ zoom: Math.min(8, Math.max(0.1, zoom)) }),
  requestFit: () => set({ fitToken: get().fitToken + 1 }),
  bumpRender: () => set({ renderToken: get().renderToken + 1 }),
  requestFocus: (pendingFocus) => set({ pendingFocus }),
  consumeFocus: () => set({ pendingFocus: null }),
  setPendingLabel: (pendingLabel) => set({ pendingLabel }),
  setPaletteType: (paletteType) => set({ paletteType }),
  setSidePanel: (sidePanel) => set({ sidePanel }),
  toggleStylePanel: () => set({ stylePanelOpen: !get().stylePanelOpen }),
  setDialog: (dialog) => set({ dialog }),
  setCoach: (coach) => set({ coach }),
  openTutorials: (id = null) => set({ dialog: "tutorials", tutorialPage: id }),
  setFile: (filePath, savedSource) => set({ filePath, savedSource }),
  updateSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    if ("language" in patch) setLang(resolveLang(settings.language));
    set({ settings });
  },
  setStylePref: (type, key, value) => {
    const styles = get().settings.styles;
    const prefs = { ...(styles[type] ?? {}) };
    if (value) prefs[key] = value;
    else delete prefs[key];
    get().updateSettings({ styles: { ...styles, [type]: prefs } });
  },
  resetStylePrefs: (type) => {
    const styles = { ...get().settings.styles };
    delete styles[type];
    get().updateSettings({ styles });
  },
  pushRecent: (path) => {
    const recent = [path, ...get().recent.filter((p) => p !== path)].slice(0, 10);
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    set({ recent });
  },
  toast: (text, kind = "info") => {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { id, text, kind }] });
    setTimeout(() => get().dismissToast(id), kind === "error" ? 6000 : 2500);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

export const isDirty = (s: Pick<AppState, "source" | "savedSource">) => s.source !== s.savedSource;

export function selKey(s: Selection): string {
  return s.type === "entity" || s.type === "participant" ? `${s.type}:${s.id}` : `${s.type}:${s.line}`;
}

/** Dirty state of any tab (the active one uses the live source). */
export function isTabDirty(s: Pick<AppState, "source" | "savedSource" | "activeDocId">, tab: DocTab): boolean {
  return tab.id === s.activeDocId ? s.source !== s.savedSource : tab.source !== tab.savedSource;
}
