/**
 * Hands-on tutorials (VS Code walkthrough style): one per diagram type. "Try it"
 * opens a sample diagram; while the user works on it, each step checks the
 * diagram (and the app state) and ticks itself off when the step was done.
 */
import { getLang } from "./i18n";
import { entityPackage } from "./plantuml/packageEdits";
import type { DiagramInfo } from "./useDiagram";
import { useApp } from "../store";

type Text = { ja: string; en: string };
const L = (ja: string, en: string): Text => ({ ja, en });
export const tr = (x: Text | string) => (typeof x === "string" ? x : getLang() === "en" ? x.en : x.ja);

/** What the steps look at: counts and signatures of the active diagram. */
export interface Snapshot {
  mode: string;
  menuOpen: boolean;
  source: string;
  entities: string[];
  relations: string[];
  packages: number;
  /** Elements declared inside a package / frame, as `id>package`. */
  placement: string[];
  colors: string;
  notes: number;
  participants: string[];
  messages: string[];
  fragments: number;
}

export function snapshot(info: DiagramInfo): Snapshot {
  const app = useApp.getState();
  const m = info.model;
  const base: Snapshot = {
    mode: app.mode,
    menuOpen: !!document.querySelector(".context-menu"),
    source: app.source,
    entities: [],
    relations: [],
    packages: 0,
    placement: [],
    colors: "",
    notes: m?.notes.length ?? 0,
    participants: [],
    messages: [],
    fragments: 0,
  };
  if (!m) return base;
  if (m.type === "sequence") {
    return {
      ...base,
      participants: m.participants.map((p) => p.id),
      messages: m.messages.map((x) => `${x.from}${x.arrow}${x.to}:${x.label}`),
      fragments: m.fragments.length,
      colors: m.participants.map((p) => p.decl.color).join("|"),
    };
  }
  return {
    ...base,
    entities: m.entities.map((e) => e.id),
    relations: m.relations.map((r) => `${r.from} ${r.arrow} ${r.to}`),
    packages: m.packages.length,
    placement: m.entities.map((e) => `${e.id}>${entityPackage(m, e)?.id ?? ""}`).filter((x) => !x.endsWith(">")),
    colors: [...m.entities.map((e) => e.decl.color), ...m.packages.map((p) => p.decl.color)].join("|"),
  };
}

type Check = (now: Snapshot, start: Snapshot) => boolean;
const more = (k: "entities" | "relations" | "participants" | "messages"): Check => (n, s) => n[k].length > s[k].length;
const sameCountChanged = (k: "entities" | "relations" | "messages"): Check => (n, s) => n[k].length === s[k].length && n[k].join("\n") !== s[k].join("\n");

export interface TutorialStep {
  id: string;
  title: Text;
  body: Text;
  /** Keys / gestures shown as chips. */
  keys?: Array<string | Text>;
  /** A small PlantUML diagram shown next to the step. */
  media: Text;
  /** Ticks the step off automatically (otherwise "Next" marks it done). */
  done?: Check;
}

export interface Tutorial {
  id: string;
  /** Glyph kind shown in the list (see ShapeGlyph). */
  icon: string;
  title: Text;
  description: Text;
  /** Template opened by "Try it". */
  sample: string;
  steps: TutorialStep[];
}

export const TUTORIALS: Tutorial[] = [
  {
    id: "basics",
    icon: "rectangle",
    title: L("Trellis の基本操作", "Trellis basics"),
    description: L("モードの切り替え、選択と名前の変更、右クリックメニュー、元に戻す", "Switch modes, select and rename, use the context menu, undo"),
    sample: "class",
    steps: [
      {
        id: "modes",
        title: L("モードを切り替える", "Switch modes"),
        body: L(
          "上のボタンか Ctrl+1〜4 で、プレビュー・分割・コード・直接編集を切り替えます。Ctrl+2 で分割表示にして、コードと図が連動するのを見てみましょう。",
          "Use the buttons at the top or Ctrl+1–4 for Preview, Split, Code and Direct editing. Press Ctrl+2 for the split view and see the code and the diagram follow each other.",
        ),
        keys: ["Ctrl+2"],
        media: L("@startuml\nrectangle \"コード\" as C\nrectangle \"図\" as D\nC <-right-> D : 連動\n@enduml", "@startuml\nrectangle \"Code\" as C\nrectangle \"Diagram\" as D\nC <-right-> D : in sync\n@enduml"),
        done: (n) => n.mode === "split",
      },
      {
        id: "visual",
        title: L("直接編集に戻る", "Back to direct editing"),
        body: L("Ctrl+4 で直接編集に戻ります。次に起動したときも、最後に使ったモードで開きます。", "Press Ctrl+4 to return to direct editing. Trellis starts in the mode you used last."),
        keys: ["Ctrl+4"],
        media: L("@startuml\nclass 書籍\nclass 会員\n会員 --> 書籍 : 借りる\n@enduml", "@startuml\nclass Book\nclass Member\nMember --> Book : borrows\n@enduml"),
        done: (n) => n.mode === "visual",
      },
      {
        id: "rename",
        title: L("ダブルクリックで名前を変える", "Double-click to rename"),
        body: L("図の要素をクリックすると選択、ダブルクリックするとその場で名前を変えられます。Enter で確定します。", "Click an element to select it; double-click to rename it in place. Press Enter to confirm."),
        keys: [L("ダブルクリック", "Double-click"), "Enter"],
        media: L("@startuml\nclass \"新しい名前\" as A #FFF2CC\nnote right of A : ダブルクリックで編集\n@enduml", "@startuml\nclass \"New name\" as A #FFF2CC\nnote right of A : double-click to edit\n@enduml"),
        done: (n, s) => n.source !== s.source && n.entities.length === s.entities.length && n.entities.join() !== s.entities.join(),
      },
      {
        id: "menu",
        title: L("右クリックでできることを見る", "Right-click for actions"),
        body: L("要素や空いている場所を右クリックすると、その場でできる操作（追加・ノート・色・削除など）が出ます。", "Right-click an element or empty space to see what you can do there (add, note, color, delete, ...)."),
        keys: [L("右クリック", "Right-click")],
        media: L("@startuml\nclass 書籍\nnote right of 書籍\n  名前を変更\n  属性を追加\n  ノートを付ける\n  背景色\nend note\n@enduml", "@startuml\nclass Book\nnote right of Book\n  Rename\n  Add attribute\n  Attach note\n  Background\nend note\n@enduml"),
        done: (n) => n.menuOpen,
      },
      {
        id: "undo",
        title: L("元に戻す・やり直す", "Undo and redo"),
        body: L("どの操作も Ctrl+Z で元に戻し、Ctrl+Y でやり直せます。コードの編集と図の操作は同じ履歴です。", "Undo any change with Ctrl+Z and redo with Ctrl+Y. Code edits and diagram edits share one history."),
        keys: ["Ctrl+Z", "Ctrl+Y"],
        media: L("@startuml\n(*) --> \"編集\"\n\"編集\" --> \"Ctrl+Z\"\n\"Ctrl+Z\" --> \"Ctrl+Y\"\n@enduml", "@startuml\n(*) --> \"Edit\"\n\"Edit\" --> \"Ctrl+Z\"\n\"Ctrl+Z\" --> \"Ctrl+Y\"\n@enduml"),
      },
    ],
  },
  {
    id: "class",
    icon: "class",
    title: L("クラス図を作る", "Build a class diagram"),
    description: L("クラスの追加、関係を引く、パッケージにまとめる、色を付ける", "Add classes, draw relations, group them in packages, add color"),
    sample: "class",
    steps: [
      {
        id: "add",
        title: L("クラスを追加する", "Add a class"),
        body: L("左のパレットの「クラス」をクリックすると追加され、名前の入力欄が開きます。", "Click Class in the palette on the left. It is added and its name field opens."),
        keys: [L("パレット → クリック", "Palette → click")],
        media: L("@startuml\nclass 書籍\nclass \"クラス\" #FFF2CC\n@enduml", "@startuml\nclass Book\nclass \"Class\" #FFF2CC\n@enduml"),
        done: more("entities"),
      },
      {
        id: "relation",
        title: L("● をドラッグして関係を引く", "Drag a ● to draw a relation"),
        body: L("クラスにマウスを乗せると周りに ● が出ます。● を別のクラスまでドラッグすると関係が引け、そのままラベルを入力できます。右の ● から引けば接続先は右に、下の ● なら下に並びます。", "Hover a class: ● points appear around it. Drag one onto another class to draw a relation, then type its label. Drawn from the right ●, the target is placed to the right; from the bottom ●, below."),
        keys: ["●", L("ドラッグ", "Drag")],
        media: L("@startuml\nclass 会員\nclass 書籍\n会員 -right- 書籍\n@enduml", "@startuml\nclass Member\nclass Book\nMember -right- Book\n@enduml"),
        done: more("relations"),
      },
      {
        id: "kind",
        title: L("関係の種類を変える", "Change the relation kind"),
        body: L("線を右クリックして「種類」から継承・集約などを選びます。右のパネルでも変えられます。パレットの関係ツールをダブルクリックすると、同じ種類を続けて引けます。", "Right-click a line and pick inheritance, aggregation, ... under Kind (or use the panel on the right). Double-click a relation tool in the palette to draw several of that kind."),
        keys: [L("右クリック", "Right-click")],
        media: L("@startuml\nclass 資料\nclass 書籍\n資料 <|-- 書籍\n@enduml", "@startuml\nclass Item\nclass Book\nItem <|-- Book\n@enduml"),
        done: sameCountChanged("relations"),
      },
      {
        id: "package",
        title: L("パッケージでまとめる", "Group in a package"),
        body: L("Ctrl+クリックで複数のクラスを選び、右クリック →「新しいパッケージで囲む」。クラスをパッケージへドラッグして出し入れもできます。", "Ctrl+click several classes, right-click → Wrap in a new package. You can also drag classes in and out of a package."),
        keys: [L("Ctrl+クリック", "Ctrl+click"), L("右クリック", "Right-click")],
        media: L("@startuml\npackage 業務 {\n  class 書籍\n  class 会員\n}\n@enduml", "@startuml\npackage Library {\n  class Book\n  class Member\n}\n@enduml"),
        done: (n, s) => n.packages > s.packages,
      },
      {
        id: "place",
        title: L("部品を図へドラッグして置く", "Drag a part onto the diagram"),
        body: L("パレットの部品は図へドラッグすると、落とした場所に追加されます。パッケージの上に落とすとその中に入ります。", "Drag a palette part onto the diagram to add it where you drop it. Drop it on a package to put it inside."),
        keys: [L("パレット → ドラッグ", "Palette → drag")],
        media: L("@startuml\npackage 業務 {\n  class 書籍\n  class \"クラス\" #FFF2CC\n}\n@enduml", "@startuml\npackage Library {\n  class Book\n  class \"Class\" #FFF2CC\n}\n@enduml"),
        done: (n, s) => n.placement.length > s.placement.length,
      },
      {
        id: "color",
        title: L("色や枠線を変える", "Change colors and borders"),
        body: L("右クリックの色見本、または右のパネルで背景色・枠線の色・枠線の種類（破線など）を変えられます。", "Use the swatches in the context menu, or the panel on the right, for the background, border color and border style (dashed, ...)."),
        media: L("@startuml\nclass 書籍 #DAE8FC\nclass 会員 #line:red;line.dashed\n@enduml", "@startuml\nclass Book #DAE8FC\nclass Member #line:red;line.dashed\n@enduml"),
        done: (n, s) => n.colors !== s.colors,
      },
    ],
  },
  {
    id: "sequence",
    icon: "participant",
    title: L("シーケンス図を作る", "Build a sequence diagram"),
    description: L("参加者を置く、メッセージを引く、順番を変える、loop で囲む、ノート", "Place participants, draw and reorder messages, wrap in loops, add notes"),
    sample: "sequence",
    steps: [
      {
        id: "participant",
        title: L("参加者を好きな位置に置く", "Place a participant"),
        body: L("パレットの「参加者」を図の参加者と参加者のあいだへドラッグすると、その位置に追加されます（クリックなら右端に追加）。", "Drag Participant from the palette between two participants to add it there (a click adds it at the right end)."),
        keys: [L("パレット → ドラッグ", "Palette → drag")],
        media: L("@startuml\nactor 利用者\nparticipant \"新しい参加者\" as N #FFF2CC\nparticipant Web\n@enduml", "@startuml\nactor User\nparticipant \"New\" as N #FFF2CC\nparticipant Web\n@enduml"),
        done: more("participants"),
      },
      {
        id: "message",
        title: L("● からメッセージを引く", "Draw a message from a ●"),
        body: L("参加者の点線（ライフライン）にマウスを乗せると、その高さに ● が出ます。● を送り先の線までドラッグすると、その高さにメッセージが入り、そのままラベルを入力できます。", "Hover a participant's dashed lifeline: a ● appears at that height. Drag it to the receiver's line to add a message at that height, then type its label."),
        keys: ["●", L("ドラッグ", "Drag")],
        media: L("@startuml\nactor 利用者\nparticipant Web\n利用者 -> Web : メッセージ\n@enduml", "@startuml\nactor User\nparticipant Web\nUser -> Web : message\n@enduml"),
        done: more("messages"),
      },
      {
        id: "reorder",
        title: L("ドラッグで順番を変える", "Drag to reorder"),
        body: L("メッセージを上下にドラッグすると順番が変わります（Ctrl+クリックで複数選べば、まとめて動きます）。参加者は先頭か末尾の箱を長押ししてから左右へドラッグします。", "Drag a message up or down to change its order (Ctrl+click several to move them together). To reorder participants, press and hold their head or foot box, then drag sideways."),
        keys: [L("ドラッグ", "Drag")],
        media: L("@startuml\nA -> B : 2番目だった\nA -> B : 1番目だった\n@enduml", "@startuml\nA -> B : was second\nA -> B : was first\n@enduml"),
        done: sameCountChanged("messages"),
      },
      {
        id: "fragment",
        title: L("loop や alt で囲む", "Wrap in loop or alt"),
        body: L("パレットの「繰り返し loop」などをメッセージの上へドラッグすると、そのメッセージを囲みます。", "Drag loop (or alt, opt, ...) from the palette onto a message to wrap it."),
        keys: [L("パレット → メッセージへドラッグ", "Palette → drag onto a message")],
        media: L("@startuml\nloop 3回\n  A -> B : 処理\nend\n@enduml", "@startuml\nloop 3 times\n  A -> B : work\nend\n@enduml"),
        done: (n, s) => n.fragments > s.fragments,
      },
      {
        id: "note",
        title: L("ノートを付ける", "Attach a note"),
        body: L("パレットの「ノート」を参加者やメッセージの上へドラッグすると、そこにノートが付きます。", "Drag Note from the palette onto a participant or message to attach it there."),
        media: L("@startuml\nA -> B : 処理\nnote right : ここにメモ\n@enduml", "@startuml\nA -> B : work\nnote right : a note here\n@enduml"),
        done: (n, s) => n.notes > s.notes,
      },
    ],
  },
  {
    id: "deployment",
    icon: "node",
    title: L("構成図を作る", "Build a configuration diagram"),
    description: L("要素を枠に置く、矢印を引く、線の種類、枠への出し入れ、枠線のスタイル", "Place elements in frames, draw arrows, line kinds, move between frames, border styles"),
    sample: "system-config",
    steps: [
      {
        id: "place",
        title: L("要素を枠の中に置く", "Place an element in a frame"),
        body: L("パレットの「データベース」などを、図の枠（データセンターなど）の上へドラッグすると、その中に追加されます。", "Drag Database (or another part) from the palette onto a frame such as Data Center to add it inside."),
        keys: [L("パレット → 枠へドラッグ", "Palette → drag onto a frame")],
        media: L("@startuml\nrectangle データセンター {\n  node Webサーバ\n  database \"データベース\" #FFF2CC\n}\n@enduml", "@startuml\nrectangle \"Data Center\" {\n  node \"Web Server\"\n  database \"Database\" #FFF2CC\n}\n@enduml"),
        done: more("entities"),
      },
      {
        id: "arrow",
        title: L("● をドラッグして矢印を引く", "Drag a ● to draw an arrow"),
        body: L("要素にマウスを乗せて ● を別の要素までドラッグすると矢印が引けます。引き出した ● の向き（右・下など）に接続先が並ぶので、図の配置もこれで決められます。", "Hover an element and drag one of its ● points onto another element to draw an arrow. The target is placed on the side you drew from (right, below, ...), so this also arranges the diagram."),
        keys: ["●", L("ドラッグ", "Drag")],
        media: L("@startuml\nnode APサーバ\ndatabase DB\nAPサーバ -right-> DB\n@enduml", "@startuml\nnode \"App Server\" as AP\ndatabase DB\nAP -right-> DB\n@enduml"),
        done: more("relations"),
      },
      {
        id: "kind",
        title: L("線の種類と色を変える", "Change line kind and color"),
        body: L("線を右クリックして、双方向・点線などの種類や線の色を選びます。", "Right-click a line to pick two-way, dotted, ... and its color."),
        keys: [L("右クリック", "Right-click")],
        media: L("@startuml\nnode Web\nnode AP\nWeb <-[#blue]right-> AP : 社内LAN\n@enduml", "@startuml\nnode Web\nnode AP\nWeb <-[#blue]right-> AP : LAN\n@enduml"),
        done: sameCountChanged("relations"),
      },
      {
        id: "move",
        title: L("枠へドラッグで出し入れする", "Drag in and out of frames"),
        body: L("要素を別の枠へドラッグすると移動し、枠の外へドラッグすると外に出ます。", "Drag an element onto another frame to move it there, or outside every frame to take it out."),
        keys: [L("ドラッグ", "Drag")],
        media: L("@startuml\nrectangle 開発範囲 #line:red;line.dashed {\n  node APサーバ\n}\ndatabase DB\n@enduml", "@startuml\nrectangle Scope #line:red;line.dashed {\n  node \"App Server\"\n}\ndatabase DB\n@enduml"),
        done: (n, s) => n.placement.join() !== s.placement.join() && n.entities.length === s.entities.length,
      },
      {
        id: "border",
        title: L("枠線を破線にする", "Make a border dashed"),
        body: L("枠をクリックして、右のパネルの「枠線の種類」で破線を選びます。枠線の色も変えられます。", "Click a frame and choose Dashed under Border style in the panel on the right. You can change the border color too."),
        media: L("@startuml\nrectangle \"対応範囲\" #line:red;line.dashed {\n  node アプリ\n}\n@enduml", "@startuml\nrectangle \"Scope\" #line:red;line.dashed {\n  node App\n}\n@enduml"),
        done: (n, s) => n.colors !== s.colors,
      },
    ],
  },
];

export function tutorialById(id: string): Tutorial | undefined {
  return TUTORIALS.find((x) => x.id === id);
}

/** Indexes of the finished steps. */
export function progressOf(id: string): number[] {
  return useApp.getState().settings.tutorialProgress[id] ?? [];
}

export function markStep(id: string, step: number) {
  const app = useApp.getState();
  const cur = app.settings.tutorialProgress;
  const done = cur[id] ?? [];
  if (done.includes(step)) return;
  app.updateSettings({ tutorialProgress: { ...cur, [id]: [...done, step].sort((a, b) => a - b) } });
}

export function markAll(id: string) {
  const t = tutorialById(id);
  if (!t) return;
  const app = useApp.getState();
  app.updateSettings({ tutorialProgress: { ...app.settings.tutorialProgress, [id]: t.steps.map((_, i) => i) } });
}

/** Forget the progress so the tutorial can be done again. */
export function resetProgress(id: string) {
  const app = useApp.getState();
  const next = { ...app.settings.tutorialProgress };
  delete next[id];
  app.updateSettings({ tutorialProgress: next });
}
