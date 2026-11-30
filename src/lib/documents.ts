/**
 * Multiple documents in tabs (VS Code style). The active tab's live state is
 * held in the top-level store fields and the shared CodeMirror view; inactive
 * tabs keep a snapshot plus their own EditorState (so undo history survives
 * tab switches).
 */
import { ask } from "@tauri-apps/plugin-dialog";
import { useApp, isTabDirty, type DocTab } from "../store";
import { dropTabState, restoreTabState, stashTabState } from "./editorBridge";
import { isTauri } from "./tauri";
import { t } from "./i18n";

const SESSION_KEY = "trellis.session";
let nextId = 2;

function nextUntitled(docs: DocTab[]): number {
  const used = new Set(docs.filter((d) => !d.path).map((d) => d.untitled));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

export function tabTitle(tab: DocTab, livePath: string | null, activeId: string): string {
  const path = tab.id === activeId ? livePath : tab.path;
  return path ? path.split(/[\\/]/).pop() ?? path : t("doc.untitledN", { n: tab.untitled });
}

/** Writes the live (active) state back into the docs array. */
function snapshotActive(): DocTab[] {
  const s = useApp.getState();
  stashTabState(s.activeDocId);
  return s.docs.map((d) =>
    d.id === s.activeDocId
      ? { ...d, path: s.filePath, source: s.source, savedSource: s.savedSource, activeBlock: s.activeBlock, zoom: s.zoom }
      : d,
  );
}

function load(tab: DocTab, docs: DocTab[]) {
  useApp.setState({
    docs,
    activeDocId: tab.id,
    filePath: tab.path,
    savedSource: tab.savedSource,
    activeBlock: tab.activeBlock,
    zoom: tab.zoom,
    selection: null,
    multi: [],
    tool: { kind: "select" },
    paletteType: null,
  });
  restoreTabState(tab.id, tab.source);
  useApp.getState().setRender({ renderedText: "", errorLine: null, errorMessage: null });
  saveSession();
}

export function activateTab(id: string) {
  const s = useApp.getState();
  if (id === s.activeDocId) return;
  const docs = snapshotActive();
  const tab = docs.find((d) => d.id === id);
  if (tab) load(tab, docs);
}

export function cycleTab(dir: 1 | -1) {
  const { docs, activeDocId } = useApp.getState();
  const i = docs.findIndex((d) => d.id === activeDocId);
  const next = docs[(i + dir + docs.length) % docs.length];
  if (next) activateTab(next.id);
}

/** Opens text in a new tab. A pristine untitled active tab is replaced instead. */
export function openTab(source: string, path: string | null) {
  const s = useApp.getState();
  let docs = snapshotActive();
  const activeIndex = docs.findIndex((d) => d.id === s.activeDocId);
  const active = docs[activeIndex];
  // Opening a file replaces an untouched untitled tab (like the welcome sample).
  const replace = !!active && !active.path && active.source === active.savedSource && path !== null;
  if (replace) {
    docs = docs.filter((d) => d.id !== active.id);
    dropTabState(active.id);
  }
  const insertAt = activeIndex < 0 ? docs.length : replace ? activeIndex : activeIndex + 1;
  const tab: DocTab = {
    id: `doc-${nextId++}`,
    path,
    source,
    savedSource: source,
    activeBlock: 0,
    zoom: 1,
    untitled: path ? 0 : nextUntitled(docs),
  };
  docs =[...docs.slice(0, insertAt), tab, ...docs.slice(insertAt)];
  load(tab, docs);
  useApp.getState().requestFit();
}

export function findTabByPath(path: string): DocTab | undefined {
  const s = useApp.getState();
  const norm = (p: string) => p.replace(/\//g, "\\").toLowerCase();
  return s.docs.find((d) => {
    const p = d.id === s.activeDocId ? s.filePath : d.path;
    return p !== null && norm(p) === norm(path);
  });
}

async function confirmClose(name: string): Promise<boolean> {
  const msg = t("doc.confirmClose", { name });
  if (!isTauri) return window.confirm(msg);
  return ask(msg, { title: "Trellis", kind: "warning", okLabel: t("doc.discardAndClose"), cancelLabel: t("common.cancel") });
}

export async function closeTab(id: string): Promise<boolean> {
  const s = useApp.getState();
  const tab = s.docs.find((d) => d.id === id);
  if (!tab) return false;
  if (isTabDirty(s, tab) && !(await confirmClose(tabTitle(tab, s.filePath, s.activeDocId)))) return false;

  const index = s.docs.findIndex((d) => d.id === id);
  if (id !== s.activeDocId) {
    dropTabState(id);
    useApp.setState({ docs: s.docs.filter((d) => d.id !== id) });
    saveSession();
    return true;
  }
  const remaining = s.docs.filter((d) => d.id !== id);
  dropTabState(id);
  if (remaining.length === 0) {
    const blank: DocTab = { id: `doc-${nextId++}`, path: null, source: "@startuml\n\n@enduml\n", savedSource: "@startuml\n\n@enduml\n", activeBlock: 0, zoom: 1, untitled: 1 };
    load(blank, [blank]);
  } else {
    load(remaining[Math.min(index, remaining.length - 1)], remaining);
  }
  return true;
}

export function moveTab(fromId: string, toIndex: number) {
  const docs = [...useApp.getState().docs];
  const from = docs.findIndex((d) => d.id === fromId);
  if (from < 0) return;
  const [tab] = docs.splice(from, 1);
  docs.splice(Math.max(0, Math.min(toIndex, docs.length)), 0, tab);
  useApp.setState({ docs });
  saveSession();
}

export function anyDirty(): boolean {
  const s = useApp.getState();
  return s.docs.some((d) => isTabDirty(s, d));
}

/** Marks the active tab as saved at `path`. */
export function markActiveSaved(path: string, text: string) {
  const s = useApp.getState();
  useApp.setState({
    filePath: path,
    savedSource: text,
    docs: s.docs.map((d) => (d.id === s.activeDocId ? { ...d, path, untitled: 0 } : d)),
  });
  saveSession();
}

export function saveSession() {
  const s = useApp.getState();
  const paths = s.docs.map((d) => (d.id === s.activeDocId ? s.filePath : d.path)).filter((p): p is string => !!p);
  const active = s.filePath;
  localStorage.setItem(SESSION_KEY, JSON.stringify({ paths, active }));
}

export function loadSession(): { paths: string[]; active: string | null } {
  try {
    const v = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "{}");
    return { paths: Array.isArray(v.paths) ? v.paths : [], active: typeof v.active === "string" ? v.active : null };
  } catch {
    return { paths: [], active: null };
  }
}
