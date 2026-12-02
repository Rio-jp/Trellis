/** Copy / cut / paste / duplicate on the diagram (Ctrl+C / X / V / D and the context menu). */
import { commit } from "../lib/actions";
import { t } from "../lib/i18n";
import { clipFamily, copySelection, pasteClip, type ClipData } from "../lib/plantuml/clipboard";
import type { Selection } from "../lib/plantuml/lineEdits";
import { entityPackage } from "../lib/plantuml/packageEdits";
import type { DiagramInfo } from "../lib/useDiagram";
import { useApp } from "../store";
import { deleteSelection } from "./DiagramView";

/** Kept in the app (shared by all tabs); also written to the system clipboard as text. */
let clip: ClipData | null = null;

function asText(d: ClipData): string {
  return (d.family === "class" ? [...d.blocks.flatMap((b) => b.lines), ...d.relations] : [...d.participants.map((p) => p.line), ...d.messages]).join("\n");
}

/** Selected items (several, or the single primary selection). */
export function selectedItems(): Selection[] {
  const app = useApp.getState();
  return app.multi.length ? app.multi : app.selection ? [app.selection] : [];
}

export function canPaste(info: DiagramInfo): boolean {
  return !!clip && clip.family === clipFamily(info.model);
}

export function canCopy(info: DiagramInfo, sels: Selection[] = selectedItems()): boolean {
  return !!copySelection(info.model, info.lines, sels);
}

export function copyItems(info: DiagramInfo, sels: Selection[] = selectedItems()): boolean {
  const data = copySelection(info.model, info.lines, sels);
  if (!data) return false;
  clip = data;
  navigator.clipboard?.writeText(asText(data)).catch(() => {});
  useApp.getState().toast(t("clip.copied"));
  return true;
}

export function cutItems(info: DiagramInfo, sels: Selection[] = selectedItems()): boolean {
  if (!copyItems(info, sels)) return false;
  return deleteSelection(info, sels[sels.length - 1] ?? null);
}

function paste(info: DiagramInfo, data: ClipData, at: Selection | null) {
  if (!info.model) return;
  const r = pasteClip(info.model, info.lines, data, at);
  if (!r || !r.edits.length) return;
  commit(r);
  useApp.getState().setMulti(r.selectAll);
}

/** Pastes into the selected package / after the selected message (or at the end). */
export function pasteItems(info: DiagramInfo) {
  if (clip && canPaste(info)) paste(info, clip, useApp.getState().selection);
}

/** A copy of the selection right next to it (same package; after the last selected message). */
export function duplicateItems(info: DiagramInfo, sels: Selection[] = selectedItems()) {
  const data = copySelection(info.model, info.lines, sels);
  const m = info.model;
  if (!data || !m) return;
  let at: Selection | null = null;
  if (m.type === "sequence") {
    const lines = sels.filter((s) => s.type === "message").map((s) => (s as { line: number }).line);
    if (lines.length) at = { type: "message", line: Math.max(...lines) };
  } else {
    const first = m.entities.find((e) => sels.some((s) => (s.type === "entity" || s.type === "member") && s.id === e.id));
    const pkg = first ? entityPackage(m, first) : null;
    if (pkg) at = { type: "package", line: pkg.line };
  }
  paste(info, data, at);
}
