import type { Template } from "./templates";

/** English versions of the samples in templates.ts (same ids, types and structure). */
export const EN_TEMPLATES: Template[] = [
  {
    id: "class",
    type: "class",
    label: "Class diagram",
    description: "Classes, interfaces and their relationships",
    source: `@startuml
title Library System
hide empty members

abstract class Item {
  +title : String
  +isAvailable() : bool
}
class Book {
  +ISBN : String
}
class Magazine {
  +issueNumber : int
}
interface Lendable {
  +lendTo(member)
}
class Member {
  +memberId : int
  +name : String
}

Item <|-- Book
Item <|-- Magazine
Book ..|> Lendable
Member "1" o-- "0..*" Item : borrows
@enduml
`,
  },
  {
    id: "sequence",
    type: "sequence",
    label: "Sequence diagram",
    description: "Messages exchanged between objects",
    source: `@startuml
title Login
actor User
participant "Web App" as Web
database DB

User -> Web : login(id, password)
activate Web
Web -> DB : find member
DB --> Web : member details
alt authenticated
  Web --> User : home page
else authentication failed
  Web --> User : show error
end
deactivate Web
@enduml
`,
  },
  {
    id: "object",
    type: "object",
    label: "Object diagram",
    description: "Instances and their values at a point in time",
    source: `@startuml
title Order example
object order1 {
  id = 1001
  date = "2026-11-11"
}
object customerA {
  name = "John Smith"
}
object line1 {
  product = "Notebook"
  quantity = 3
}
map Stock {
  Notebook => 120
  Pen => 45
}

customerA --> order1 : places
order1 *-- line1
line1 ..> Stock
@enduml
`,
  },
  {
    id: "usecase",
    type: "usecase",
    label: "Use case diagram",
    description: "Users and what the system does for them",
    source: `@startuml
left to right direction
actor Customer
actor Admin
rectangle "Booking System" {
  usecase "Make a booking" as UC1
  usecase "Cancel a booking" as UC2
  usecase "Manage availability" as UC3
}
Customer --> UC1
Customer --> UC2
Admin --> UC3
@enduml
`,
  },
  {
    id: "activity",
    type: "activity",
    label: "Activity diagram",
    description: "Process flow and branching",
    source: `@startuml
start
:Receive order;
if (In stock?) then (yes)
  :Ship order;
else (no)
  :Put on backorder;
endif
:Notify customer;
stop
@enduml
`,
  },
  {
    id: "component",
    type: "component",
    label: "Component diagram",
    description: "Software components and their dependencies",
    source: `@startuml
package "Frontend" {
  [Web UI] as UI
}
package "Backend" {
  [API Server] as API
  [Auth Service] as Auth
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
    label: "Deployment diagram",
    description: "Servers and nodes",
    source: `@startuml
node "WebServer" {
  artifact app.war
}
node "DBServer" {
  database PostgreSQL
}
cloud Internet
Internet --> WebServer
WebServer --> DBServer
@enduml
`,
  },
  {
    id: "state",
    type: "state",
    label: "State diagram",
    description: "States and the events that change them",
    source: `@startuml
[*] --> Idle
Idle --> Processing : start
Processing --> Done : success
Processing --> Error : failure
Error --> Idle : retry
Done --> [*]
@enduml
`,
  },
  {
    id: "timing",
    type: "timing",
    label: "Timing diagram",
    description: "How states change over time",
    source: `@startuml
robust "Web Browser" as WB
concise "User" as WU

@0
WU is Idle
WB is Idle

@100
WU is Interacting
WB is Processing

@300
WB is Idle
@enduml
`,
  },
  {
    id: "er",
    type: "er",
    label: "ER diagram",
    description: "Tables and relationships (IE notation)",
    source: `@startuml
hide circle
skinparam linetype ortho

entity Customer {
  * customer_id : number <<PK>>
  --
  name : text
  email : text
}
entity Order {
  * order_id : number <<PK>>
  --
  * customer_id : number <<FK>>
  order_date : date
}
Customer ||..o{ Order
@enduml
`,
  },
  {
    id: "mindmap",
    type: "mindmap",
    label: "Mind map",
    description: "Organize ideas",
    source: `@startmindmap
* Trellis
** Editing
*** Code
*** Preview
*** Direct editing
** Diagrams
*** Class diagram
*** Sequence diagram
left side
** Offline
** Fast
@endmindmap
`,
  },
  {
    id: "wbs",
    type: "wbs",
    label: "WBS",
    description: "Work breakdown structure",
    source: `@startwbs
* System Development
** Requirements
*** Stakeholder interviews
*** Write requirements spec
** Design
*** High-level design
*** Detailed design
** Implementation
** Testing
@endwbs
`,
  },
  {
    id: "gantt",
    type: "gantt",
    label: "Gantt chart",
    description: "Project schedule",
    source: `@startgantt
Project starts 2026-12-01
[Requirements] lasts 5 days
[Design] lasts 10 days
[Design] starts at [Requirements]'s end
[Implementation] lasts 15 days
[Implementation] starts at [Design]'s end
[Release] happens at [Implementation]'s end
@endgantt
`,
  },
  {
    id: "json",
    type: "json",
    label: "JSON",
    description: "Visualize JSON data",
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
    description: "Visualize YAML data",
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
    label: "Wireframe",
    description: "Rough screen mockup (Salt)",
    source: `@startsalt
{+
  Sign in
  User ID  | "          "
  Password | "****      "
  [Cancel] | [Sign in]
}
@endsalt
`,
  },
  {
    id: "nwdiag",
    type: "nwdiag",
    label: "Network diagram",
    description: "Network layout (nwdiag)",
    source: `@startnwdiag
nwdiag {
  network DMZ {
    address = "210.x.x.x/24"
    web01 [address = "210.x.x.1"];
  }
  network Internal {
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
    description: "Syntax diagram",
    source: `@startebnf
expr = term, { ("+" | "-"), term };
term = number | "(", expr, ")";
@endebnf
`,
  },
  {
    id: "blank",
    type: "other",
    label: "Blank diagram",
    description: "Start from scratch",
    source: `@startuml

@enduml
`,
  },
  {
    id: "class-pattern",
    type: "class",
    label: "Class diagram (design pattern)",
    description: "Observer pattern with packages, generics and a note",
    source: `@startuml
title Observer Pattern
skinparam classAttributeIconSize 0

package "notification" {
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

class TemperatureSensor {
  -temperature : double
  +measure() : void
}
class Display {
  +update(value : Double) : void
}
class Logger {
  +update(value : Double) : void
}

Subject <|-- TemperatureSensor
Observer <|.. Display
Observer <|.. Logger
Subject "1" o-- "*" Observer : observers

note right of TemperatureSensor
  Calls notify() after each reading
  to update all registered observers
end note
@enduml
`,
  },
  {
    id: "class-domain",
    type: "class",
    label: "Class diagram (domain model)",
    description: "E-commerce domain with an enum, multiplicities and colors",
    source: `@startuml
title E-commerce Domain Model
hide empty members

class Customer #E3F2FD {
  customerId
  name
  email
}
class Order #FFF3E0 {
  orderNumber
  orderedAt
  total()
}
class OrderLine #FFF3E0 {
  quantity
  subtotal()
}
class Product #E8F5E9 {
  sku
  name
  unitPrice
}
enum OrderStatus {
  RECEIVED
  SHIPPED
  COMPLETED
  CANCELLED
}

Customer "1" -- "0..*" Order : places >
Order "1" *-- "1..*" OrderLine
OrderLine "0..*" --> "1" Product
Order --> OrderStatus
@enduml
`,
  },
  {
    id: "sequence-advanced",
    type: "sequence",
    label: "Sequence diagram (advanced)",
    description: "Autonumbering, activation, loops, refs, notes, dividers and boxes",
    source: `@startuml
title Order Processing
autonumber
actor Customer
boundary UI
box "Ordering System" #EEF4FF
  control OrderService
  database InventoryDB
  queue PaymentQueue
end box

== Order ==
Customer -> UI : click Order
UI -> OrderService ++ : createOrder(product, qty)
loop for each line item
  OrderService -> InventoryDB : reserve stock
  InventoryDB --> OrderService : result
end
opt some items out of stock
  OrderService --> UI : partially unavailable
end
OrderService ->> PaymentQueue : request payment
note right : processed asynchronously
return order number

== Later ==
... a few days later ...
ref over Customer, UI : check delivery status
@enduml
`,
  },
  {
    id: "activity-swimlane",
    type: "activity",
    label: "Activity diagram (swimlanes)",
    description: "Lanes per role, parallel steps and loops",
    source: `@startuml
title Expense Claim
|Employee|
start
:Enter expenses;
repeat
  :Attach receipt;
repeat while (More receipts?) is (yes) not (no)
:Submit claim;
|Manager|
if (Approve?) then (yes)
  |Finance|
  fork
    :Process payment;
  fork again
    :Record journal entry;
  end fork
  :Notify employee;
else (no)
  |Employee|
  :Review rejection;
endif
stop
@enduml
`,
  },
  {
    id: "state-composite",
    type: "state",
    label: "State diagram (composite states)",
    description: "Nested states, concurrent regions and guards",
    source: `@startuml
title Music Player
[*] --> Stopped
Stopped --> Active : play
state Active {
  [*] --> Playing
  Playing --> Paused : pause
  Paused --> Playing : resume
  --
  [*] --> Normal
  Normal --> Shuffle : shuffle on
  Shuffle --> Normal : shuffle off
}
Active --> Stopped : stop
Active --> Stopped : last track ended [repeat off]
Stopped --> [*] : power off
@enduml
`,
  },
  {
    id: "usecase-detail",
    type: "usecase",
    label: "Use case diagram (include / extend)",
    description: "Generalization, include and extend",
    source: `@startuml
left to right direction
actor Member
actor Guest
Guest <|-- Member
rectangle "Online Bookstore" {
  usecase "Search books" as Search
  usecase "Buy books" as Buy
  usecase "Sign in" as SignIn
  usecase "Apply coupon" as Coupon
}
Guest --> Search
Member --> Buy
Buy .> SignIn : <<include>>
Coupon .> Buy : <<extend>>
@enduml
`,
  },
  {
    id: "c4",
    type: "component",
    label: "C4 context diagram",
    description: "C4 model (bundled with the PlantUML standard library)",
    source: `@startuml
!include <C4/C4_Context>
title Library System - System Context
Person(patron, "Patron", "Finds and borrows books")
Person(librarian, "Librarian", "Manages the catalog and loans")
System(library, "Library System", "Catalog search, reservations and loans")
System_Ext(mail, "Email Service", "Sends notification emails")
Rel(patron, library, "Searches and reserves", "HTTPS")
Rel(librarian, library, "Manages the catalog")
Rel(library, mail, "Sends due-date reminders", "SMTP")
@enduml
`,
  },
  {
    id: "archimate",
    type: "component",
    label: "ArchiMate",
    description: "Business, application and technology layers",
    source: `@startuml
!include <archimate/Archimate>
title Order Handling
Business_Actor(customer, "Customer")
Business_Process(orderProcess, "Order Process")
Application_Component(orderSystem, "Order System")
Technology_Node(server, "Application Server")
Rel_Triggering(customer, orderProcess, "places order")
Rel_Serving(orderSystem, orderProcess, "supports")
Rel_Realization(server, orderSystem, "hosts")
@enduml
`,
  },
  {
    id: "deployment-cloud",
    type: "deployment",
    label: "Deployment diagram (cloud)",
    description: "Nodes, containers and databases",
    source: `@startuml
title Web Service Architecture
actor User
cloud "CDN" as cdn
node "Load Balancer" as lb
node "Application" {
  node "Container 1" as app1
  node "Container 2" as app2
}
database "RDB (Primary)" as db1
database "RDB (Replica)" as db2
storage "Object Storage" as s3

User --> cdn
cdn --> lb
lb --> app1
lb --> app2
app1 --> db1
app2 --> db1
db1 ..> db2 : replication
app1 --> s3
app2 --> s3
@enduml
`,
  },
  {
    id: "system-config",
    type: "deployment",
    label: "System configuration",
    description: "Users, servers, external services and how they connect (frames, scope, colored lines, legend)",
    source: `@startuml
title System Configuration
left to right direction
skinparam roundCorner 12
skinparam defaultTextAlignment center

rectangle "Users" as Users #FFF2CC;line:D6B656 {
  actor "PC\\n(browser)" as PC
  actor "Smartphone\\n(app)" as Phone
}
cloud "Internet" as Internet
rectangle "Data Center" as DC #DAE8FC;line:6C8EBF {
  rectangle "Development scope" as Scope #line:red;line.dashed {
    node "Web Server" as Web #FFFFFF
    node "App Server" as AP #FFFFFF
  }
  database "DB Server" as DB #FFFFFF
}
rectangle "Email Service" as Mail #F5F5F5

PC --> Internet : HTTPS
Phone --> Internet : HTTPS
Internet --> Web : HTTPS
Web <-[#blue]-> AP : internal LAN
AP <-[#blue]-> DB : internal LAN
AP ..> Mail : SMTP

legend right
  <b>Legend</b>
  ──▶ Internet
  <color:blue>──▶ Internal LAN</color>
  ··▶ External service
  <color:red>- - - Development scope</color>
endlegend
@enduml
`,
  },
  {
    id: "software-config",
    type: "deployment",
    label: "Software configuration",
    description: "OS, application, libraries and files on a server, and what they connect to",
    source: `@startuml
title Software Configuration
skinparam roundCorner 12
skinparam defaultTextAlignment center

rectangle "App Server" as Server #DAE8FC;line:6C8EBF {
  rectangle "Linux (Ubuntu 24.04)" as OS #FFFFFF {
    component "Business App" as App #D5E8D4
    component "Shared Library" as Lib #E1D5E7
    file "Config file\\n(app.yaml)" as Config #FFF2CC
    file "Log file" as Log #FFF2CC
  }
}
database "Database" as DB #F5F5F5
cloud "External API" as Api #F5F5F5

Config --> App : reads
App --> Log : writes
App --> Lib : calls
App <..> DB : SQL
App ..> Api : HTTPS

legend right
  <b>Legend</b>
  ──▶ Call / file access
  ··▶ Network
  <back:#D5E8D4> Application </back>
  <back:#E1D5E7> Library </back>
  <back:#FFF2CC> File </back>
endlegend
@enduml
`,
  },
  {
    id: "timing-signal",
    type: "timing",
    label: "Timing diagram (signals)",
    description: "Clock, binary signal and messages",
    source: `@startuml
clock "Clock" as clk with period 10
binary "Enable" as en
concise "Data" as data
robust "State" as st

@0
en is low
data is Idle
st is Idle

@10
en is high
data is "0x1A"
st is Receiving

@30
data is "0x2B"

@50
en is low
data is Idle
st is Idle
st -> data : done
@enduml
`,
  },
  {
    id: "chronology",
    type: "chronology",
    label: "Timeline",
    description: "Events in chronological order",
    source: `@startchronology
[Project kickoff] happens on 2026-04-01 09:00:00
[Requirements] happens on 2026-05-15 09:00:00
[Beta release] happens on 2026-09-01 09:00:00
[General availability] happens on 2026-12-01 09:00:00
@endchronology
`,
  },
  {
    id: "mindmap-styled",
    type: "mindmap",
    label: "Mind map (colored)",
    description: "Per-node colors and left/right placement",
    source: `@startmindmap
<style>
mindmapDiagram {
  .green { BackgroundColor #C8E6C9 }
  .blue { BackgroundColor #BBDEFB }
  .orange { BackgroundColor #FFE0B2 }
}
</style>
* New Service Idea
** Customers <<green>>
*** Young professionals
*** Students
** Value <<blue>>
*** Saves time
*** Easy to use
left side
** Challenges <<orange>>
*** Crowded market
*** Low awareness
** Revenue <<orange>>
*** Subscriptions
@endmindmap
`,
  },
  {
    id: "regex",
    type: "regex",
    label: "Regex",
    description: "Explain a regular expression visually",
    source: `@startregex
title Email address (simplified)
[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}
@endregex
`,
  },
  {
    id: "salt-form",
    type: "salt",
    label: "Wireframe (settings screen)",
    description: "Tabs, tree and checkboxes",
    source: `@startsalt
{+
  {/ <b>General | View | Advanced }
  {
    Username | "taro          "
    Language | ^English^
    [X] Check for updates on startup
    [ ] Send anonymous usage statistics
    (X) Light  | () Dark
  }
  --
  { [Cancel] | [Save] }
}
@endsalt
`,
  },
];
