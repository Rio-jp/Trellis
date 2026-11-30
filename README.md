**English** | [日本語](README.ja.md)

# Trellis

> **Trellis** — a lattice frame that supports climbing plants. It holds up the structure of your diagrams as you build them.

A desktop editor for building PlantUML diagrams in a GUI.
You don't need to memorize PlantUML syntax: create diagrams and adjust their appearance with clicks and drags.
What gets saved is plain PlantUML source, so you can share it with your existing tools and repositories as-is.

## Features

- **Four editing modes** (`Ctrl+1` to `Ctrl+4`)
  - **Preview**: shows just the diagram, large
  - **Split**: code on the left, preview on the right. Clicking the diagram jumps to the corresponding line
  - **Code**: an editor with completion and snippet insertion
  - **Direct edit**: edit by clicking and dragging while looking at the preview
- **Diagrams you can edit directly**: class, object, and sequence diagrams
  - Add elements, rename them (double-click / F2), delete them (Delete)
  - Relations and messages: pick a tool, then drag between elements
  - Class diagrams: hover a class to reveal connection points on its border; drag to another class to add a relation. Drag the ● handles at either end of a relation to reattach it to a different class
  - Sequence diagram groups (boxes): "Surround participants with a new group", drag participants in and out of groups, double-click a title to rename. Handy for distinguishing packages and layers
  - Packages: "Surround selected classes with a new package", drag classes in and out, double-click to rename, change the kind (folder, frame, node, …) and color. Delete removes only the frame and keeps the classes inside
  - Edit kind, stereotype, color, members, multiplicity, arrows, and more in the inspector
  - For other diagram types, click any text in the diagram to edit the corresponding source line
- **Every diagram type PlantUML supports can be displayed** (use case, activity, state, component, deployment, timing, ER, mind map, WBS, Gantt, JSON/YAML, Salt, nwdiag, and more)
- **Easy to start**: an empty diagram asks "What do you want to make?" and inserts a template for the chosen type. The palette can switch diagram types and search parts
- **Notes are edited on the diagram too**: attach one to the selected element with one click, double-click for multi-line editing (Shift+Enter for a new line), change position, target, and color
- **Right-click menus**: run actions in place for each element — "Add attribute", "Attach note", "Change kind", "Color", "Surround with fragment", and more
- **draw.io-like operation**
  - Click to select, **Ctrl+click** for multiple selection, drag on empty space for **rubber-band selection**, Ctrl+A to select all
  - Change color/stereotype for multiple elements at once, or delete them together
  - **Drag & drop to reorder**: sequence participants (left/right) and messages (up/down), class members (up/down, or move to another class)
- **Multiple files in tabs** (VS Code style): per-tab undo history, drag to reorder, middle-click / Ctrl+W to close, Ctrl+Tab to switch, previously open files are restored
- **30+ samples**: organized by category; picking one previews the actual diagram on the spot
- **Style adjustments in the GUI**: theme, layout direction, line style, hand-drawn look, fonts, colors, and more (written back as `skinparam`)
- **Fully offline**: the PlantUML engine (MIT build) is bundled. Layout is computed by the built-in Smetana engine when Graphviz is unavailable
- **Fast**: PlantUML stays resident (`-pipe` mode), so the JVM startup cost is paid only on the first render. Render results are cached
- **One shared Undo/Redo across all modes**: GUI operations are recorded as edits to the source

## Rendering speed

Measured with PlantUML 1.2025.10 / Java 11 / Windows 11.

| Measurement | Time |
| --- | --- |
| First render (including JVM startup; warmed up in the background at app launch) | approx. 450–550 ms |
| Small class/sequence diagrams (median, warm) | approx. 6–13 ms |
| Class diagram with 60 classes and 79 relations | approx. 80 ms |
| Sequence diagram with 12 participants and 150 messages | approx. 16 ms |

How it stays fast:

- PlantUML runs resident in `-pipe` mode, so JVM startup is paid only once
- JIT is limited to C1 (`-XX:TieredStopAtLevel=1`), which measured about 40% faster than with C2 for this workload
- Representative diagrams are rendered right after launch to warm up the JIT
- Instead of waiting a fixed time per input, "if a render is in progress, queue only the latest one" keeps render requests from piling up with no added latency
- Render results for identical source are cached (Undo/Redo and page switches are instant)
- On a syntax error, the last good diagram stays on screen to prevent flicker
- The default layout engine is the built-in Smetana (Graphviz starts an external process per render, which is slower)

## Requirements

| Purpose | What you need |
| --- | --- |
| Running | Java 11 or later (`java` via `JAVA_HOME` or `PATH`; the location can also be set in the settings screen) |
| Development | Node.js 20+, Rust (stable), the Tauri 2 prerequisites (WebView2 / MSVC on Windows) |
| Optional | Graphviz (used automatically if installed; not required) |

## Development

```sh
npm install
npm run app:dev     # fetches the PlantUML jar (SHA-256 verified) and starts tauri dev
npm test            # unit tests for the parser, edit operations, and SVG mapping
npm run dev         # develop the UI in a browser only (the dev server renders with the bundled jar)
npm run test:e2e    # E2E tests driving Edge (run while npm run dev is up)
npm run test:system -- --url http://localhost:1420/   # system test (see below)
npm run typecheck
cd src-tauri && cargo test   # Rust-side tests (render process management)
```

Build an installer locally (for checking behavior; no signing key needed):

```sh
npm run app:build
```

Distribution installers are built by GitHub Actions when merging to `main` (see "Releases and auto-update" below).

`scripts/fetch-plantuml.mjs` fetches `src-tauri/resources/plantuml.jar` and verifies it against the official release SHA-256 (the jar is not included in the repository).

## Releases and auto-update

Merging to `main` makes GitHub Actions build the Windows installers and place them in a Release of
[Rio-jp/Trellis](https://github.com/Rio-jp/Trellis/releases)
(overwriting the release if the version is unchanged). When an installed app finds a newer version at startup, it shows the changes from
[CHANGELOG.md](CHANGELOG.md) and updates in one click.

How to bump versions, how to write changelog entries, and the required secrets are documented in the "リリースと更新のルール" section of [CLAUDE.md](CLAUDE.md) (Japanese).

## System test

`e2e/system.mjs` operates **every item of the right-click menu, Delete, every option in the right panel, and every part in the palette** in the real UI, for every element (classes, members, relations, notes, participants, messages, fragments) of every sample diagram, and automatically checks each time that:

1. The result is not a syntax error in real PlantUML (the source is not corrupted)
2. No JavaScript error occurs on screen
3. Ctrl+Z restores the original source exactly

Operations that are correct to fail under the PlantUML specification are registered in `EXPECTED_ERRORS` with their reasons.
Native file dialogs, saving, and window-close confirmations are out of scope for automation.

## Layout

```
src/
  App.tsx                 layout, shortcuts, window integration
  store.ts                app state (zustand)
  components/
    TopBar / StatusBar    toolbar, mode switching, zoom
    CodeEditor            CodeMirror 6 (a single instance is kept)
    Preview               SVG display, zoom/pan, hit testing, connection dragging
    DiagramView           direct editing (selection, inline editing, key operations)
    Palette / Inspector   adding elements / editing properties
    StylePanel            appearance adjustments
    Dialogs               new (templates), settings, help
  lib/
    editorBridge.ts       bridge treating CodeMirror as the only document store
    renderService.ts      rendering with debounce and cache
    plantuml/
      blocks / detect     splitting @start–@end blocks, detecting diagram types
      classModel / classEdits        model and edits for class/object diagrams
      sequenceModel / sequenceEdits  model and edits for sequence diagrams
      svgMap              mapping between SVG elements and model/source lines
      style / templates / snippets / language
src-tauri/
  src/plantuml.rs         PlantUML resident process management (-pipe, delimiters, timeouts, Smetana)
  src/lib.rs              Tauri commands (render, file I/O, etc.)
```

### How direct editing works

1. Parse the source line by line into a model (entities, relations, participants, messages)
2. Map the model to PlantUML's SVG using its `data-qualified-name` / `data-entity-1/2(-uid)` / `data-participant-1/2` / `data-source-line` attributes (falling back from name → line number → order of appearance)
3. GUI operations are converted into "replace / insert / delete lines" and applied to CodeMirror as transactions

The source is the single source of truth, so even if you rewrite the code by hand, the GUI always follows.

## License

MIT. The bundled PlantUML is the [MIT build](https://github.com/plantuml/plantuml) (plantuml-mit).
