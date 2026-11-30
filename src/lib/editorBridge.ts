/**
 * The CodeMirror view is the single source of truth for the document.
 * Visual edits are dispatched as transactions so that undo/redo works the
 * same in every mode.
 */
import { closeBrackets } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from "@codemirror/commands";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Compartment, EditorSelection, EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import { lineEditsToChanges } from "./plantuml/cmEdits";
import { plantUml, setErrorLine } from "./plantuml/language";
import type { EditResult } from "./plantuml/lineEdits";
import { useApp } from "../store";

let view: EditorView | null = null;
const wrapCompartment = new Compartment();
const fontCompartment = new Compartment();

function fontTheme(size: number) {
  return EditorView.theme({ "&": { fontSize: `${size}px` } });
}

export function getView(): EditorView | null {
  return view;
}

function buildExtensions(): Extension {
  const { settings } = useApp.getState();
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    history(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    highlightSelectionMatches(),
    placeholder("@startuml ... @enduml"),
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap, ...searchKeymap]),
    plantUml(),
    wrapCompartment.of(settings.wordWrap ? EditorView.lineWrapping : []),
    fontCompartment.of(fontTheme(settings.fontSize)),
    EditorView.updateListener.of((u) => {
      const app = useApp.getState();
      if (u.docChanged) app.setSource(u.state.doc.toString());
      if (u.docChanged || u.selectionSet) {
        app.setCursorLine(u.state.doc.lineAt(u.state.selection.main.head).number - 1);
      }
    }),
  ];
}

export function createEditor(parent: HTMLElement): EditorView {
  if (view) {
    parent.appendChild(view.dom);
    return view;
  }
  view = new EditorView({
    parent,
    state: EditorState.create({ doc: useApp.getState().source, extensions: buildExtensions() }),
  });
  return view;
}

export function configureEditor(opts: { wordWrap: boolean; fontSize: number }) {
  view?.dispatch({
    effects: [
      wrapCompartment.reconfigure(opts.wordWrap ? EditorView.lineWrapping : []),
      fontCompartment.reconfigure(fontTheme(opts.fontSize)),
    ],
  });
}

export function getText(): string {
  return view ? view.state.doc.toString() : useApp.getState().source;
}

/** Replaces the whole document (open / new file). Clears undo history. */
export function loadDocument(text: string) {
  useApp.getState().setSource(text);
  view?.setState(EditorState.create({ doc: text, extensions: buildExtensions() }));
}

// Per-tab editor states (document + undo history + selection).
const tabStates = new Map<string, EditorState>();

export function stashTabState(docId: string) {
  if (view) tabStates.set(docId, view.state);
}

export function restoreTabState(docId: string, fallbackText: string) {
  const state = tabStates.get(docId) ?? EditorState.create({ doc: fallbackText, extensions: buildExtensions() });
  tabStates.delete(docId);
  useApp.getState().setSource(state.doc.toString());
  if (view) {
    view.setState(state);
    const { settings } = useApp.getState();
    configureEditor({ wordWrap: settings.wordWrap, fontSize: settings.fontSize });
  }
}

export function dropTabState(docId: string) {
  tabStates.delete(docId);
}

export function focusEditor() {
  view?.focus();
}

/** Removes keyboard focus from the (possibly hidden) code editor. */
export function blurEditor() {
  if (view?.hasFocus) view.contentDOM.blur();
}

export function applyEdit(result: EditResult, userEvent = "input.visual") {
  const app = useApp.getState();
  if (result.edits.length === 0) return;
  if (!view) return;
  const changes = lineEditsToChanges(view.state.doc, result.edits);
  view.dispatch({ changes, userEvent, scrollIntoView: false });
  if (result.select) app.select(result.select);
}

export function insertAtCursor(text: string) {
  if (!view) return;
  const caret = text.indexOf("$0");
  const clean = text.replace("$0", "");
  const { from, to } = view.state.selection.main;
  const line = view.state.doc.lineAt(from);
  // Insert on its own line when the caret is in the middle of content.
  const needsNewline = line.text.trim() !== "" && from === to;
  const prefix = needsNewline ? "\n" : "";
  const insertAt = needsNewline ? line.to : from;
  const anchor = insertAt + prefix.length + (caret >= 0 ? caret : clean.length);
  view.dispatch({
    changes: { from: insertAt, to: needsNewline ? insertAt : to, insert: prefix + clean },
    selection: EditorSelection.cursor(anchor),
    scrollIntoView: true,
    userEvent: "input.snippet",
  });
  view.focus();
}

export function revealLine(line: number, focus = true) {
  if (!view) return;
  const l = view.state.doc.line(Math.min(Math.max(line, 0), view.state.doc.lines - 1) + 1);
  view.dispatch({ selection: EditorSelection.range(l.from, l.to), scrollIntoView: true });
  if (focus) view.focus();
}

export function markErrorLine(line: number | null) {
  view?.dispatch({ effects: setErrorLine.of(line) });
}

export function editorUndo() {
  if (view) undo(view);
}

export function editorRedo() {
  if (view) redo(view);
}
