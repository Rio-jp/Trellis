# Trellis — website (gh-pages)

This branch holds the static website of [Trellis](https://github.com/Rio-jp/Trellis), published at <https://rio-jp.github.io/Trellis/>.

The site is bilingual. English is at the root, Japanese under `ja/`; every page links to its counterpart (language switch in the header and `hreflang` tags).

| English | Japanese | |
| --- | --- | --- |
| `index.html` | `ja/index.html` | top page (download links are resolved from the latest GitHub release) |
| `privacy.html` | `ja/privacy.html` | privacy policy |
| `terms.html` | `ja/terms.html` | terms of use |

- `images/en/`, `images/ja/` — screenshots of the English and Japanese UI with the same file names (`direct-edit`, `context-menu`, `sequence-edit`, `split-view`, `new-diagram`, `style-panel`, `activity-preview`). They are generated in the main branch with `node e2e/screenshots.mjs` and copied here. English pages use `images/en/`, Japanese pages `images/ja/`.
- CSS and JS are inline in each page. When you change the layout or copy, change both languages.
- The English top page sends first-time visitors with a Japanese browser to `ja/`. Once a visitor picks a language with the switch, the choice is kept in `localStorage` (`trellis-lang`) and no redirect happens. Japanese pages never redirect.

Source code, issues, and releases live on the [`main` branch](https://github.com/Rio-jp/Trellis).
