**English** | [日本語](CHANGELOG.ja.md)

# Changelog

Each version's section is shown as-is in the GitHub release notes and in the app's "update available" dialog (when the app is in English).
Always write the same version in both this file and [CHANGELOG.ja.md](CHANGELOG.ja.md). See [CONTRIBUTING.md](CONTRIBUTING.md#versions-and-the-changelog) for the rules.

## [0.4.3] - 2026-12-09

### Fixed

- Editing the text of a note written without a target (such as `note bottom : …`) no longer adds `of` and breaks the diagram
- Parts added from the palette or the Insert menu in use case, component, state, activity and other diagrams no longer insert empty lines that fail to render (they now come with placeholder text)
- The Note item is only offered in diagrams that support it, and activity diagrams get a floating note

## [0.4.2] - 2026-12-04

### Improved

- Sequence diagrams: drag the grips at the top and bottom of an activation bar to change where it starts and ends (it snaps to a message)
- Right-click a lifeline to start an activation bar there, and right-click a bar to end it at that height or remove it
- Selecting or hovering a participant shows the grips on its bars

## [0.4.1] - 2026-12-02

### Improved

- Trellis now opens in the editing mode you used last time
- Place parts by dragging them from the palette onto the diagram, or double-click an empty spot to add one there
- A tool from the palette is used once with a click; double-click it to keep drawing until you press Esc
- Type a label right after drawing a line, and set where the target goes by the direction you draw it in
- Copy, cut, paste, and duplicate (Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+D)
- Arrow keys reorder the selected participant, message, or member, and set the direction of a selected line. The properties panel shows the keys
- Sequence diagrams: hover a lifeline to draw a message from that height, and drag the top or bottom box of a participant to reorder it
- Drag several selected items together; the preview shows all of them moving
- Properties show line styles, arrows, shapes, and border styles as pictures instead of drop-downs, grouped into Basics, Line, Look, and Layout
- Sequence diagrams: show or hide the participants at the bottom from the properties panel
- Step-by-step tutorials for each diagram type (Help → Tutorials), which you can run again at any time
- Updated an internal component to a version with a security fix

## [0.4.0] - 2026-12-01

### Added

- Direct editing for deployment diagrams, such as system and software configuration diagrams: add boxes, nodes, components, databases and files from the palette, draw arrows (one-way, two-way, dotted) by dragging, and drag elements in and out of frames
- New samples: "System configuration" and "Software configuration"
- Border color and border style (solid, dashed, dotted, bold) for each element and frame, in class diagrams too, without changing the background
- Style panel: "Package shape" (for example, plain rectangles around packages) and "Class border color"

### Fixed

- Arrows that have both a direction and a color (such as `-right[#green]->`) can now be selected and edited
- Text inside a positioned legend (`legend right`) is no longer treated as diagram elements

## [0.3.1] - 2026-11-30

### Improved

- Redesigned Settings: sections in a sidebar, a short explanation for every option, and one-click choices for language, theme, and redraw timing. You can now pick a custom `java.exe` with a Browse button
- Redesigned Help: Basics and Shortcuts tabs, with shortcuts grouped by File, Edit, and View

### Fixed

- When you added a class from the palette while another element was selected, the default name was not selected, so typing appended to it (for example "ClassLoan")

## [0.3.0] - 2026-11-30

### Added

- English user interface. Trellis follows your OS language, and you can switch between English and Japanese in Settings
- English versions of all samples. New elements, notes, and messages get English default names when the UI is in English
- Portable edition (zip): no installation needed, and settings are kept in the `data` folder next to `Trellis.exe`. It tells you when a new version is out and opens the download page

### Improved

- Java no longer needs to be installed: a Java runtime is bundled with Trellis
- Safer handling of diagrams from other people: files cannot read your local files or reach the network through `!include` or similar features, and links in diagrams no longer navigate inside the app
- Update notes are shown in your language
- The licenses of bundled software are included with the app

## [0.2.0] - 2026-11-30

### Added

- Group sequence diagram participants into boxes to show which package or layer they belong to (create, rename and recolor, drag participants in and out, remove the frame)

### Fixed

- A participant declared like `participant 在庫 as Stock` was created twice when used in a message
- A hand-written `box` made `end box` be mistaken for the end of a loop and similar blocks, which shifted how the diagram was interpreted

## [0.1.0] - 2026-11-30

### Added

- The first release of a desktop editor for building PlantUML diagrams in a GUI
- Four editing modes (Preview, Split, Code, Direct edit)
- Direct editing of class, object, and sequence diagrams on the diagram (add, rename, delete, drag to reorder)
- Add and reattach class diagram relations by dragging (connection points on classes, ● handles at relation ends)
- Create, rename, and drag classes in and out of packages on the diagram
- Insert sequence diagram messages where you draw them, and wrap them in loop / alt and similar fragments or remove the frame
- Tabs for multiple files, 30+ samples, and GUI adjustment of the look (theme, colors, hand-drawn style, and more)
- Checks for a new version at startup and updates in one click
