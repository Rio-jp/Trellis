/**
 * GUI-editable "look" settings. Each option maps to one directive line inside
 * the diagram block (e.g. `skinparam linetype ortho`), so the source stays
 * plain PlantUML.
 */
import { blockInsertLine, type Block } from "./blocks";
import type { DiagramType } from "./detect";
import type { LineEdit } from "./lineEdits";

export const THEMES = [
  "amiga", "aws-orange", "black-knight", "bluegray", "blueprint", "carbon-gray", "cerulean",
  "cerulean-outline", "cloudscape-design", "crt-amber", "crt-green", "cyborg", "cyborg-outline",
  "hacker", "lightgray", "mars", "materia", "materia-outline", "metal", "mimeograph", "minty",
  "mono", "plain", "reddress-darkblue", "reddress-darkgreen", "reddress-darkorange",
  "reddress-darkred", "reddress-lightblue", "reddress-lightgreen", "reddress-lightorange",
  "reddress-lightred", "sandstone", "silver", "sketchy", "sketchy-outline", "spacelab",
  "spacelab-white", "sunlust", "superhero", "superhero-outline", "toy", "united", "vibrant",
];

export const FONTS = ["", "Meiryo", "Yu Gothic UI", "BIZ UDPGothic", "MS Gothic", "Noto Sans JP", "Arial", "Segoe UI", "Consolas", "Courier New"];

export type StyleKind = "select" | "toggle" | "color" | "number" | "text";

export interface StyleOption {
  key: string;
  label: string;
  group: string;
  kind: StyleKind;
  choices?: Array<{ value: string; label: string }>;
  /** Restrict to these diagram types (undefined: all `@startuml` diagrams). */
  only?: DiagramType[];
  match: RegExp;
  /** Extracts the current value from a matching line. */
  read: (m: RegExpExecArray) => string;
  /** Produces the directive line for a value, or null to remove it. */
  write: (value: string) => string | null;
  hint?: string;
  /** Content of one diagram rather than a look (never part of the shared defaults). */
  perFile?: boolean;
}

const skin = (name: string): Pick<StyleOption, "match" | "read" | "write"> => ({
  match: new RegExp(`^\\s*skinparam\\s+${name}\\s+(.+?)\\s*$`, "i"),
  read: (m) => m[1],
  write: (v) => (v === "" ? null : `skinparam ${name} ${v}`),
});

const flag = (line: string): Pick<StyleOption, "match" | "read" | "write"> => ({
  match: new RegExp(`^\\s*${line.replace(/ /g, "\\s+")}\\s*$`, "i"),
  read: () => "true",
  write: (v) => (v === "true" ? line : null),
});

export const STYLE_OPTIONS: StyleOption[] = [
  {
    key: "theme",
    label: "テーマ",
    group: "全体",
    kind: "select",
    choices: [{ value: "", label: "(標準)" }, ...THEMES.map((t) => ({ value: t, label: t }))],
    match: /^\s*!theme\s+(\S+)/i,
    read: (m) => m[1],
    write: (v) => (v ? `!theme ${v}` : null),
  },
  {
    key: "title",
    label: "タイトル",
    group: "全体",
    kind: "text",
    perFile: true,
    match: /^\s*title\s+(.+?)\s*$/i,
    read: (m) => m[1],
    write: (v) => (v.trim() ? `title ${v.trim()}` : null),
  },
  {
    key: "direction",
    label: "レイアウト方向",
    group: "全体",
    kind: "select",
    only: ["class", "object", "usecase", "component", "deployment", "state", "er", "other"],
    choices: [
      { value: "", label: "上から下 (標準)" },
      { value: "left to right direction", label: "左から右" },
    ],
    match: /^\s*(left to right direction|top to bottom direction)\s*$/i,
    read: (m) => m[1].toLowerCase(),
    write: (v) => v || null,
  },
  {
    key: "linetype",
    label: "線の形",
    group: "全体",
    kind: "select",
    only: ["class", "object", "usecase", "component", "deployment", "state", "er", "other"],
    choices: [
      { value: "", label: "曲線 (標準)" },
      { value: "ortho", label: "直角" },
      { value: "polyline", label: "折れ線" },
    ],
    ...skin("linetype"),
  },
  {
    key: "handwritten",
    label: "手書き風",
    group: "全体",
    kind: "toggle",
    // PlantUML 1.2025: `skinparam handwritten` is deprecated (draws a warning); `!option` replaces it.
    match: /^\s*(?:!option|skinparam)\s+handwritten\s+true\s*$/i,
    read: () => "true",
    write: (v) => (v === "true" ? "!option handwritten true" : null),
  },
  { key: "shadowing", label: "影を付けない", group: "全体", kind: "toggle", match: /^\s*skinparam\s+shadowing\s+false\s*$/i, read: () => "true", write: (v) => (v === "true" ? "skinparam shadowing false" : null) },
  { key: "monochrome", label: "モノクロ", group: "全体", kind: "toggle", ...skin("monochrome"), write: (v) => (v === "true" ? "skinparam monochrome true" : null) },
  { key: "backgroundColor", label: "背景色", group: "色・フォント", kind: "color", ...skin("backgroundColor") },
  { key: "defaultFontName", label: "フォント", group: "色・フォント", kind: "select", choices: FONTS.map((f) => ({ value: f, label: f || "(標準)" })), ...skin("defaultFontName") },
  { key: "defaultFontSize", label: "文字サイズ", group: "色・フォント", kind: "number", ...skin("defaultFontSize") },
  { key: "roundCorner", label: "角の丸み", group: "色・フォント", kind: "number", ...skin("roundCorner") },
  { key: "arrowColor", label: "線の色", group: "色・フォント", kind: "color", ...skin("ArrowColor") },
  { key: "classBg", label: "クラスの背景色", group: "色・フォント", kind: "color", only: ["class"], ...skin("ClassBackgroundColor") },
  { key: "objectBg", label: "オブジェクトの背景色", group: "色・フォント", kind: "color", only: ["object"], ...skin("ObjectBackgroundColor") },
  { key: "participantBg", label: "参加者の背景色", group: "色・フォント", kind: "color", only: ["sequence"], ...skin("ParticipantBackgroundColor") },

  { key: "hideEmpty", label: "空のメンバー欄を隠す", group: "クラス図", kind: "toggle", only: ["class", "object"], ...flag("hide empty members") },
  { key: "hideCircle", label: "クラスのアイコン(C/I/E)を隠す", group: "クラス図", kind: "toggle", only: ["class"], ...flag("hide circle") },
  {
    key: "iconSize",
    label: "可視性を記号 (+ - #) で表示",
    group: "クラス図",
    kind: "toggle",
    only: ["class"],
    match: /^\s*skinparam\s+classAttributeIconSize\s+0\s*$/i,
    read: () => "true",
    write: (v) => (v === "true" ? "skinparam classAttributeIconSize 0" : null),
  },
  {
    key: "groupInheritance",
    label: "継承線をまとめる",
    group: "クラス図",
    kind: "toggle",
    only: ["class"],
    match: /^\s*skinparam\s+groupInheritance\s+\d+\s*$/i,
    read: () => "true",
    write: (v) => (v === "true" ? "skinparam groupInheritance 2" : null),
  },

  { key: "autonumber", label: "メッセージに番号を振る", group: "シーケンス図", kind: "toggle", only: ["sequence"], match: /^\s*autonumber\b.*$/i, read: () => "true", write: (v) => (v === "true" ? "autonumber" : null) },
  { key: "footbox", label: "下部の参加者を隠す", group: "シーケンス図", kind: "toggle", only: ["sequence"], ...flag("hide footbox") },
  { key: "teoz", label: "新レイアウトエンジン (teoz)", group: "シーケンス図", kind: "toggle", only: ["sequence"], ...flag("!pragma teoz true") },
  {
    key: "msgAlign",
    label: "メッセージ文字の位置",
    group: "シーケンス図",
    kind: "select",
    only: ["sequence"],
    choices: [
      { value: "", label: "左 (標準)" },
      { value: "center", label: "中央" },
      { value: "right", label: "右" },
      { value: "direction", label: "矢印方向" },
    ],
    ...skin("sequenceMessageAlign"),
  },
  { key: "respBelow", label: "応答メッセージを矢印の下に", group: "シーケンス図", kind: "toggle", only: ["sequence"], ...skin("responseMessageBelowArrow"), write: (v) => (v === "true" ? "skinparam responseMessageBelowArrow true" : null) },
  { key: "maxMsg", label: "メッセージの折り返し幅", group: "シーケンス図", kind: "number", only: ["sequence"], ...skin("maxMessageSize") },
  { key: "padding", label: "参加者の間隔", group: "シーケンス図", kind: "number", only: ["sequence"], ...skin("ParticipantPadding") },
];

export function optionsFor(type: DiagramType, blockKind: string): StyleOption[] {
  if (blockKind !== "uml") return STYLE_OPTIONS.filter((o) => o.key === "theme" || o.key === "title");
  return STYLE_OPTIONS.filter((o) => !o.only || o.only.includes(type));
}

export interface StyleState {
  value: string;
  line: number | null;
}

export function readStyle(lines: string[], block: Block, opt: StyleOption): StyleState {
  const last = blockInsertLine(block, lines);
  for (let i = block.start; i < last; i++) {
    const m = opt.match.exec(lines[i] ?? "");
    if (m) return { value: opt.read(m), line: i };
  }
  return { value: "", line: null };
}

export function writeStyle(lines: string[], block: Block, opt: StyleOption, value: string): LineEdit[] {
  const cur = readStyle(lines, block, opt);
  const text = opt.write(value);
  if (cur.line !== null) {
    if (text === null) return [{ kind: "delete", line: cur.line, endLine: cur.line }];
    return [{ kind: "replace", line: cur.line, text }];
  }
  if (text === null) return [];
  // Theme must come first; other directives go right after `@startxxx`.
  const before = block.bare ? block.start : block.start + 1;
  return [{ kind: "insert", before, lines: [text] }];
}

/** Remembered look for one diagram type: option key -> value. */
export type StylePrefs = Record<string, string>;

/**
 * Directive lines for the remembered defaults of a diagram type. Options the
 * file already sets itself are skipped (the file wins). `!theme` comes first.
 */
export function styleDirectives(type: DiagramType, blockKind: string, prefs: StylePrefs | undefined, lines: string[], block: Block): string[] {
  if (!prefs) return [];
  const out: string[] = [];
  for (const opt of optionsFor(type, blockKind)) {
    const value = prefs[opt.key];
    if (!value || opt.perFile) continue;
    if (readStyle(lines, block, opt).line !== null) continue;
    const text = opt.write(value);
    if (text) out.push(text);
  }
  return out.sort((a, b) => Number(b.startsWith("!theme")) - Number(a.startsWith("!theme")));
}

/** Inserts directives right after `@startxxx` (or at the top of a bare block). */
export function injectDirectives(blockText: string, bare: boolean, directives: string[]): string {
  if (!directives.length) return blockText;
  const lines = blockText.split("\n");
  const at = bare ? 0 : 1;
  lines.splice(at, 0, ...directives);
  return lines.join("\n");
}
