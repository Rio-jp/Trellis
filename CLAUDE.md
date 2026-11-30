# Trellis — プロジェクトのルール

PlantUML の GUI エディタ（Tauri 2 + React + TypeScript）。概要・構成は [README.md](README.md)。

## 作業の基本

- 変更したらコミット前に次をすべて通す（UI に関わる変更は E2E と総合試験も）
  - `npm run typecheck` / `npm test`
  - `npm run dev` を起動した状態で `npm run test:e2e`、`npm run test:system -- --url http://localhost:1420/`
- `main` に直接コミットしない。作業ブランチ → `main` へマージ（マージ = リリース。下記）
- 図の編集はすべて「ソース行の置換・挿入・削除」（`LineEdit`）として CodeMirror に適用する。ソースが唯一の正
- 図の上のドラッグは pointer イベントで実装する（Tauri + Windows では HTML5 DnD が使えない）

## リリースと更新のルール

### 仕組み

1. `main` に push（マージ）されると [.github/workflows/release.yml](.github/workflows/release.yml) が動く
2. バージョン・CHANGELOG の検査 → テスト → 同梱する Java（jlink、`scripts/build-jre.mjs`）と `THIRD_PARTY_NOTICES.md` を作る → Windows インストーラー（NSIS / MSI）を署名付きでビルド（`src-tauri/tauri.bundle.conf.json` で Java などを同梱）→ ポータブル版 zip（`scripts/portable-zip.mjs`）
3. このリポジトリ **`Rio-jp/Trellis`** の Release `v<バージョン>` に、インストーラー・ポータブル版・`latest.json` を置く
   - 新しいバージョン → 新しい Release を作る
   - 同じバージョン → 既存の Release を上書き（ノート・インストーラー・`latest.json`）
4. インストール済みのアプリは起動 3 秒後に `latest.json` を確認し、**バージョンが新しければ**更新内容を表示して「今すぐ更新して再起動」でワンクリック更新する
   - ポータブル版（exe の隣に `trellis.portable` がある）は自動更新できないので、ダウンロードページを開く。設定などは exe の隣の `data/` に保存する

利用者は Java 不要（同梱の Java を優先し、設定で PC の Java も選べる）。手元の `npm run app:build` は自動更新用の署名をしない動作確認用ビルド（`src-tauri/tauri.local.conf.json`）で、JDK 21 が必要（Java を jlink で作るため）。配布物は CI だけが作る。

このリポジトリは公開（OSS、MIT）。2026-11-30 に公開した。過去の開発履歴をこのリポジトリへ持ち込まない（マージ・cherry-pick しない）。公式サイトは `gh-pages` ブランチで管理する（main にはサイトのファイルを置かない）。

### バージョンを上げるとき

- **利用者に届けたい変更（機能追加・不具合修正・見た目の変更）は、必ずバージョンを上げる。**
  上げないと同じ Release が上書きされるだけで、すでにインストールしている人には更新が通知されない
- ドキュメント・CI・テストだけの変更は上げなくてよい（同じ版の上書きになる）
- 上げ方は必ずスクリプトで（5 ファイルを一度に揃える。手で一部だけ書き換えない）

  ```sh
  node scripts/version.mjs bump 0.2.0   # package.json / package-lock.json / tauri.conf.json / Cargo.toml / Cargo.lock + CHANGELOG.md / CHANGELOG.ja.md に節を追加
  node scripts/version.mjs check        # CI と同じ検査
  ```

- 番号の付け方（x.y.z）
  - z（パッチ）: 不具合修正・小さな改善
  - y（マイナー）: 機能追加
  - x（メジャー）: 保存形式や操作が大きく変わるとき（1.0.0 までは y で扱ってよい）

### 更新内容（CHANGELOG）の書き方

英語の [CHANGELOG.md](CHANGELOG.md)（正）と日本語の [CHANGELOG.ja.md](CHANGELOG.ja.md) の両方に、同じバージョンの `## [x.y.z] - 日付` の節を書く（`check` が両方を検査する）。
**Release ノート**は英語 → 日本語の順、**アプリの「更新のお知らせ」**は利用者の表示言語のほうが出る（`latest.json` には「日本語 → `### English` の行 → 英語」の順で入る。この行は節の中に書かない）。

- 読むのは世界中の利用者。「何ができるようになったか / 何が直ったか」を書く。内部の実装・ファイル名・関数名は書かない
- 見出しは英語版 `### Added` / `### Improved` / `### Fixed`（注意は `### Notes`）、日本語版 `### 追加` / `### 改善` / `### 修正`（注意は `### 注意`）。該当がなければ見出しごと消す
- 1 項目 1 行、`- ` で始める。空の項目 `- ` を残さない（CI が失敗する）
- 同じバージョンのまま追加で直したときは、同じ節に追記する（上書きリリースに反映される）
- アプリ内の表示が対応している書式は `###` 見出し・`- ` 箇条書き・段落・`` `code` ``・`**太字**` だけ

### 秘密情報（GitHub Actions の secrets、このリポジトリに設定）

| 名前 | 中身 |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | 更新ファイルの署名鍵。公開鍵は `tauri.conf.json` の `plugins.updater.pubkey` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 署名鍵のパスワード（鍵に設定している場合のみ） |
| （リリース発行） | 配布先はこのリポジトリ自身なので、ワークフローの `GITHUB_TOKEN`（`contents: write`）で発行する。追加のトークンは不要 |

- secrets は GitHub 側に登録済みなので、開発する PC ごとの設定は不要
- 署名鍵の原本は管理者が手元で保管している。**リポジトリに入れない・表示しない・ログに出さない**
- **署名鍵をなくす／作り直すと、配布済みのアプリは以後の更新を検証できず自動更新できなくなる**（手動で入れ直してもらうしかない）。鍵は安全な場所にバックアップしておく

### 確認方法

- 更新ダイアログの見た目: `npm run dev` で `http://localhost:1420/?update=mock`（偽の 9.9.9 を表示。E2E でも検証している）
- アプリのバージョン確認・手動の更新確認: ヘルプ（?）の「更新を確認」、設定の「今すぐ確認」
- 起動時の確認は設定の「起動時に新しいバージョンを確認する」で止められる。「このバージョンをスキップ」したものは起動時に出ない
- ワークフローは Actions 画面から手動実行（workflow_dispatch）もできる

## PlantUML の注意点（実エンジンで確認済み）

- パッケージ内のクラスより**前**にそのクラスを参照する行（関係・ノート）があると、別の同名クラスが作られる。移動系の編集では参照を宣言より後ろに保つ（`packageEdits.ts`）
- 空のパッケージ・空の box は描画されない
- シーケンス図の box は SVG に属性がなく、参加者より前に `rect` + 太字 `text` が出る（ソース順）。rect は図の高さ全体を覆うので、クリック対象はタイトルだけにしている
- `participant 在庫 as Stock` のように両方引用符なしの `as` は、後ろ（Stock）が ID
- SVG の `data-*` 属性では ASCII 以外の文字が `.` に置き換わる（`sanitizeName`）
