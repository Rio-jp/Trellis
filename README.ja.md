<div align="center">

<img src="src-tauri/icons/128x128@2x.png" alt="Trellis" width="96" height="96">

# Trellis

**PlantUML の図を、クリックとドラッグで組み立てるデスクトップエディタ**

文法を覚えていなくても図が作れて、保存されるのはふつうの PlantUML ソース。

[![Release](https://img.shields.io/github/v/release/Rio-jp/Trellis?label=%E6%9C%80%E6%96%B0%E7%89%88)](https://github.com/Rio-jp/Trellis/releases/latest)
[![CI](https://github.com/Rio-jp/Trellis/actions/workflows/ci.yml/badge.svg)](https://github.com/Rio-jp/Trellis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Platform: Windows](https://img.shields.io/badge/platform-Windows-0078D6.svg)

[公式サイト](https://rio-jp.github.io/Trellis/) ・ [▶ デモ動画](https://rio-jp.github.io/Trellis/video/demo-ja.mp4) ・ [ダウンロード](https://github.com/Rio-jp/Trellis/releases/latest) ・ [更新履歴](CHANGELOG.ja.md) ・ [English](README.md)

<img src="docs/images/ja/direct-edit.png" alt="クラス図を直接編集しているところ。中央の図でクラスを選ぶと、右のパネルで名前・種類・色・メンバーを編集できる" width="900">

</div>

> **Trellis（トレリス）** — つる植物を支える格子棚。図の構造を組み立てて支えるイメージ。

## Trellis でできること

PlantUML はテキストで図を書ける便利なツールですが、文法を覚えるまでが大変です。
Trellis では、図そのものをクリック・ドラッグして編集すると、その操作がそのまま PlantUML ソースの書き換えになります。

- **図の上で直接編集** — クラス図・オブジェクト図・シーケンス図・配置図（システム構成図・ソフトウェア構成図）は、要素の追加、名前の変更、関係を引く、並べ替えまでマウスでできます
- **ソースが唯一の正** — GUI の操作はすべてソースの編集として記録されます。手でコードを書き換えても GUI がすぐ追従し、Undo/Redo も共通です
- **保存されるのはふつうの `.puml`** — 既存のリポジトリ、ドキュメント、CI にそのまま入れられます。独自形式に閉じ込めません
- **ほかに何も入れなくていい** — PlantUML 本体（MIT 版）と Java を同梱。完全オフラインで動き、小さな図なら 10 ms 前後で再描画します
- **日本語・英語の画面** — OS の言語に合わせて表示し、設定で切り替えられます

## スクリーンショット

### 直接編集：右クリックでその場で操作

要素ごとに「属性を追加」「ノートを付ける」「ここから関係を引く」「色」などをその場で実行できます。

<img src="docs/images/ja/context-menu.png" alt="クラスを右クリックしたメニュー。名前の変更、属性・操作の追加、ノート、関係、パッケージで囲む、背景色、削除が並ぶ" width="900">

### シーケンス図：メッセージもグループもマウスで

ツールを選んで参加者の間をドラッグするとメッセージを追加できます。参加者やメッセージはドラッグで並べ替えられ、ループや条件分岐（複合フラグメント）もワンクリックで囲めます。

<img src="docs/images/ja/sequence-edit.png" alt="シーケンス図の直接編集。左に参加者・メッセージ・複合フラグメントのパレット、右に選択中のメッセージのプロパティ" width="900">

### 分割表示：コードと図を並べて

左でコードを書くと右の図がすぐ更新されます。図をクリックすると該当行へジャンプします。

<img src="docs/images/ja/split-view.png" alt="左に PlantUML のコード、右に描画されたシーケンス図を並べた分割表示" width="900">

<table>
<tr>
<td width="50%"><img src="docs/images/ja/new-diagram.png" alt="新しい図のダイアログ。カテゴリ別のサンプル一覧と、選んだサンプルの実際の図のプレビュー"></td>
<td width="50%"><img src="docs/images/ja/style-panel.png" alt="スタイルパネル。テーマ、レイアウト方向、線の形、手書き風、色、フォントなどを GUI で設定できる"></td>
</tr>
<tr>
<td><b>30 種類以上のサンプル</b><br>選ぶとその場で実際の図をプレビュー。ひな形から始められます</td>
<td><b>見た目も GUI で調整</b><br>テーマ、レイアウト方向、線の形、手書き風、色、フォント（<code>skinparam</code> として書き込み）</td>
</tr>
</table>

### PlantUML のすべての図に対応

ユースケース、アクティビティ、状態、コンポーネント、配置、タイミング、ER、マインドマップ、WBS、ガント、JSON/YAML、Salt、nwdiag なども表示・編集できます。直接編集に対応していない図でも、図の中の文字をクリックすると対応するソース行を編集できます。

<img src="docs/images/ja/activity-preview.png" alt="スイムレーンつきのアクティビティ図をプレビュー表示したところ" width="900">

## インストール

[最新の Release](https://github.com/Rio-jp/Trellis/releases/latest) からダウンロードしてください（Windows 10 / 11、64 ビット）。

| ファイル | こんなときに |
| --- | --- |
| `Trellis_x.y.z_x64-setup.exe` | **おすすめ。** インストールして使います。起動時に新しいバージョンを確認し、ワンクリックで更新できます |
| `Trellis_x.y.z_x64_en-US.msi` | MSI でソフトを配布・管理している場合 |
| `Trellis_x.y.z_x64-portable.zip` | インストールできない・したくない場合。展開して `Trellis.exe` を実行します。設定は隣の `data` フォルダに保存されるので USB メモリでも使えます。新しい版が出たらお知らせしますが、自動では更新しません |

- **Java のインストールは不要です**（同梱しています）。設定でほかの Java を選ぶこともできます
- Graphviz は任意です（入っていれば自動で使います）
- 図は PlantUML のサンドボックスで描画するので、受け取った `.puml` から `!include` で手元のファイルを読んだり外部と通信したりはできません

> 現在は Windows 版のみを配布しています。

## 主な機能

<details>
<summary><b>4 つの編集モード</b>（<code>Ctrl+1</code>〜<code>Ctrl+4</code>）</summary>

- **プレビュー**：図だけを大きく表示
- **分割**：左にコード、右にプレビュー。図をクリックすると該当行へジャンプ
- **コード**：補完・スニペット挿入つきのエディタ
- **直接編集**：プレビューを見ながらクリック・ドラッグで編集

</details>

<details>
<summary><b>直接編集</b>（クラス図・オブジェクト図・シーケンス図・配置図）</summary>

- 要素の追加・名前変更（ダブルクリック／F2）・削除（Delete）
- 関係・メッセージはツールを選んで要素間をドラッグ
- クラス図：クラスにカーソルを合わせると枠に接続点が出て、別のクラスへドラッグすると関係を追加。関係の両端の ● を別のクラスへドラッグすると付け替え
- シーケンス図のグループ（box）：参加者を「新しいグループで囲む」、参加者をグループへドラッグして出し入れ、タイトルをダブルクリックで名前変更
- パッケージ：選択したクラスを「新しいパッケージで囲む」、クラスをドラッグして出し入れ、種類（フォルダ・フレーム・ノードなど）や色の変更。Delete は枠だけを外し、中のクラスは残す
- インスペクタで種類・ステレオタイプ・色・メンバー・多重度・矢印などを編集
- ノートも図の上で：選択中の要素にワンクリックで付け、ダブルクリックで複数行編集（Shift+Enter で改行）

</details>

<details>
<summary><b>draw.io のような操作</b></summary>

- クリックで選択、**Ctrl+クリック**で複数選択、空白をドラッグで**範囲選択**、Ctrl+A ですべて選択
- 複数選択して色・ステレオタイプをまとめて変更、まとめて削除
- **ドラッグ&ドロップで並べ替え**：シーケンス図の参加者（左右）・メッセージ（上下）、クラスのメンバー（上下／別のクラスへ移動）

</details>

<details>
<summary><b>タブ・ファイル</b></summary>

- 複数ファイルをタブで編集（VS Code 風）。タブごとに Undo 履歴を保持
- ドラッグで並べ替え、中クリック／Ctrl+W で閉じる、Ctrl+Tab で切替
- 前回開いていたファイルを復元

</details>

<details>
<summary><b>描画速度</b></summary>

PlantUML 1.2025.10 / Java 11 / Windows 11 での実測値です。

| 測定項目 | 時間 |
| --- | --- |
| 初回（JVM 起動込み。アプリ起動時に裏でウォームアップ） | 約 450〜550 ms |
| 小さめのクラス図・シーケンス図（ウォーム時の中央値） | 約 6〜13 ms |
| 60 クラス・79 関係のクラス図 | 約 80 ms |
| 12 参加者・150 メッセージのシーケンス図 | 約 16 ms |

速さのための工夫:

- PlantUML を `-pipe` モードで常駐させ、JVM の起動コストは最初の 1 回だけにする
- JIT を C1 のみにする（`-XX:TieredStopAtLevel=1`）。この用途では C2 ありより約 4 割速いことを確認
- アプリ起動直後に代表的な図で JIT をウォームアップしておく
- 「描画中なら最新の 1 件だけ予約する」方式にして、待ち時間なしでも描画要求が溜まらないようにする
- 同じソースの描画結果はキャッシュする（Undo/Redo やページ切替は即時）
- 構文エラーのときは直前の正常な図を表示し続けて、画面のちらつきを防ぐ
- 既定のレイアウトエンジンは内蔵 Smetana（Graphviz は描画のたびに外部プロセスを起動するため遅い）

</details>

## 開発

| 用途 | 必要なもの |
| --- | --- |
| 開発 | Node.js 20+, Rust (stable), JDK 21（開発中の描画と、同梱する Java を `jlink` で作るため）, Tauri 2 の前提ツール（Windows は WebView2 / MSVC） |
| 任意 | Graphviz（入っていれば自動で使用） |

```sh
npm install
npm run app:dev     # PlantUML jar を取得（SHA-256 検証）して tauri dev を起動
npm run dev         # ブラウザだけで UI を開発（開発サーバーが同梱 jar で描画）
npm test            # パーサ・編集操作・SVG 対応付けのユニットテスト
npm run typecheck
npm run test:e2e    # Edge を自動操作する E2E テスト（npm run dev 起動中に実行）
npm run test:system -- --url http://localhost:1420/   # 総合試験（下記）
cd src-tauri && cargo test   # Rust 側（描画プロセス管理）のテスト
npm run app:build   # 動作確認用のインストーラーを手元で作る（Java を jlink で同梱。署名鍵は不要）
```

- `scripts/fetch-plantuml.mjs` が `src-tauri/resources/plantuml.jar` を取得し、公式リリースの SHA-256 と照合します（jar はリポジトリに含めません）
- スクリーンショット（`node e2e/screenshots.mjs`）とサイトのデモ動画（`node e2e/demo-video.mjs`、ffmpeg が必要）は、`npm run dev` を起動した状態で英語・日本語の両方を撮り直せます
- 配布用のインストーラーとポータブル版は `main` へのマージで GitHub Actions が署名付きで作り、[Releases](https://github.com/Rio-jp/Trellis/releases) に置きます。バージョンの上げ方と更新履歴の書き方は [CONTRIBUTING.md](CONTRIBUTING.md) を見てください

<details>
<summary><b>総合試験</b></summary>

`e2e/system.mjs` は、全サンプル図の全要素（クラス・メンバー・関係・ノート・参加者・メッセージ・フラグメント）に対して
**右クリックメニューの全項目・Delete・右パネルの全選択肢・パレットの全部品**を実際の UI で操作し、毎回次を自動確認します。

1. 実際の PlantUML で構文エラーにならない（ソースを壊していない）
2. 画面で JavaScript エラーが起きていない
3. Ctrl+Z で元のソースに完全に戻る

PlantUML の仕様上エラーになるのが正しい操作は、理由付きで `EXPECTED_ERRORS` に登録しています。
ネイティブのファイルダイアログ・保存・ウィンドウを閉じる確認などは自動化の対象外です。

</details>

<details>
<summary><b>構成と、直接編集の仕組み</b></summary>

```
src/
  App.tsx                 レイアウト・ショートカット・ウィンドウ連携
  store.ts                アプリ状態 (zustand)
  components/
    TopBar / StatusBar    ツールバー・モード切替・ズーム
    CodeEditor            CodeMirror 6（常に 1 インスタンスを保持）
    Preview               SVG 表示・ズーム/パン・ヒット判定・接続ドラッグ
    DiagramView           直接編集（選択・インライン編集・キー操作）
    Palette / Inspector   要素の追加 / プロパティ編集
    StylePanel            見た目の調整
    Dialogs               新規（テンプレート）・設定・ヘルプ
  lib/
    editorBridge.ts       CodeMirror を唯一の文書ストアとして扱うブリッジ
    renderService.ts      デバウンス・キャッシュ付き描画
    plantuml/
      blocks / detect     @start〜@end の分割、図の種類の判定
      classModel / classEdits        クラス図・オブジェクト図のモデルと編集
      sequenceModel / sequenceEdits  シーケンス図のモデルと編集
      svgMap              SVG 要素 ↔ モデル／ソース行の対応付け
      style / templates / snippets / language
src-tauri/
  src/plantuml.rs         PlantUML 常駐プロセス管理（-pipe, 区切り文字, タイムアウト, Smetana）
  src/lib.rs              Tauri コマンド（render, ファイル入出力など）
```

1. ソースを行単位で解析してモデル（エンティティ・関係・参加者・メッセージ）を作る
2. PlantUML の SVG が持つ `data-qualified-name` / `data-entity-1/2(-uid)` / `data-participant-1/2` / `data-source-line` 属性でモデルと対応付ける（名前 → 行番号 → 出現順の順にフォールバック）
3. GUI 操作は「行の置換・挿入・削除」に変換して CodeMirror にトランザクションとして適用する

ソースが唯一の正なので、コードを手で書き換えても GUI 側は常に追従します。

</details>

## 貢献

不具合の報告、機能の提案、プルリクエストを歓迎します。作業の流れと実装の約束は [CONTRIBUTING.md](CONTRIBUTING.md) にまとめています。

## ライセンス

[MIT](LICENSE)。同梱する PlantUML は [MIT 版ビルド](https://github.com/plantuml/plantuml)（plantuml-mit）、同梱する Java は OpenJDK（GPLv2 + Classpath Exception）です。詳しくは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を見てください。
