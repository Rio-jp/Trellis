import { ask, open, save } from "@tauri-apps/plugin-dialog";
import { useApp } from "../store";
import { activateTab, anyDirty, findTabByPath, markActiveSaved, openTab } from "./documents";
import { getText } from "./editorBridge";
import { findBlocks } from "./plantuml/blocks";
import { isTauri, readTextFile, writeBase64File, writeTextFile } from "./tauri";
import { t } from "./i18n";

const pumlFilters = () => [
  { name: "PlantUML", extensions: ["puml", "plantuml", "pu", "iuml", "wsd", "txt"] },
  { name: t("file.allFiles"), extensions: ["*"] },
];

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

function stripExt(path: string): string {
  return path.replace(/\.[^.\\/]+$/, "");
}

export async function confirmDiscardAll(): Promise<boolean> {
  if (!anyDirty()) return true;
  const msg = t("file.confirmQuit");
  if (!isTauri) return window.confirm(msg);
  return ask(msg, { title: "Trellis", kind: "warning", okLabel: t("file.discardAndQuit"), cancelLabel: t("common.cancel") });
}

export function newDocument(source: string) {
  openTab(source, null);
}

export async function openPath(path: string, opts: { silent?: boolean } = {}) {
  const app = useApp.getState();
  const existing = findTabByPath(path);
  if (existing) {
    activateTab(existing.id);
    return;
  }
  try {
    const text = (await readTextFile(path)).split("\r\n").join("\n");
    openTab(text, path);
    app.pushRecent(path);
  } catch (e) {
    if (!opts.silent) app.toast(t("file.openFailed", { error: String(e) }), "error");
  }
}

export async function openFile() {
  const picked = await open({ multiple: true, directory: false, filters: pumlFilters() });
  const paths = Array.isArray(picked) ? picked : picked ? [picked] : [];
  for (const p of paths) await openPath(p);
}

export async function saveFile(saveAs = false): Promise<boolean> {
  const app = useApp.getState();
  let path = app.filePath;
  if (!path || saveAs) {
    const picked = await save({ filters: pumlFilters(), defaultPath: path ?? "diagram.puml" });
    if (!picked) return false;
    path = picked;
  }
  const text = getText();
  try {
    await writeTextFile(path, text);
    markActiveSaved(path, text);
    app.pushRecent(path);
    app.toast(t("file.saved", { name: baseName(path) }));
    return true;
  } catch (e) {
    app.toast(t("file.saveFailed", { error: String(e) }), "error");
    return false;
  }
}

function defaultExportName(ext: string): string {
  const app = useApp.getState();
  const blocks = findBlocks(app.source);
  const block = blocks[Math.min(app.activeBlock, blocks.length - 1)];
  const base = app.filePath ? stripExt(app.filePath) : block.name || "diagram";
  return blocks.length > 1 ? `${base}-${app.activeBlock + 1}.${ext}` : `${base}.${ext}`;
}

export async function exportSvg() {
  const app = useApp.getState();
  if (!app.render.svg) return;
  const path = await save({ filters: [{ name: "SVG", extensions: ["svg"] }], defaultPath: defaultExportName("svg") });
  if (!path) return;
  await writeTextFile(path, app.render.svg);
  app.toast(t("file.svgExported", { name: baseName(path) }));
}

export async function svgToPngBase64(svg: string, scale = 2): Promise<string> {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  const vb = root.getAttribute("viewBox")?.split(/[\s,]+/).map(Number);
  const width = vb?.[2] ?? Number.parseFloat(root.getAttribute("width") ?? "800");
  const height = vb?.[3] ?? Number.parseFloat(root.getAttribute("height") ?? "600");
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  const markup = new XMLSerializer().serializeToString(root);
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(t("file.svgToImageFailed")));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportPng() {
  const app = useApp.getState();
  if (!app.render.svg) return;
  const path = await save({ filters: [{ name: "PNG", extensions: ["png"] }], defaultPath: defaultExportName("png") });
  if (!path) return;
  try {
    await writeBase64File(path, await svgToPngBase64(app.render.svg));
    app.toast(t("file.pngExported", { name: baseName(path) }));
  } catch (e) {
    app.toast(String(e), "error");
  }
}

export async function copyImage() {
  const app = useApp.getState();
  if (!app.render.svg) return;
  try {
    const b64 = await svgToPngBase64(app.render.svg);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([bytes], { type: "image/png" }) })]);
    app.toast(t("file.imageCopied"));
  } catch {
    await navigator.clipboard.writeText(app.render.svg);
    app.toast(t("file.svgCopied"));
  }
}

export function windowTitle(path: string | null, dirty: boolean): string {
  return `${dirty ? "● " : ""}${path ? baseName(path) : t("doc.untitled")} - Trellis`;
}
