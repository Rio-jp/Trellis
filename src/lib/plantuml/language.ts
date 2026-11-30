import {
  autocompletion,
  snippetCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { HighlightStyle, StreamLanguage, syntaxHighlighting, type StringStream } from "@codemirror/language";
import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { getLang, t as tr } from "../i18n";

const KEYWORDS = [
  // structure
  "class", "abstract", "interface", "enum", "annotation", "entity", "object", "map", "json", "struct", "record",
  "package", "namespace", "together", "rectangle", "frame", "folder", "node", "cloud", "database", "component",
  "artifact", "card", "file", "storage", "queue", "stack", "usecase", "actor", "participant", "boundary",
  "control", "collections", "state", "port", "portin", "portout",
  // sequence
  "alt", "else", "opt", "loop", "par", "break", "critical", "group", "end", "ref", "over", "activate",
  "deactivate", "destroy", "create", "return", "autonumber", "newpage", "box",
  // activity
  "start", "stop", "if", "then", "elseif", "endif", "while", "endwhile", "repeat", "fork", "again", "split",
  "partition", "detach", "kill", "switch", "case", "endswitch",
  // misc
  "note", "left", "right", "top", "bottom", "of", "on", "link", "as", "title", "header", "footer", "legend",
  "endlegend", "caption", "skinparam", "hide", "show", "remove", "direction", "extends", "implements", "lasts",
  "starts", "ends", "happens", "at", "and", "days", "is",
];
const KEYWORD_SET = new Set(KEYWORDS);

interface State {
  inBlockComment: boolean;
}

const plantUmlStream = StreamLanguage.define<State>({
  name: "plantuml",
  startState: () => ({ inBlockComment: false }),
  token(stream: StringStream, state: State) {
    if (state.inBlockComment) {
      if (stream.skipTo("'/")) {
        stream.match("'/");
        state.inBlockComment = false;
      } else stream.skipToEnd();
      return "blockComment";
    }
    if (stream.sol()) {
      stream.eatSpace();
      if (stream.match(/^@(start|end)\w+/)) return "meta";
      if (stream.match(/^!\w+/)) return "processingInstruction";
    }
    if (stream.eatSpace()) return null;
    if (stream.match("/'")) {
      state.inBlockComment = true;
      return "blockComment";
    }
    if (stream.peek() === "'") {
      stream.skipToEnd();
      return "lineComment";
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return "string";
    if (stream.match(/^<<[^>]*>>/)) return "annotation";
    if (stream.match(/^#[\w]+/)) return "color";
    if (stream.match(/^[ox*#}<|^+]?(?:<\|?|\\\\?|\/\/?)?[-.]+(?:\[[^\]]*\])?(?:(?:up|down|left|right|u|d|l|r)[-.]*)?[-.]*(?:\|?>>?|\\\\?|\/\/?)?[ox*#{|^+]?/) && /[-.]/.test(stream.current()))
      return "operator";
    if (stream.match(/^:\s?/)) {
      // Rest of the line is a label.
      stream.skipToEnd();
      return "labelName";
    }
    if (stream.match(/^[+\-#~](?=\w)/)) return "modifier";
    if (stream.match(/^[\p{L}\p{N}_$]+/u)) {
      const w = stream.current().toLowerCase();
      if (KEYWORD_SET.has(w)) return "keyword";
      return "variableName";
    }
    if (stream.match(/^[{}()[\]]/)) return "bracket";
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: "'" } },
});

export const plantUmlHighlight = HighlightStyle.define([
  { tag: t.meta, color: "var(--hl-meta)", fontWeight: "600" },
  { tag: t.processingInstruction, color: "var(--hl-meta)" },
  { tag: [t.lineComment, t.blockComment], color: "var(--hl-comment)", fontStyle: "italic" },
  { tag: t.string, color: "var(--hl-string)" },
  { tag: t.annotation, color: "var(--hl-annotation)" },
  { tag: t.color, color: "var(--hl-color)" },
  { tag: t.operator, color: "var(--hl-operator)", fontWeight: "600" },
  { tag: t.labelName, color: "var(--hl-label)" },
  { tag: t.keyword, color: "var(--hl-keyword)", fontWeight: "600" },
  { tag: t.modifier, color: "var(--hl-modifier)" },
  { tag: t.variableName, color: "var(--hl-name)" },
  { tag: t.bracket, color: "var(--hl-bracket)" },
]);

// ------------------------------------------------------------ completion

const SKINPARAMS = [
  "handwritten true", "shadowing false", "monochrome true", "linetype ortho", "linetype polyline",
  "backgroundColor", "defaultFontName", "defaultFontSize", "roundCorner", "ArrowColor", "ClassBackgroundColor",
  "ClassBorderColor", "ParticipantBackgroundColor", "sequenceMessageAlign center", "responseMessageBelowArrow true",
  "maxMessageSize", "classAttributeIconSize 0", "groupInheritance 2", "nodesep", "ranksep", "dpi",
];

/** Built per UI language (details and placeholder words are localized). */
const snippetCache = new Map<string, Completion[]>();
function snippetCompletions(): Completion[] {
  const lang = getLang();
  const cached = snippetCache.get(lang);
  if (cached) return cached;
  const list: Completion[] = [
    snippetCompletion("class ${Name} {\n\t${+field : Type}\n}", { label: "class {…}", detail: tr("completion.class"), type: "keyword" }),
    snippetCompletion("interface ${Name} {\n\t${}\n}", { label: "interface {…}", detail: tr("completion.interface"), type: "keyword" }),
    snippetCompletion("enum ${Name} {\n\t${VALUE}\n}", { label: "enum {…}", detail: tr("completion.enum"), type: "keyword" }),
    snippetCompletion("object ${name} {\n\t${field} = ${value}\n}", { label: "object {…}", detail: tr("completion.object"), type: "keyword" }),
    snippetCompletion("alt ${condition}\n\t${}\nelse ${other}\n\t\nend", { label: "alt / else / end", detail: tr("completion.alt"), type: "keyword" }),
    snippetCompletion("loop ${condition}\n\t${}\nend", { label: "loop / end", detail: tr("completion.loop"), type: "keyword" }),
    snippetCompletion("opt ${condition}\n\t${}\nend", { label: "opt / end", detail: tr("completion.opt"), type: "keyword" }),
    snippetCompletion("note ${right} of ${target}\n\t${text}\nend note", { label: "note … end note", detail: tr("completion.note"), type: "keyword" }),
    snippetCompletion("if (${condition}) then (${yes})\n\t:${action};\nelse (${no})\n\t:${action};\nendif", { label: "if / else / endif", detail: tr("completion.if"), type: "keyword" }),
    snippetCompletion("package ${name} {\n\t${}\n}", { label: "package {…}", detail: tr("completion.package"), type: "keyword" }),
    snippetCompletion("note ${right} of ${target} : ${text}", { label: "note right of … : …", detail: tr("completion.noteLine"), type: "keyword" }),
    snippetCompletion('note "${text}" as ${N1}', { label: 'note "…" as N1', detail: tr("completion.noteFloating"), type: "keyword" }),
    snippetCompletion("note over ${A}, ${B} : ${text}", { label: "note over A, B", detail: tr("completion.noteOver"), type: "keyword" }),
    snippetCompletion("legend ${right}\n\t${" + tr("completion.legend") + "}\nendlegend", { label: "legend … endlegend", detail: tr("completion.legend"), type: "keyword" }),
    snippetCompletion("title ${" + tr("completion.title") + "}", { label: "title", detail: tr("completion.title"), type: "keyword" }),
    snippetCompletion("left to right direction", { label: "left to right direction", detail: tr("completion.leftToRight"), type: "keyword" }),
    snippetCompletion("hide empty members", { label: "hide empty members", detail: tr("completion.hideEmpty"), type: "keyword" }),
    snippetCompletion("together {\n\t${}\n}", { label: "together {…}", detail: tr("completion.together"), type: "keyword" }),
    snippetCompletion("activate ${A}\n${}\ndeactivate ${A}", { label: "activate … deactivate", detail: tr("completion.activate"), type: "keyword" }),
    snippetCompletion("== ${" + tr("completion.divider") + "} ==", { label: "== … ==", detail: tr("completion.divider"), type: "keyword" }),
    snippetCompletion("ref over ${A}, ${B} : ${" + tr("completion.ref") + "}", { label: "ref over", detail: tr("completion.ref"), type: "keyword" }),
    snippetCompletion("abstract class ${Name} {\n\t${}\n}", { label: "abstract class {…}", detail: tr("completion.abstract"), type: "keyword" }),
    snippetCompletion("map ${name} {\n\t${key} => ${value}\n}", { label: "map {…}", detail: tr("completion.map"), type: "keyword" }),
    snippetCompletion("!option handwritten true", { label: "!option handwritten true", detail: tr("completion.handwritten"), type: "keyword" }),
  ];
  snippetCache.set(lang, list);
  return list;
}

function collectNames(doc: string): string[] {
  const names = new Set<string>();
  const re = /^\s*(?:class|abstract class|interface|enum|object|map|participant|actor|database|entity|boundary|control|collections|queue|usecase|component|node|state)\s+(?:"[^"]+"\s+as\s+)?([\p{L}\p{N}_.$]+)/gimu;
  for (const m of doc.matchAll(re)) names.add(m[1]);
  const rel = /^\s*([\p{L}\p{N}_.$]+)\s*[-.<>|*o]{2,}/gmu;
  for (const m of doc.matchAll(rel)) names.add(m[1]);
  return [...names];
}

function completions(ctx: CompletionContext): CompletionResult | null {
  const line = ctx.state.doc.lineAt(ctx.pos);
  const before = line.text.slice(0, ctx.pos - line.from);
  const skin = /^\s*skinparam\s+(\w*)$/i.exec(before);
  if (skin) {
    return {
      from: ctx.pos - skin[1].length,
      options: SKINPARAMS.map((s) => ({ label: s, type: "property" })),
    };
  }
  const theme = /^\s*!theme\s+([\w-]*)$/i.exec(before);
  if (theme) {
    return {
      from: ctx.pos - theme[1].length,
      options: ["plain", "cerulean", "materia", "sketchy-outline", "toy", "vibrant", "mono", "amiga", "blueprint", "minty", "united", "spacelab", "superhero", "hacker"].map((s) => ({ label: s, type: "constant" })),
    };
  }
  const word = ctx.matchBefore(/[\p{L}\p{N}_$!@]+/u);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  const names = collectNames(ctx.state.doc.toString()).map((n) => ({ label: n, type: "variable", boost: 1 }));
  const keywords = KEYWORDS.map((k) => ({ label: k, type: "keyword" }));
  const directives = ["@startuml", "@enduml", "!theme", "!pragma", "!include", "!define"].map((k) => ({ label: k, type: "namespace" }));
  return {
    from: word.from,
    options: [...snippetCompletions(), ...names, ...keywords, ...directives],
    validFor: /^[\p{L}\p{N}_$!@]*$/u,
  };
}

// ------------------------------------------------------------ error line

export const setErrorLine = StateEffect.define<number | null>();

const errorLineDeco = Decoration.line({ class: "cm-error-line" });

export const errorLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setErrorLine)) {
        if (e.value === null || e.value < 0 || e.value >= tr.state.doc.lines) deco = Decoration.none;
        else deco = Decoration.set([errorLineDeco.range(tr.state.doc.line(e.value + 1).from)]);
      }
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function plantUml(): Extension {
  return [
    plantUmlStream,
    syntaxHighlighting(plantUmlHighlight),
    autocompletion({ override: [completions], icons: false }),
    errorLineField,
  ];
}
