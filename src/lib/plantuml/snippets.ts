import type { DiagramType } from "./detect";
import { getLang } from "../i18n";

export interface Snippet {
  label: string;
  /** Inserted text. `$0` marks the cursor position. */
  text: string;
  /**
   * Text put at `$0` when the snippet is inserted as whole lines (visual mode, palette), where there is no cursor.
   * Give one wherever an empty `$0` would make an invalid line (`actor `, `[]`, `note "" as N1` ...).
   */
  fill?: string;
  hint?: string;
  /** Shared by all diagram types (shown under "Common" in the palette). */
  common?: boolean;
}

/** The lines to insert for a snippet when there is no cursor: `$0` becomes `fill`. */
export function snippetLines(s: Snippet): string[] {
  return s.text.replace("$0", s.fill ?? "").split("\n");
}

type CommonKind = "title" | "note" | "comment" | "legend";

const COMMON: Record<CommonKind, Snippet> = {
  title: { label: "タイトル", text: "title $0", fill: "タイトル", common: true },
  note: { label: "ノート", text: "note \"$0\" as N1", fill: "メモ", common: true },
  comment: { label: "コメント", text: "' $0", fill: "メモ", common: true },
  legend: { label: "凡例", text: "legend right\n  $0\nendlegend", fill: "凡例", common: true },
};

const COMMON_EN: Record<CommonKind, Snippet> = {
  title: { label: "Title", text: "title $0", fill: "Title", common: true },
  note: { label: "Note", text: "note \"$0\" as N1", fill: "Note", common: true },
  comment: { label: "Comment", text: "' $0", fill: "Note", common: true },
  legend: { label: "Legend", text: "legend right\n  $0\nendlegend", fill: "Legend", common: true },
};

/** Activity diagrams have no `note ... as`; a floating note is the form that works there. */
const ACTIVITY_NOTE: Snippet = { label: "ノート", text: "floating note right: $0", fill: "メモ", common: true };
const ACTIVITY_NOTE_EN: Snippet = { label: "Note", text: "floating note right: $0", fill: "Note", common: true };

/** Common snippets a diagram type cannot take (a syntax error, or the line is ignored and nothing is drawn). */
const COMMON_EXCLUDED: Partial<Record<DiagramType, CommonKind[]>> = {
  sequence: ["note"], // has its own note snippet
  timing: ["note"],
  mindmap: ["note"],
  wbs: ["note"],
  gantt: ["note"],
  json: ["title", "note", "legend"],
  yaml: ["title", "note", "legend"],
  salt: ["note"],
  nwdiag: ["note"],
  chronology: ["title", "note", "comment", "legend"],
  ebnf: ["note"],
  math: ["legend"],
};

export const SNIPPETS: Partial<Record<DiagramType, Snippet[]>> = {
  class: [
    { label: "クラス", text: "class $0 {\n  +属性 : 型\n  +操作() : 戻り値\n}", fill: "クラス" },
    { label: "抽象クラス", text: "abstract class $0 {\n}", fill: "抽象クラス" },
    { label: "インタフェース", text: "interface $0 {\n}", fill: "インタフェース" },
    { label: "列挙型", text: "enum $0 {\n  値1\n  値2\n}", fill: "列挙型" },
    { label: "継承", text: "親 <|-- 子$0", hint: "子が親を継承" },
    { label: "実現 (実装)", text: "インタフェース <|.. クラス$0" },
    { label: "関連", text: "A --> B : $0", fill: "関連" },
    { label: "集約", text: "全体 o-- 部分$0" },
    { label: "コンポジション", text: "全体 *-- 部分$0" },
    { label: "依存", text: "A ..> B$0" },
    { label: "多重度付き関連", text: "A \"1\" --> \"0..*\" B : $0", fill: "関連" },
    { label: "パッケージ", text: "package $0 {\n}", fill: "パッケージ" },
    { label: "クラスへのノート", text: "note right of クラス\n  $0\nend note", fill: "メモ" },
  ],
  object: [
    { label: "オブジェクト", text: "object $0 {\n  属性 = 値\n}", fill: "オブジェクト" },
    { label: "マップ", text: "map $0 {\n  キー => 値\n}", fill: "マップ" },
    { label: "リンク", text: "A --> B : $0", fill: "リンク" },
    { label: "コンポジション", text: "A *-- B$0" },
  ],
  sequence: [
    { label: "参加者", text: "participant $0", fill: "参加者" },
    { label: "アクター", text: "actor $0", fill: "アクター" },
    { label: "データベース", text: "database $0", fill: "データベース" },
    { label: "同期メッセージ", text: "A -> B : $0", fill: "メッセージ" },
    { label: "非同期メッセージ", text: "A ->> B : $0", fill: "メッセージ" },
    { label: "応答", text: "B --> A : $0", fill: "応答" },
    { label: "自己メッセージ", text: "A -> A : $0", fill: "メッセージ" },
    { label: "alt / else", text: "alt 条件$0\n  A -> B : 処理1\nelse それ以外\n  A -> B : 処理2\nend" },
    { label: "opt", text: "opt 条件$0\n  A -> B : 処理\nend" },
    { label: "loop", text: "loop 繰り返し条件$0\n  A -> B : 処理\nend" },
    { label: "par", text: "par\n  A -> B : 処理1$0\nelse\n  A -> C : 処理2\nend" },
    { label: "活性化", text: "activate A\n\ndeactivate A$0" },
    { label: "ノート", text: "note right of A : $0", fill: "メモ" },
    { label: "区切り", text: "== $0 ==", fill: "区切り" },
    { label: "遅延", text: "... $0 ...", fill: "遅延" },
    { label: "番号付け", text: "autonumber" },
  ],
  usecase: [
    { label: "アクター", text: "actor $0", fill: "アクター" },
    { label: "ユースケース", text: "usecase \"$0\" as UC1", fill: "ユースケース" },
    { label: "システム境界", text: "rectangle システム {\n  $0\n}", fill: "(ユースケース)" },
    { label: "関連", text: "アクター --> ($0)", fill: "ユースケース" },
    { label: "include", text: "(A) .> (B) : include$0" },
    { label: "extend", text: "(A) <. (B) : extend$0" },
  ],
  activity: [
    { label: "開始/終了", text: "start\n$0\nstop", fill: ":アクション;" },
    { label: "アクション", text: ":$0;", fill: "アクション" },
    { label: "分岐", text: "if (条件$0) then (yes)\n  :処理;\nelse (no)\n  :処理;\nendif" },
    { label: "繰り返し", text: "while (条件$0)\n  :処理;\nendwhile" },
    { label: "並列", text: "fork\n  :処理1;$0\nfork again\n  :処理2;\nend fork" },
    { label: "スイムレーン", text: "|$0|", fill: "レーン" },
    { label: "パーティション", text: "partition $0 {\n}", fill: "パーティション" },
  ],
  state: [
    { label: "開始", text: "[*] --> $0", fill: "状態" },
    { label: "状態", text: "state $0", fill: "状態" },
    { label: "遷移", text: "A --> B : $0", fill: "イベント" },
    { label: "複合状態", text: "state $0 {\n  [*] --> 子状態\n}", fill: "複合状態" },
    { label: "終了", text: "$0 --> [*]", fill: "状態" },
  ],
  component: [
    { label: "コンポーネント", text: "[$0]", fill: "コンポーネント" },
    { label: "インタフェース", text: "() \"$0\"", fill: "インタフェース" },
    { label: "パッケージ", text: "package \"$0\" {\n}", fill: "パッケージ" },
    { label: "依存", text: "[A] --> [B]$0" },
  ],
  deployment: [
    { label: "ノード", text: "node $0", fill: "ノード" },
    { label: "データベース", text: "database $0", fill: "データベース" },
    { label: "クラウド", text: "cloud $0", fill: "クラウド" },
    { label: "成果物", text: "artifact $0", fill: "成果物" },
  ],
  mindmap: [
    { label: "子ノード", text: "** $0", fill: "子ノード" },
    { label: "孫ノード", text: "*** $0", fill: "孫ノード" },
    { label: "左側に配置", text: "left side\n** $0", fill: "子ノード" },
  ],
  gantt: [
    { label: "タスク", text: "[$0] lasts 5 days", fill: "タスク" },
    { label: "依存", text: "[B] starts at [A]'s end$0" },
    { label: "マイルストーン", text: "[$0] happens at [A]'s end", fill: "マイルストーン" },
  ],
};

/** English labels and English placeholder text in the inserted lines. */
export const SNIPPETS_EN: Partial<Record<DiagramType, Snippet[]>> = {
  class: [
    { label: "Class", text: "class $0 {\n  +attribute : Type\n  +operation() : ReturnType\n}", fill: "Class" },
    { label: "Abstract class", text: "abstract class $0 {\n}", fill: "AbstractClass" },
    { label: "Interface", text: "interface $0 {\n}", fill: "Interface" },
    { label: "Enum", text: "enum $0 {\n  VALUE1\n  VALUE2\n}", fill: "Enum" },
    { label: "Inheritance", text: "Parent <|-- Child$0", hint: "Child extends Parent" },
    { label: "Realization (implements)", text: "Interface <|.. Implementation$0" },
    { label: "Association", text: "A --> B : $0", fill: "association" },
    { label: "Aggregation", text: "Whole o-- Part$0" },
    { label: "Composition", text: "Whole *-- Part$0" },
    { label: "Dependency", text: "A ..> B$0" },
    { label: "Association with multiplicity", text: "A \"1\" --> \"0..*\" B : $0", fill: "association" },
    { label: "Package", text: "package $0 {\n}", fill: "Package" },
    { label: "Note on a class", text: "note right of ClassName\n  $0\nend note", fill: "Note" },
  ],
  object: [
    { label: "Object", text: "object $0 {\n  field = value\n}", fill: "Object" },
    { label: "Map", text: "map $0 {\n  key => value\n}", fill: "Map" },
    { label: "Link", text: "A --> B : $0", fill: "link" },
    { label: "Composition", text: "A *-- B$0" },
  ],
  sequence: [
    { label: "Participant", text: "participant $0", fill: "Participant" },
    { label: "Actor", text: "actor $0", fill: "Actor" },
    { label: "Database", text: "database $0", fill: "Database" },
    { label: "Sync message", text: "A -> B : $0", fill: "message" },
    { label: "Async message", text: "A ->> B : $0", fill: "message" },
    { label: "Reply", text: "B --> A : $0", fill: "reply" },
    { label: "Self message", text: "A -> A : $0", fill: "message" },
    { label: "alt / else", text: "alt condition$0\n  A -> B : step 1\nelse otherwise\n  A -> B : step 2\nend" },
    { label: "opt", text: "opt condition$0\n  A -> B : step\nend" },
    { label: "loop", text: "loop while condition$0\n  A -> B : step\nend" },
    { label: "par", text: "par\n  A -> B : step 1$0\nelse\n  A -> C : step 2\nend" },
    { label: "Activation", text: "activate A\n\ndeactivate A$0" },
    { label: "Note", text: "note right of A : $0", fill: "Note" },
    { label: "Divider", text: "== $0 ==", fill: "Divider" },
    { label: "Delay", text: "... $0 ...", fill: "Delay" },
    { label: "Autonumber", text: "autonumber" },
  ],
  usecase: [
    { label: "Actor", text: "actor $0", fill: "Actor" },
    { label: "Use case", text: "usecase \"$0\" as UC1", fill: "Use case" },
    { label: "System boundary", text: "rectangle System {\n  $0\n}", fill: "(Use case)" },
    { label: "Association", text: "Actor --> ($0)", fill: "Use case" },
    { label: "include", text: "(A) .> (B) : include$0" },
    { label: "extend", text: "(A) <. (B) : extend$0" },
  ],
  activity: [
    { label: "Start / stop", text: "start\n$0\nstop", fill: ":Action;" },
    { label: "Action", text: ":$0;", fill: "Action" },
    { label: "Branch", text: "if (condition$0) then (yes)\n  :step;\nelse (no)\n  :step;\nendif" },
    { label: "Loop", text: "while (condition$0)\n  :step;\nendwhile" },
    { label: "Parallel", text: "fork\n  :step 1;$0\nfork again\n  :step 2;\nend fork" },
    { label: "Swimlane", text: "|$0|", fill: "Lane" },
    { label: "Partition", text: "partition $0 {\n}", fill: "Partition" },
  ],
  state: [
    { label: "Initial", text: "[*] --> $0", fill: "State" },
    { label: "State", text: "state $0", fill: "State" },
    { label: "Transition", text: "A --> B : $0", fill: "event" },
    { label: "Composite state", text: "state $0 {\n  [*] --> SubState\n}", fill: "CompositeState" },
    { label: "Final", text: "$0 --> [*]", fill: "State" },
  ],
  component: [
    { label: "Component", text: "[$0]", fill: "Component" },
    { label: "Interface", text: "() \"$0\"", fill: "Interface" },
    { label: "Package", text: "package \"$0\" {\n}", fill: "Package" },
    { label: "Dependency", text: "[A] --> [B]$0" },
  ],
  deployment: [
    { label: "Node", text: "node $0", fill: "Node" },
    { label: "Database", text: "database $0", fill: "Database" },
    { label: "Cloud", text: "cloud $0", fill: "Cloud" },
    { label: "Artifact", text: "artifact $0", fill: "Artifact" },
  ],
  mindmap: [
    { label: "Child node", text: "** $0", fill: "Child" },
    { label: "Grandchild node", text: "*** $0", fill: "Grandchild" },
    { label: "Left side", text: "left side\n** $0", fill: "Child" },
  ],
  gantt: [
    { label: "Task", text: "[$0] lasts 5 days", fill: "Task" },
    { label: "Dependency", text: "[B] starts at [A]'s end$0" },
    { label: "Milestone", text: "[$0] happens at [A]'s end", fill: "Milestone" },
  ],
};

const COMMON_ORDER: CommonKind[] = ["title", "note", "comment", "legend"];

/** The common snippets (title / note / comment / legend) that render for this diagram type. */
function commonFor(type: DiagramType, en: boolean): Snippet[] {
  const set = en ? COMMON_EN : COMMON;
  const excluded = COMMON_EXCLUDED[type] ?? [];
  return COMMON_ORDER.filter((k) => !excluded.includes(k)).map((k) => (k === "note" && type === "activity" ? (en ? ACTIVITY_NOTE_EN : ACTIVITY_NOTE) : set[k]));
}

export function snippetsFor(type: DiagramType): Snippet[] {
  const en = getLang() === "en";
  return [...((en ? SNIPPETS_EN : SNIPPETS)[type] ?? []), ...commonFor(type, en)];
}
