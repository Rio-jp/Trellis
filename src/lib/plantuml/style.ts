/**
 * GUI-editable "look" settings. Each option maps to one directive line inside
 * the diagram block (e.g. `skinparam linetype ortho`), so the source stays
 * plain PlantUML.
 */
import { blockInsertLine, type Block } from "./blocks";
import type { DiagramType } from "./detect";
import type { LineEdit } from "./lineEdits";
import { t } from "../i18n";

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
    get label() { return t("style.theme"); },
    get group() { return t("styleGroup.general"); },
    kind: "select",
    choices: [{ value: "", get label() { return t("style.choice.default"); } }, ...THEMES.map((t) => ({ value: t, label: t }))],
    match: /^\s*!theme\s+(\S+)/i,
    read: (m) => m[1],
    write: (v) => (v ? `!theme ${v}` : null),
  },
  {
    key: "title",
    get label() { return t("style.title"); },
    get group() { return t("styleGroup.general"); },
    kind: "text",
    perFile: true,
    match: /^\s*title\s+(.+?)\s*$/i,
    read: (m) => m[1],
    write: (v) => (v.trim() ? `title ${v.trim()}` : null),
  },
  {
    key: "direction",
    get label() { return t("style.direction"); },
    get group() { return t("styleGroup.general"); },
    kind: "select",
    only: ["class", "object", "usecase", "component", "deployment", "state", "er", "other"],
    choices: [
      { value: "", get label() { return t("style.choice.topToBottom"); } },
      { value: "left to right direction", get label() { return t("style.choice.leftToRight"); } },
    ],
    match: /^\s*(left to right direction|top to bottom direction)\s*$/i,
    read: (m) => m[1].toLowerCase(),
    write: (v) => v || null,
  },
  {
    key: "linetype",
    get label() { return t("style.linetype"); },
    get group() { return t("styleGroup.general"); },
    kind: "select",
    only: ["class", "object", "usecase", "component", "deployment", "state", "er", "other"],
    choices: [
      { value: "", get label() { return t("style.choice.curved"); } },
      { value: "ortho", get label() { return t("style.choice.ortho"); } },
      { value: "polyline", get label() { return t("style.choice.polyline"); } },
    ],
    ...skin("linetype"),
  },
  {
    key: "handwritten",
    get label() { return t("style.handwritten"); },
    get group() { return t("styleGroup.general"); },
    kind: "toggle",
    // PlantUML 1.2025: `skinparam handwritten` is deprecated (draws a warning); `!option` replaces it.
    match: /^\s*(?:!option|skinparam)\s+handwritten\s+true\s*$/i,
    read: () => "true",
    write: (v) => (v === "true" ? "!option handwritten true" : null),
  },
  { key: "shadowing", get label() { return t("style.shadowing"); }, get group() { return t("styleGroup.general"); }, kind: "toggle", match: /^\s*skinparam\s+shadowing\s+false\s*$/i, read: () => "true", write: (v) => (v === "true" ? "skinparam shadowing false" : null) },
  { key: "monochrome", get label() { return t("style.monochrome"); }, get group() { return t("styleGroup.general"); }, kind: "toggle", ...skin("monochrome"), write: (v) => (v === "true" ? "skinparam monochrome true" : null) },
  { key: "backgroundColor", get label() { return t("style.backgroundColor"); }, get group() { return t("styleGroup.colors"); }, kind: "color", ...skin("backgroundColor") },
  { key: "defaultFontName", get label() { return t("style.defaultFontName"); }, get group() { return t("styleGroup.colors"); }, kind: "select", choices: FONTS.map((f) => ({ value: f, get label() { return f || t("style.choice.default"); } })), ...skin("defaultFontName") },
  { key: "defaultFontSize", get label() { return t("style.defaultFontSize"); }, get group() { return t("styleGroup.colors"); }, kind: "number", ...skin("defaultFontSize") },
  { key: "roundCorner", get label() { return t("style.roundCorner"); }, get group() { return t("styleGroup.colors"); }, kind: "number", ...skin("roundCorner") },
  { key: "arrowColor", get label() { return t("style.arrowColor"); }, get group() { return t("styleGroup.colors"); }, kind: "color", ...skin("ArrowColor") },
  { key: "classBg", get label() { return t("style.classBg"); }, get group() { return t("styleGroup.colors"); }, kind: "color", only: ["class"], ...skin("ClassBackgroundColor") },
  { key: "classBorder", get label() { return t("style.classBorder"); }, get group() { return t("styleGroup.colors"); }, kind: "color", only: ["class"], ...skin("ClassBorderColor") },
  { key: "objectBg", get label() { return t("style.objectBg"); }, get group() { return t("styleGroup.colors"); }, kind: "color", only: ["object"], ...skin("ObjectBackgroundColor") },
  { key: "participantBg", get label() { return t("style.participantBg"); }, get group() { return t("styleGroup.colors"); }, kind: "color", only: ["sequence"], ...skin("ParticipantBackgroundColor") },

  { key: "hideEmpty", get label() { return t("style.hideEmpty"); }, get group() { return t("styleGroup.class"); }, kind: "toggle", only: ["class", "object"], ...flag("hide empty members") },
  { key: "hideCircle", get label() { return t("style.hideCircle"); }, get group() { return t("styleGroup.class"); }, kind: "toggle", only: ["class"], ...flag("hide circle") },
  {
    key: "iconSize",
    get label() { return t("style.iconSize"); },
    get group() { return t("styleGroup.class"); },
    kind: "toggle",
    only: ["class"],
    match: /^\s*skinparam\s+classAttributeIconSize\s+0\s*$/i,
    read: () => "true",
    write: (v) => (v === "true" ? "skinparam classAttributeIconSize 0" : null),
  },
  {
    key: "groupInheritance",
    get label() { return t("style.groupInheritance"); },
    get group() { return t("styleGroup.class"); },
    kind: "toggle",
    only: ["class"],
    match: /^\s*skinparam\s+groupInheritance\s+\d+\s*$/i,
    read: () => "true",
    write: (v) => (v === "true" ? "skinparam groupInheritance 2" : null),
  },

  {
    key: "packageStyle",
    get label() { return t("style.packageStyle"); },
    get group() { return t("styleGroup.class"); },
    kind: "select",
    only: ["class", "object", "usecase", "component", "deployment"],
    choices: [
      { value: "", get label() { return t("style.choice.default"); } },
      ...(["rectangle", "frame", "folder", "node", "cloud", "database"] as const).map((v) => ({ value: v, get label() { return t(`packageKind.${v}`); } })),
    ],
    ...skin("packageStyle"),
  },

  { key: "autonumber", get label() { return t("style.autonumber"); }, get group() { return t("styleGroup.sequence"); }, kind: "toggle", only: ["sequence"], match: /^\s*autonumber\b.*$/i, read: () => "true", write: (v) => (v === "true" ? "autonumber" : null) },
  { key: "footbox", get label() { return t("style.footbox"); }, get group() { return t("styleGroup.sequence"); }, kind: "toggle", only: ["sequence"], ...flag("hide footbox") },
  { key: "teoz", get label() { return t("style.teoz"); }, get group() { return t("styleGroup.sequence"); }, kind: "toggle", only: ["sequence"], ...flag("!pragma teoz true") },
  {
    key: "msgAlign",
    get label() { return t("style.msgAlign"); },
    get group() { return t("styleGroup.sequence"); },
    kind: "select",
    only: ["sequence"],
    choices: [
      { value: "", get label() { return t("style.choice.alignLeft"); } },
      { value: "center", get label() { return t("style.choice.alignCenter"); } },
      { value: "right", get label() { return t("style.choice.alignRight"); } },
      { value: "direction", get label() { return t("style.choice.alignDirection"); } },
    ],
    ...skin("sequenceMessageAlign"),
  },
  { key: "respBelow", get label() { return t("style.respBelow"); }, get group() { return t("styleGroup.sequence"); }, kind: "toggle", only: ["sequence"], ...skin("responseMessageBelowArrow"), write: (v) => (v === "true" ? "skinparam responseMessageBelowArrow true" : null) },
  { key: "maxMsg", get label() { return t("style.maxMsg"); }, get group() { return t("styleGroup.sequence"); }, kind: "number", only: ["sequence"], ...skin("maxMessageSize") },
  { key: "padding", get label() { return t("style.padding"); }, get group() { return t("styleGroup.sequence"); }, kind: "number", only: ["sequence"], ...skin("ParticipantPadding") },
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
