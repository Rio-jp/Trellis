import type { DiagramType } from "./detect";
import { getLang } from "../i18n";

export interface Snippet {
  label: string;
  /** Inserted text. `$0` marks the cursor position. */
  text: string;
  hint?: string;
  /** Shared by all diagram types (shown under "Common" in the palette). */
  common?: boolean;
}

const COMMON: Snippet[] = [
  { label: "タイトル", text: "title $0", common: true },
  { label: "ノート", text: "note \"$0\" as N1", common: true },
  { label: "コメント", text: "' $0", common: true },
  { label: "凡例", text: "legend right\n  $0\nendlegend", common: true },
];

const COMMON_EN: Snippet[] = [
  { label: "Title", text: "title $0", common: true },
  { label: "Note", text: "note \"$0\" as N1", common: true },
  { label: "Comment", text: "' $0", common: true },
  { label: "Legend", text: "legend right\n  $0\nendlegend", common: true },
];

export const SNIPPETS: Partial<Record<DiagramType, Snippet[]>> = {
  class: [
    { label: "クラス", text: "class $0 {\n  +属性 : 型\n  +操作() : 戻り値\n}" },
    { label: "抽象クラス", text: "abstract class $0 {\n}" },
    { label: "インタフェース", text: "interface $0 {\n}" },
    { label: "列挙型", text: "enum $0 {\n  値1\n  値2\n}" },
    { label: "継承", text: "親 <|-- 子$0", hint: "子が親を継承" },
    { label: "実現 (実装)", text: "インタフェース <|.. クラス$0" },
    { label: "関連", text: "A --> B : $0" },
    { label: "集約", text: "全体 o-- 部分$0" },
    { label: "コンポジション", text: "全体 *-- 部分$0" },
    { label: "依存", text: "A ..> B$0" },
    { label: "多重度付き関連", text: "A \"1\" --> \"0..*\" B : $0" },
    { label: "パッケージ", text: "package $0 {\n}" },
    { label: "クラスへのノート", text: "note right of クラス\n  $0\nend note" },
  ],
  object: [
    { label: "オブジェクト", text: "object $0 {\n  属性 = 値\n}" },
    { label: "マップ", text: "map $0 {\n  キー => 値\n}" },
    { label: "リンク", text: "A --> B : $0" },
    { label: "コンポジション", text: "A *-- B$0" },
  ],
  sequence: [
    { label: "参加者", text: "participant $0" },
    { label: "アクター", text: "actor $0" },
    { label: "データベース", text: "database $0" },
    { label: "同期メッセージ", text: "A -> B : $0" },
    { label: "非同期メッセージ", text: "A ->> B : $0" },
    { label: "応答", text: "B --> A : $0" },
    { label: "自己メッセージ", text: "A -> A : $0" },
    { label: "alt / else", text: "alt 条件$0\n  A -> B : 処理1\nelse それ以外\n  A -> B : 処理2\nend" },
    { label: "opt", text: "opt 条件$0\n  A -> B : 処理\nend" },
    { label: "loop", text: "loop 繰り返し条件$0\n  A -> B : 処理\nend" },
    { label: "par", text: "par\n  A -> B : 処理1$0\nelse\n  A -> C : 処理2\nend" },
    { label: "活性化", text: "activate $0\n\ndeactivate " },
    { label: "ノート", text: "note right of A : $0" },
    { label: "区切り", text: "== $0 ==" },
    { label: "遅延", text: "... $0 ..." },
    { label: "番号付け", text: "autonumber" },
  ],
  usecase: [
    { label: "アクター", text: "actor $0" },
    { label: "ユースケース", text: "usecase \"$0\" as UC1" },
    { label: "システム境界", text: "rectangle システム {\n  $0\n}" },
    { label: "関連", text: "アクター --> ($0)" },
    { label: "include", text: "(A) .> (B) : include$0" },
    { label: "extend", text: "(A) <. (B) : extend$0" },
  ],
  activity: [
    { label: "開始/終了", text: "start\n$0\nstop" },
    { label: "アクション", text: ":$0;" },
    { label: "分岐", text: "if (条件$0) then (yes)\n  :処理;\nelse (no)\n  :処理;\nendif" },
    { label: "繰り返し", text: "while (条件$0)\n  :処理;\nendwhile" },
    { label: "並列", text: "fork\n  :処理1;$0\nfork again\n  :処理2;\nend fork" },
    { label: "スイムレーン", text: "|$0|" },
    { label: "パーティション", text: "partition $0 {\n}" },
  ],
  state: [
    { label: "開始", text: "[*] --> $0" },
    { label: "状態", text: "state $0" },
    { label: "遷移", text: "A --> B : $0" },
    { label: "複合状態", text: "state $0 {\n  [*] --> 子状態\n}" },
    { label: "終了", text: "$0 --> [*]" },
  ],
  component: [
    { label: "コンポーネント", text: "[$0]" },
    { label: "インタフェース", text: "() \"$0\"" },
    { label: "パッケージ", text: "package \"$0\" {\n}" },
    { label: "依存", text: "[A] --> [B]$0" },
  ],
  deployment: [
    { label: "ノード", text: "node $0" },
    { label: "データベース", text: "database $0" },
    { label: "クラウド", text: "cloud $0" },
    { label: "成果物", text: "artifact $0" },
  ],
  mindmap: [
    { label: "子ノード", text: "** $0" },
    { label: "孫ノード", text: "*** $0" },
    { label: "左側に配置", text: "left side\n** $0" },
  ],
  gantt: [
    { label: "タスク", text: "[$0] lasts 5 days" },
    { label: "依存", text: "[B] starts at [A]'s end$0" },
    { label: "マイルストーン", text: "[$0] happens at [A]'s end" },
  ],
};

/** English labels and English placeholder text in the inserted lines. */
export const SNIPPETS_EN: Partial<Record<DiagramType, Snippet[]>> = {
  class: [
    { label: "Class", text: "class $0 {\n  +attribute : Type\n  +operation() : ReturnType\n}" },
    { label: "Abstract class", text: "abstract class $0 {\n}" },
    { label: "Interface", text: "interface $0 {\n}" },
    { label: "Enum", text: "enum $0 {\n  VALUE1\n  VALUE2\n}" },
    { label: "Inheritance", text: "Parent <|-- Child$0", hint: "Child extends Parent" },
    { label: "Realization (implements)", text: "Interface <|.. Implementation$0" },
    { label: "Association", text: "A --> B : $0" },
    { label: "Aggregation", text: "Whole o-- Part$0" },
    { label: "Composition", text: "Whole *-- Part$0" },
    { label: "Dependency", text: "A ..> B$0" },
    { label: "Association with multiplicity", text: "A \"1\" --> \"0..*\" B : $0" },
    { label: "Package", text: "package $0 {\n}" },
    { label: "Note on a class", text: "note right of ClassName\n  $0\nend note" },
  ],
  object: [
    { label: "Object", text: "object $0 {\n  field = value\n}" },
    { label: "Map", text: "map $0 {\n  key => value\n}" },
    { label: "Link", text: "A --> B : $0" },
    { label: "Composition", text: "A *-- B$0" },
  ],
  sequence: [
    { label: "Participant", text: "participant $0" },
    { label: "Actor", text: "actor $0" },
    { label: "Database", text: "database $0" },
    { label: "Sync message", text: "A -> B : $0" },
    { label: "Async message", text: "A ->> B : $0" },
    { label: "Reply", text: "B --> A : $0" },
    { label: "Self message", text: "A -> A : $0" },
    { label: "alt / else", text: "alt condition$0\n  A -> B : step 1\nelse otherwise\n  A -> B : step 2\nend" },
    { label: "opt", text: "opt condition$0\n  A -> B : step\nend" },
    { label: "loop", text: "loop while condition$0\n  A -> B : step\nend" },
    { label: "par", text: "par\n  A -> B : step 1$0\nelse\n  A -> C : step 2\nend" },
    { label: "Activation", text: "activate $0\n\ndeactivate " },
    { label: "Note", text: "note right of A : $0" },
    { label: "Divider", text: "== $0 ==" },
    { label: "Delay", text: "... $0 ..." },
    { label: "Autonumber", text: "autonumber" },
  ],
  usecase: [
    { label: "Actor", text: "actor $0" },
    { label: "Use case", text: "usecase \"$0\" as UC1" },
    { label: "System boundary", text: "rectangle System {\n  $0\n}" },
    { label: "Association", text: "Actor --> ($0)" },
    { label: "include", text: "(A) .> (B) : include$0" },
    { label: "extend", text: "(A) <. (B) : extend$0" },
  ],
  activity: [
    { label: "Start / stop", text: "start\n$0\nstop" },
    { label: "Action", text: ":$0;" },
    { label: "Branch", text: "if (condition$0) then (yes)\n  :step;\nelse (no)\n  :step;\nendif" },
    { label: "Loop", text: "while (condition$0)\n  :step;\nendwhile" },
    { label: "Parallel", text: "fork\n  :step 1;$0\nfork again\n  :step 2;\nend fork" },
    { label: "Swimlane", text: "|$0|" },
    { label: "Partition", text: "partition $0 {\n}" },
  ],
  state: [
    { label: "Initial", text: "[*] --> $0" },
    { label: "State", text: "state $0" },
    { label: "Transition", text: "A --> B : $0" },
    { label: "Composite state", text: "state $0 {\n  [*] --> SubState\n}" },
    { label: "Final", text: "$0 --> [*]" },
  ],
  component: [
    { label: "Component", text: "[$0]" },
    { label: "Interface", text: "() \"$0\"" },
    { label: "Package", text: "package \"$0\" {\n}" },
    { label: "Dependency", text: "[A] --> [B]$0" },
  ],
  deployment: [
    { label: "Node", text: "node $0" },
    { label: "Database", text: "database $0" },
    { label: "Cloud", text: "cloud $0" },
    { label: "Artifact", text: "artifact $0" },
  ],
  mindmap: [
    { label: "Child node", text: "** $0" },
    { label: "Grandchild node", text: "*** $0" },
    { label: "Left side", text: "left side\n** $0" },
  ],
  gantt: [
    { label: "Task", text: "[$0] lasts 5 days" },
    { label: "Dependency", text: "[B] starts at [A]'s end$0" },
    { label: "Milestone", text: "[$0] happens at [A]'s end" },
  ],
};

export function snippetsFor(type: DiagramType): Snippet[] {
  return getLang() === "en" ? [...(SNIPPETS_EN[type] ?? []), ...COMMON_EN] : [...(SNIPPETS[type] ?? []), ...COMMON];
}
