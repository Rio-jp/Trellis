import type { DiagramType } from "./detect";
import { getLang, type Lang, type MessageKey } from "../i18n";
import { EN_TEMPLATES } from "./templates.en";

export interface Template {
  id: string;
  type: DiagramType;
  label: string;
  description: string;
  source: string;
}

const BASE_TEMPLATES: Template[] = [
  {
    id: "class",
    type: "class",
    label: "クラス図",
    description: "クラス・インタフェースと、その関係",
    source: `@startuml
title 図書館システム
hide empty members

abstract class 資料 {
  +タイトル : String
  +貸出可能() : bool
}
class 書籍 {
  +ISBN : String
}
class 雑誌 {
  +号数 : int
}
interface 貸出可能 {
  +貸し出す(会員)
}
class 会員 {
  +会員番号 : int
  +氏名 : String
}

資料 <|-- 書籍
資料 <|-- 雑誌
書籍 ..|> 貸出可能
会員 "1" o-- "0..*" 資料 : 借りる
@enduml
`,
  },
  {
    id: "sequence",
    type: "sequence",
    label: "シーケンス図",
    description: "オブジェクト間のメッセージのやりとり",
    source: `@startuml
title ログイン処理
actor 利用者
participant "Webアプリ" as Web
database DB

利用者 -> Web : ログイン(ID, パスワード)
activate Web
Web -> DB : 会員を検索
DB --> Web : 会員情報
alt 認証成功
  Web --> 利用者 : トップ画面
else 認証失敗
  Web --> 利用者 : エラー表示
end
deactivate Web
@enduml
`,
  },
  {
    id: "object",
    type: "object",
    label: "オブジェクト図",
    description: "ある時点のインスタンスと値",
    source: `@startuml
title 注文の例
object 注文1 {
  番号 = 1001
  日付 = "2026-11-11"
}
object 顧客A {
  氏名 = "山田 太郎"
}
object 明細1 {
  商品 = "ノート"
  数量 = 3
}
map 在庫 {
  ノート => 120
  ペン => 45
}

顧客A --> 注文1 : 注文する
注文1 *-- 明細1
明細1 ..> 在庫
@enduml
`,
  },
  {
    id: "usecase",
    type: "usecase",
    label: "ユースケース図",
    description: "利用者とシステムの機能",
    source: `@startuml
left to right direction
actor 利用者
actor 管理者
rectangle 予約システム {
  usecase "予約する" as UC1
  usecase "予約を取り消す" as UC2
  usecase "空き状況を管理" as UC3
}
利用者 --> UC1
利用者 --> UC2
管理者 --> UC3
@enduml
`,
  },
  {
    id: "activity",
    type: "activity",
    label: "アクティビティ図",
    description: "処理の流れ・分岐",
    source: `@startuml
start
:注文を受け付ける;
if (在庫あり?) then (はい)
  :出荷する;
else (いいえ)
  :入荷待ちにする;
endif
:顧客に通知する;
stop
@enduml
`,
  },
  {
    id: "component",
    type: "component",
    label: "コンポーネント図",
    description: "ソフトウェア部品と依存関係",
    source: `@startuml
package "フロントエンド" {
  [Web画面] as UI
}
package "バックエンド" {
  [APIサーバ] as API
  [認証サービス] as Auth
}
database "DB" as DB
UI --> API : HTTP
API --> Auth
API --> DB
@enduml
`,
  },
  {
    id: "deployment",
    type: "deployment",
    label: "配置図",
    description: "サーバやノードの構成",
    source: `@startuml
node "Webサーバ" {
  artifact app.war
}
node "DBサーバ" {
  database PostgreSQL
}
cloud インターネット
インターネット --> Webサーバ
Webサーバ --> DBサーバ
@enduml
`,
  },
  {
    id: "state",
    type: "state",
    label: "状態遷移図",
    description: "状態とイベントによる遷移",
    source: `@startuml
[*] --> 待機中
待機中 --> 処理中 : 開始
処理中 --> 完了 : 成功
処理中 --> エラー : 失敗
エラー --> 待機中 : リトライ
完了 --> [*]
@enduml
`,
  },
  {
    id: "timing",
    type: "timing",
    label: "タイミング図",
    description: "時間に沿った状態の変化",
    source: `@startuml
robust "Webブラウザ" as WB
concise "利用者" as WU

@0
WU is 待機
WB is 待機

@100
WU is 操作中
WB is 処理中

@300
WB is 待機
@enduml
`,
  },
  {
    id: "er",
    type: "er",
    label: "ER図",
    description: "テーブルとリレーション (IE 記法)",
    source: `@startuml
hide circle
skinparam linetype ortho

entity 顧客 {
  * 顧客ID : number <<PK>>
  --
  氏名 : text
  メール : text
}
entity 注文 {
  * 注文ID : number <<PK>>
  --
  * 顧客ID : number <<FK>>
  注文日 : date
}
顧客 ||..o{ 注文
@enduml
`,
  },
  {
    id: "mindmap",
    type: "mindmap",
    label: "マインドマップ",
    description: "アイデアの整理",
    source: `@startmindmap
* Trellis
** 編集
*** コード
*** プレビュー
*** 直接編集
** 図
*** クラス図
*** シーケンス図
left side
** オフライン
** 高速
@endmindmap
`,
  },
  {
    id: "wbs",
    type: "wbs",
    label: "WBS",
    description: "作業分解構成図",
    source: `@startwbs
* システム開発
** 要件定義
*** ヒアリング
*** 要件書作成
** 設計
*** 基本設計
*** 詳細設計
** 実装
** テスト
@endwbs
`,
  },
  {
    id: "gantt",
    type: "gantt",
    label: "ガントチャート",
    description: "スケジュール管理",
    source: `@startgantt
Project starts 2026-12-01
[要件定義] lasts 5 days
[設計] lasts 10 days
[設計] starts at [要件定義]'s end
[実装] lasts 15 days
[実装] starts at [設計]'s end
[リリース] happens at [実装]'s end
@endgantt
`,
  },
  {
    id: "json",
    type: "json",
    label: "JSON",
    description: "JSON データの可視化",
    source: `@startjson
{
  "name": "Trellis",
  "version": "0.1.0",
  "features": ["preview", "split", "code", "visual"],
  "offline": true
}
@endjson
`,
  },
  {
    id: "yaml",
    type: "yaml",
    label: "YAML",
    description: "YAML データの可視化",
    source: `@startyaml
app:
  name: Trellis
  modes:
    - preview
    - split
    - code
    - visual
@endyaml
`,
  },
  {
    id: "salt",
    type: "salt",
    label: "ワイヤーフレーム",
    description: "画面のラフスケッチ (Salt)",
    source: `@startsalt
{+
  ログイン
  ID       | "          "
  パスワード | "****      "
  [キャンセル] | [ログイン]
}
@endsalt
`,
  },
  {
    id: "nwdiag",
    type: "nwdiag",
    label: "ネットワーク図",
    description: "ネットワーク構成 (nwdiag)",
    source: `@startnwdiag
nwdiag {
  network DMZ {
    address = "210.x.x.x/24"
    web01 [address = "210.x.x.1"];
  }
  network 社内LAN {
    address = "172.x.x.x/24"
    web01 [address = "172.x.x.1"];
    db01;
  }
}
@endnwdiag
`,
  },
  {
    id: "ebnf",
    type: "ebnf",
    label: "EBNF",
    description: "構文図",
    source: `@startebnf
式 = 項, { ("+" | "-"), 項 };
項 = 数 | "(", 式, ")";
@endebnf
`,
  },
  {
    id: "blank",
    type: "other",
    label: "空の図",
    description: "何もない状態から始める",
    source: `@startuml

@enduml
`,
  },
];

const EXTRA_TEMPLATES: Template[] = [
  {
    id: "class-pattern",
    type: "class",
    label: "クラス図 (デザインパターン)",
    description: "Observer パターン。パッケージ・ジェネリクス・ノート",
    source: `@startuml
title Observer パターン
skinparam classAttributeIconSize 0

package "通知" {
  interface Observer<T> {
    +update(value : T) : void
  }
  abstract class Subject<T> {
    -observers : List<Observer<T>>
    +attach(o : Observer<T>) : void
    +detach(o : Observer<T>) : void
    #notify(value : T) : void
  }
}

class 温度センサー {
  -temperature : double
  +measure() : void
}
class 画面表示 {
  +update(value : Double) : void
}
class ログ記録 {
  +update(value : Double) : void
}

Subject <|-- 温度センサー
Observer <|.. 画面表示
Observer <|.. ログ記録
Subject "1" o-- "*" Observer : observers

note right of 温度センサー
  測定のたびに notify() で
  登録済みの Observer に通知する
end note
@enduml
`,
  },
  {
    id: "class-domain",
    type: "class",
    label: "クラス図 (ドメインモデル)",
    description: "EC サイトのドメイン。列挙型・多重度・色分け",
    source: `@startuml
title ECサイト ドメインモデル
hide empty members

class 顧客 #E3F2FD {
  顧客ID
  氏名
  メールアドレス
}
class 注文 #FFF3E0 {
  注文番号
  注文日時
  合計金額()
}
class 注文明細 #FFF3E0 {
  数量
  小計()
}
class 商品 #E8F5E9 {
  商品コード
  商品名
  単価
}
enum 注文状態 {
  受付
  発送済み
  完了
  キャンセル
}

顧客 "1" -- "0..*" 注文 : 発注する >
注文 "1" *-- "1..*" 注文明細
注文明細 "0..*" --> "1" 商品
注文 --> 注文状態
@enduml
`,
  },
  {
    id: "sequence-advanced",
    type: "sequence",
    label: "シーケンス図 (応用)",
    description: "番号付け・活性化・ループ・参照・ノート・区切り・グループ",
    source: `@startuml
title 注文処理
autonumber
actor 顧客
boundary 画面
box "注文システム" #EEF4FF
  control 注文サービス
  database 在庫DB
  queue 決済キュー
end box

== 注文 ==
顧客 -> 画面 : 注文ボタン
画面 -> 注文サービス ++ : 注文作成(商品, 数量)
loop 明細ごと
  注文サービス -> 在庫DB : 在庫引当
  在庫DB --> 注文サービス : 結果
end
opt 在庫不足あり
  注文サービス --> 画面 : 一部在庫なし
end
注文サービス ->> 決済キュー : 決済依頼
note right : 非同期で処理
return 注文番号

== 後日 ==
... 数日後 ...
ref over 顧客, 画面 : 配送状況の確認
@enduml
`,
  },
  {
    id: "activity-swimlane",
    type: "activity",
    label: "アクティビティ図 (スイムレーン)",
    description: "担当者ごとのレーン・並列処理・繰り返し",
    source: `@startuml
title 経費精算
|申請者|
start
:経費を入力;
repeat
  :領収書を添付;
repeat while (領収書が残っている?) is (はい) not (いいえ)
:申請する;
|上長|
if (承認する?) then (はい)
  |経理|
  fork
    :支払い処理;
  fork again
    :仕訳を登録;
  end fork
  :申請者に通知;
else (いいえ)
  |申請者|
  :差し戻しを確認;
endif
stop
@enduml
`,
  },
  {
    id: "state-composite",
    type: "state",
    label: "状態遷移図 (複合状態)",
    description: "入れ子の状態・並行状態・ガード条件",
    source: `@startuml
title 音楽プレーヤー
[*] --> 停止中
停止中 --> 再生系 : 再生
state 再生系 {
  [*] --> 再生中
  再生中 --> 一時停止中 : 一時停止
  一時停止中 --> 再生中 : 再開
  --
  [*] --> 通常
  通常 --> シャッフル : シャッフルON
  シャッフル --> 通常 : シャッフルOFF
}
再生系 --> 停止中 : 停止
再生系 --> 停止中 : 最後の曲が終了 [リピートOFF]
停止中 --> [*] : 電源OFF
@enduml
`,
  },
  {
    id: "usecase-detail",
    type: "usecase",
    label: "ユースケース図 (include / extend)",
    description: "汎化・include・extend の関係",
    source: `@startuml
left to right direction
actor 会員
actor ゲスト
ゲスト <|-- 会員
rectangle "オンライン書店" {
  usecase "書籍を検索" as 検索
  usecase "書籍を購入" as 購入
  usecase "ログイン" as ログイン
  usecase "クーポンを使う" as クーポン
}
ゲスト --> 検索
会員 --> 購入
購入 .> ログイン : <<include>>
クーポン .> 購入 : <<extend>>
@enduml
`,
  },
  {
    id: "c4",
    type: "component",
    label: "C4 コンテキスト図",
    description: "C4 モデル (PlantUML 標準ライブラリ同梱)",
    source: `@startuml
!include <C4/C4_Context>
title 図書館システム - システムコンテキスト
Person(利用者, "利用者", "本を探して借りる")
Person(司書, "司書", "蔵書と貸出を管理する")
System(図書館, "図書館システム", "蔵書検索・予約・貸出管理")
System_Ext(メール, "メール配信サービス", "通知メールを送る")
Rel(利用者, 図書館, "検索・予約する", "HTTPS")
Rel(司書, 図書館, "蔵書を管理する")
Rel(図書館, メール, "返却期限を通知する", "SMTP")
@enduml
`,
  },
  {
    id: "archimate",
    type: "component",
    label: "ArchiMate",
    description: "ビジネス・アプリケーション・技術レイヤー",
    source: `@startuml
!include <archimate/Archimate>
title 受注業務
Business_Actor(顧客, "顧客")
Business_Process(受注, "受注プロセス")
Application_Component(受注システム, "受注システム")
Technology_Node(サーバ, "アプリケーションサーバ")
Rel_Triggering(顧客, 受注, "注文")
Rel_Serving(受注システム, 受注, "支援")
Rel_Realization(サーバ, 受注システム, "稼働")
@enduml
`,
  },
  {
    id: "deployment-cloud",
    type: "deployment",
    label: "配置図 (クラウド構成)",
    description: "ノード・コンテナ・データベースの構成",
    source: `@startuml
title Web サービス構成
actor 利用者
cloud "CDN" as cdn
node "ロードバランサ" as lb
node "アプリケーション" {
  node "コンテナ1" as app1
  node "コンテナ2" as app2
}
database "RDB (Primary)" as db1
database "RDB (Replica)" as db2
storage "オブジェクトストレージ" as s3

利用者 --> cdn
cdn --> lb
lb --> app1
lb --> app2
app1 --> db1
app2 --> db1
db1 ..> db2 : レプリケーション
app1 --> s3
app2 --> s3
@enduml
`,
  },
  {
    id: "system-config",
    type: "deployment",
    label: "システム構成図",
    description: "利用者・サーバ・外部サービスと通信経路（枠・開発範囲・色分けした線・凡例）",
    source: `@startuml
title システム構成図
left to right direction
skinparam roundCorner 12
skinparam defaultTextAlignment center

rectangle "利用者" as Users #FFF2CC;line:D6B656 {
  actor "PC\\n（ブラウザ）" as PC
  actor "スマートフォン\\n（アプリ）" as Phone
}
cloud "インターネット" as Internet
rectangle "データセンター" as DC #DAE8FC;line:6C8EBF {
  rectangle "開発範囲" as Scope #line:red;line.dashed {
    node "Webサーバ" as Web #FFFFFF
    node "APサーバ" as AP #FFFFFF
  }
  database "DBサーバ" as DB #FFFFFF
}
rectangle "メール配信サービス" as Mail #F5F5F5

PC --> Internet : HTTPS
Phone --> Internet : HTTPS
Internet --> Web : HTTPS
Web <-[#blue]-> AP : 社内LAN
AP <-[#blue]-> DB : 社内LAN
AP ..> Mail : SMTP

legend right
  <b>凡例</b>
  ──▶ インターネット通信
  <color:blue>──▶ 社内LAN</color>
  ・・▶ 外部サービス連携
  <color:red>- - - 開発範囲</color>
endlegend
@enduml
`,
  },
  {
    id: "software-config",
    type: "deployment",
    label: "ソフトウェア構成図",
    description: "サーバ上のOS・アプリ・ライブラリ・ファイルと外部とのつながり",
    source: `@startuml
title ソフトウェア構成図
skinparam roundCorner 12
skinparam defaultTextAlignment center

rectangle "APサーバ" as Server #DAE8FC;line:6C8EBF {
  rectangle "Linux（Ubuntu 24.04）" as OS #FFFFFF {
    component "業務アプリ" as App #D5E8D4
    component "共通ライブラリ" as Lib #E1D5E7
    file "設定ファイル\\n（app.yaml）" as Config #FFF2CC
    file "ログファイル" as Log #FFF2CC
  }
}
database "データベース" as DB #F5F5F5
cloud "外部API" as Api #F5F5F5

Config --> App : 読み込み
App --> Log : 書き込み
App --> Lib : 呼び出し
App <..> DB : SQL
App ..> Api : HTTPS

legend right
  <b>凡例</b>
  ──▶ 呼び出し・ファイルアクセス
  ・・▶ ネットワーク通信
  <back:#D5E8D4> アプリケーション </back>
  <back:#E1D5E7> ライブラリ </back>
  <back:#FFF2CC> ファイル </back>
endlegend
@enduml
`,
  },
  {
    id: "timing-signal",
    type: "timing",
    label: "タイミング図 (信号)",
    description: "クロック・2値信号・メッセージ",
    source: `@startuml
clock "クロック" as clk with period 10
binary "有効" as en
concise "データ" as data
robust "状態" as st

@0
en is low
data is 待機
st is 待機

@10
en is high
data is "0x1A"
st is 受信中

@30
data is "0x2B"

@50
en is low
data is 待機
st is 待機
st -> data : 完了通知
@enduml
`,
  },
  {
    id: "chronology",
    type: "chronology",
    label: "年表",
    description: "出来事を時系列で並べる",
    source: `@startchronology
[企画開始] happens on 2026-04-01 09:00:00
[要件定義] happens on 2026-05-15 09:00:00
[ベータ版リリース] happens on 2026-09-01 09:00:00
[正式リリース] happens on 2026-12-01 09:00:00
@endchronology
`,
  },
  {
    id: "mindmap-styled",
    type: "mindmap",
    label: "マインドマップ (色付き)",
    description: "ノードごとの色・左右の配置",
    source: `@startmindmap
<style>
mindmapDiagram {
  .green { BackgroundColor #C8E6C9 }
  .blue { BackgroundColor #BBDEFB }
  .orange { BackgroundColor #FFE0B2 }
}
</style>
* 新サービス企画
** 顧客 <<green>>
*** 20代社会人
*** 学生
** 価値 <<blue>>
*** 時間の節約
*** 手軽さ
left side
** 課題 <<orange>>
*** 競合が多い
*** 認知度
** 収益 <<orange>>
*** サブスクリプション
@endmindmap
`,
  },
  {
    id: "regex",
    type: "regex",
    label: "正規表現",
    description: "正規表現を図で説明",
    source: `@startregex
title メールアドレス (簡易)
[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}
@endregex
`,
  },
  {
    id: "salt-form",
    type: "salt",
    label: "ワイヤーフレーム (設定画面)",
    description: "タブ・ツリー・チェックボックス",
    source: `@startsalt
{+
  {/ <b>一般 | 表示 | 詳細 }
  {
    ユーザー名 | "taro          "
    言語       | ^日本語^
    [X] 起動時に更新を確認
    [ ] 匿名の利用統計を送信
    (X) ライト  | () ダーク
  }
  --
  { [キャンセル] | [保存] }
}
@endsalt
`,
  },
];

export type TemplateCategory = "uml" | "architecture" | "planning" | "other";

export const TEMPLATE_CATEGORIES: TemplateCategory[] = ["uml", "architecture", "planning", "other"];

/** Message key of each category's heading. */
export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, MessageKey> = {
  uml: "templateCategory.uml",
  architecture: "templateCategory.architecture",
  planning: "templateCategory.planning",
  other: "templateCategory.other",
};

export function templateCategory(t: Template): TemplateCategory {
  if (["class", "sequence", "object", "usecase", "activity", "state", "timing"].includes(t.type)) return "uml";
  if (["component", "deployment", "er", "json", "yaml", "nwdiag"].includes(t.type)) return "architecture";
  if (["mindmap", "wbs", "gantt", "chronology"].includes(t.type)) return "planning";
  return "other";
}

const TYPE_ORDER: DiagramType[] = [
  "class", "object", "sequence", "usecase", "activity", "state", "timing",
  "component", "deployment", "er", "json", "yaml", "nwdiag",
  "mindmap", "wbs", "gantt", "chronology", "salt", "ebnf", "regex", "other",
];

/** Grouped by category, then by diagram type (variants next to the basic sample). */
function sorted(list: Template[]): Template[] {
  return [...list].sort(
    (a, b) =>
      TEMPLATE_CATEGORIES.indexOf(templateCategory(a)) - TEMPLATE_CATEGORIES.indexOf(templateCategory(b)) ||
      TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
  );
}

/** Japanese samples. */
export const TEMPLATES: Template[] = sorted([...BASE_TEMPLATES, ...EXTRA_TEMPLATES]);
const TEMPLATES_EN: Template[] = sorted(EN_TEMPLATES);

/** Samples in the given (default: current UI) language. */
export function getTemplates(lang: Lang = getLang()): Template[] {
  return lang === "en" ? TEMPLATES_EN : TEMPLATES;
}
