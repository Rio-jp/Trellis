**English** | [日本語](CONTRIBUTING.ja.md)

# Contributing to Trellis

Thanks for your interest! Bug reports, feature ideas, and pull requests are all welcome — in English or Japanese.
For an overview of the app and the development setup, see the "Development" section of the [README](README.md#development).

## Workflow

1. Open an issue to discuss larger changes first, or just create a branch (never commit to `main` directly — it is protected)
2. Before opening a pull request, make sure all of these pass:
   - `npm run typecheck`
   - `npm test`
   - For UI changes, with `npm run dev` running: `npm run test:e2e` and `npm run test:system -- --url http://localhost:1420/`
3. Open the pull request against `main`. CI ("Typecheck, tests and build") must be green

Merging into `main` is a release: GitHub Actions builds signed Windows installers and publishes them to [Releases](https://github.com/Rio-jp/Trellis/releases).

## Implementation rules

- **The source is the single source of truth.** Every diagram edit is applied to CodeMirror as "replace / insert / delete source lines" (`LineEdit`). Do not keep diagram state only on the GUI side
- Implement dragging on the diagram with pointer events (HTML5 drag & drop does not work in Tauri on Windows)
- Verify PlantUML behavior with the real engine instead of guessing. Known pitfalls:
  - If a line referencing a class (relation, note) appears **before** that class is declared inside a package, PlantUML creates a second class with the same name. Edits that move things must keep references after declarations
  - Empty packages and empty boxes are not rendered
  - Sequence diagram boxes have no attributes in the SVG: a `rect` and a bold `text` appear before the participants (in source order). The rect covers the whole diagram height, so only the title is clickable
  - In `participant 在庫 as Stock` (both unquoted), the part after `as` (Stock) is the ID
  - Non-ASCII characters in the SVG's `data-*` attributes are replaced with `.`

## Versions and the changelog

- **Any change users should receive (features, fixes, visual changes) must bump the version.** Otherwise the same release is just overwritten and installed apps are not notified
- Changes to docs, CI, or tests only do not need a bump
- Always bump with the script (it updates five files at once):

  ```sh
  node scripts/version.mjs bump 0.3.0   # package.json, package-lock.json, tauri.conf.json, Cargo.toml, Cargo.lock + sections in CHANGELOG.md and CHANGELOG.ja.md
  node scripts/version.mjs check        # the same check CI runs
  ```

- Numbering (x.y.z): z = fixes and small improvements, y = new features, x = big changes to the file format or operation (until 1.0.0, y is fine)
- Write the `## [x.y.z] - date` section in both [CHANGELOG.md](CHANGELOG.md) (English) and [CHANGELOG.ja.md](CHANGELOG.ja.md) (Japanese; ask in the pull request if you need help translating). They are shown as the release notes and, in the user's language, in the app's "update available" dialog. Write for users: what they can now do or what was fixed — no internal names. Use the headings `### Added` / `### Improved` / `### Fixed` (`### Notes` if needed) in English and `### 追加` / `### 改善` / `### 修正` (`### 注意`) in Japanese, one `- ` item per line, and never leave an empty `- `. The dialog supports only `###` headings, `- ` bullets, paragraphs, `` `code` `` and `**bold**`

## Secrets

Never commit signing keys or other credentials. The secrets needed for releases are stored in the repository settings on GitHub; contributors do not need them (`npm run app:build` builds an unsigned installer for local testing).
