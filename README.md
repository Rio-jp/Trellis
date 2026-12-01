<div align="center">

<img src="src-tauri/icons/128x128@2x.png" alt="Trellis" width="96" height="96">

# Trellis

**A desktop editor for building PlantUML diagrams with clicks and drags**

No need to memorize the syntax — and what you save is plain PlantUML source.

[![Release](https://img.shields.io/github/v/release/Rio-jp/Trellis)](https://github.com/Rio-jp/Trellis/releases/latest)
[![CI](https://github.com/Rio-jp/Trellis/actions/workflows/ci.yml/badge.svg)](https://github.com/Rio-jp/Trellis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Platform: Windows](https://img.shields.io/badge/platform-Windows-0078D6.svg)

[Website](https://rio-jp.github.io/Trellis/) · [▶ Demo video](https://rio-jp.github.io/Trellis/video/demo-en.mp4) · [Download](https://github.com/Rio-jp/Trellis/releases/latest) · [Changelog](CHANGELOG.md) · [日本語](README.ja.md)

<img src="docs/images/en/direct-edit.png" alt="Editing a class diagram directly. Selecting a class in the diagram shows its name, kind, color and members in the panel on the right" width="900">
<img src="docs/images/demo.gif" alt="Trellis demo: editing a diagram with clicks and drags" width="900">

</div>

> **Trellis** — a lattice frame that supports climbing plants. It holds up the structure of your diagrams as you build them.

## Why Trellis?

PlantUML lets you write diagrams as text, but learning the syntax takes time.
In Trellis you click and drag on the diagram itself, and every operation becomes an edit to the PlantUML source.

- **Edit on the diagram** — in class, object, sequence, and deployment (system / software configuration) diagrams you can add elements, rename them, draw relations, and reorder things with the mouse
- **The source is the single source of truth** — every GUI operation is recorded as a source edit. Hand-edit the code and the GUI follows instantly; Undo/Redo is shared across all modes
- **Saves plain `.puml` files** — drop them into existing repositories, docs, and CI. No proprietary format
- **Nothing else to install** — PlantUML (MIT build) and a Java runtime are bundled. Works fully offline; small diagrams re-render in about 10 ms
- **English and Japanese UI** — follows your OS language and can be switched in the settings

## Screenshots

### Direct editing: act in place from the right-click menu

Each element has actions such as "Add attribute", "Attach note", "Draw a relation from here", and "Color".

<img src="docs/images/en/context-menu.png" alt="Right-click menu on a class: rename, add attribute/operation, note, relation, surround with package, background color, delete" width="900">

### Sequence diagrams: messages and groups with the mouse

Pick a tool and drag between participants to add a message. Participants and messages can be reordered by dragging, and loops or alternatives (combined fragments) wrap a message in one click.

<img src="docs/images/en/sequence-edit.png" alt="Direct editing of a sequence diagram: palette of participants, messages and fragments on the left, properties of the selected message on the right" width="900">

### Split view: code and diagram side by side

Type on the left and the diagram on the right updates immediately. Click the diagram to jump to the corresponding line.

<img src="docs/images/en/split-view.png" alt="Split view with PlantUML code on the left and the rendered sequence diagram on the right" width="900">

<table>
<tr>
<td width="50%"><img src="docs/images/en/new-diagram.png" alt="New diagram dialog: samples by category with a live preview of the selected one"></td>
<td width="50%"><img src="docs/images/en/style-panel.png" alt="Style panel: theme, layout direction, line style, hand-drawn look, colors and fonts"></td>
</tr>
<tr>
<td><b>30+ samples</b><br>Picking one previews the real diagram on the spot. Start from a template</td>
<td><b>Adjust the look in the GUI</b><br>Theme, layout direction, line style, hand-drawn look, colors, fonts (written as <code>skinparam</code>)</td>
</tr>
</table>

### Every PlantUML diagram type

Use case, activity, state, component, deployment, timing, ER, mind map, WBS, Gantt, JSON/YAML, Salt, nwdiag, and more can be displayed and edited. For diagram types without direct editing, clicking any text in the diagram jumps to the corresponding source line.

<img src="docs/images/en/activity-preview.png" alt="An activity diagram with swimlanes in preview mode" width="900">

## Install

Download from the [latest release](https://github.com/Rio-jp/Trellis/releases/latest) (Windows 10 / 11, 64-bit):

| File | Use it when |
| --- | --- |
| `Trellis_x.y.z_x64-setup.exe` | **Recommended.** Installs Trellis and keeps it up to date: it checks for a new version at startup and updates in one click |
| `Trellis_x.y.z_x64_en-US.msi` | You deploy software with MSI packages |
| `Trellis_x.y.z_x64-portable.zip` | You can't or don't want to install. Unzip and run `Trellis.exe`; settings stay in the `data` folder next to it (works from a USB stick). It tells you when a new version is out but doesn't update itself |

- **No Java installation needed** — a Java runtime is bundled. You can still choose another Java in the settings
- Graphviz is optional (used automatically if installed)
- Diagrams are rendered in PlantUML's sandbox mode, so a `.puml` file you receive cannot read your local files or reach the network through `!include`

> Only Windows builds are distributed at the moment.

## Features

<details>
<summary><b>Four editing modes</b> (<code>Ctrl+1</code> to <code>Ctrl+4</code>)</summary>

- **Preview**: shows just the diagram, large
- **Split**: code on the left, preview on the right. Clicking the diagram jumps to the corresponding line
- **Code**: an editor with completion and snippet insertion
- **Direct edit**: edit by clicking and dragging while looking at the preview

</details>

<details>
<summary><b>Direct editing</b> (class, object, sequence, and deployment diagrams)</summary>

- Add elements, rename them (double-click / F2), delete them (Delete)
- Relations and messages: pick a tool, then drag between elements
- Class diagrams: hover a class to reveal connection points on its border; drag to another class to add a relation. Drag the ● handles at either end of a relation to reattach it
- Sequence diagram groups (boxes): "Surround participants with a new group", drag participants in and out, double-click a title to rename
- Packages: "Surround selected classes with a new package", drag classes in and out, change the kind (folder, frame, node, …) and color. Delete removes only the frame and keeps the classes inside
- Edit kind, stereotype, color, members, multiplicity, arrows, and more in the inspector
- Notes on the diagram too: attach one to the selected element in one click, double-click for multi-line editing (Shift+Enter for a new line)

</details>

<details>
<summary><b>draw.io-like operation</b></summary>

- Click to select, **Ctrl+click** for multiple selection, drag on empty space for **rubber-band selection**, Ctrl+A to select all
- Change color/stereotype for multiple elements at once, or delete them together
- **Drag & drop to reorder**: sequence participants (left/right) and messages (up/down), class members (up/down, or move to another class)

</details>

<details>
<summary><b>Tabs and files</b></summary>

- Multiple files in tabs (VS Code style), with per-tab undo history
- Drag to reorder, middle-click / Ctrl+W to close, Ctrl+Tab to switch
- Previously open files are restored

</details>

<details>
<summary><b>Rendering speed</b></summary>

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
- "If a render is in progress, queue only the latest one" keeps render requests from piling up with no added latency
- Render results for identical source are cached (Undo/Redo and page switches are instant)
- On a syntax error, the last good diagram stays on screen to prevent flicker
- The default layout engine is the built-in Smetana (Graphviz starts an external process per render, which is slower)

</details>

## Development

| Purpose | What you need |
| --- | --- |
| Development | Node.js 20+, Rust (stable), JDK 21 (renders diagrams in development and builds the bundled runtime with `jlink`), the Tauri 2 prerequisites (WebView2 / MSVC on Windows) |
| Optional | Graphviz (used automatically if installed) |

```sh
npm install
npm run app:dev     # fetches the PlantUML jar (SHA-256 verified) and starts tauri dev
npm run dev         # develop the UI in a browser only (the dev server renders with the bundled jar)
npm test            # unit tests for the parser, edit operations, and SVG mapping
npm run typecheck
npm run test:e2e    # E2E tests driving Edge (run while npm run dev is up)
npm run test:system -- --url http://localhost:1420/   # system test (see below)
cd src-tauri && cargo test   # Rust-side tests (render process management)
npm run app:build   # build an installer locally for checking behavior (bundles Java via jlink; no signing key needed)
```

- `scripts/fetch-plantuml.mjs` fetches `src-tauri/resources/plantuml.jar` and verifies it against the official release SHA-256 (the jar is not in the repository)
- The screenshots (`node e2e/screenshots.mjs`) and the demo video on the website (`node e2e/demo-video.mjs`, needs ffmpeg) are regenerated in English and Japanese while `npm run dev` is running
- Signed release installers and the portable zip are built by GitHub Actions when merging to `main` and published to [Releases](https://github.com/Rio-jp/Trellis/releases). See [CONTRIBUTING.md](CONTRIBUTING.md) for how to bump versions and write changelog entries

<details>
<summary><b>System test</b></summary>

`e2e/system.mjs` operates **every item of the right-click menu, Delete, every option in the right panel, and every part in the palette** in the real UI, for every element (classes, members, relations, notes, participants, messages, fragments) of every sample diagram, and automatically checks each time that:

1. The result is not a syntax error in real PlantUML (the source is not corrupted)
2. No JavaScript error occurs on screen
3. Ctrl+Z restores the original source exactly

Operations that are correct to fail under the PlantUML specification are registered in `EXPECTED_ERRORS` with their reasons.
Native file dialogs, saving, and window-close confirmations are out of scope for automation.

</details>

<details>
<summary><b>Layout and how direct editing works</b></summary>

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

1. Parse the source line by line into a model (entities, relations, participants, messages)
2. Map the model to PlantUML's SVG using its `data-qualified-name` / `data-entity-1/2(-uid)` / `data-participant-1/2` / `data-source-line` attributes (falling back from name → line number → order of appearance)
3. GUI operations are converted into "replace / insert / delete lines" and applied to CodeMirror as transactions

The source is the single source of truth, so even if you rewrite the code by hand, the GUI always follows.

</details>

## Contributing

Bug reports, feature ideas, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and implementation rules.

## License

[MIT](LICENSE). The bundled PlantUML is the [MIT build](https://github.com/plantuml/plantuml) (plantuml-mit), and the bundled Java runtime is OpenJDK (GPLv2 with the Classpath Exception). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
