export const mermaidTemplates = {
  flowchart: `flowchart LR
  A[Paste anything] --> B{Detector}
  B -->|JSON| C[JSON Formatter]
  B -->|JWT| D[JWT Decoder]
  B -->|Mermaid| E[Mermaid Editor]
  C --> F((Done))
  D --> F
  E --> F`,
  sequence: `sequenceDiagram
  autonumber
  participant B as Browser
  participant A as API
  participant D as Database
  B->>A: POST /login
  A->>D: SELECT user
  D-->>A: user row
  A-->>B: 200 OK + JWT
  Note over B,A: The token is stored in memory`,
  class: `classDiagram
  class Tool {
    +string id
    +boolean sensitive
    +load() Component
  }
  class Detector {
    +detect(input) Detection
  }
  Tool <|-- JsonFormatter
  Tool <|-- JwtDecoder
  Detector ..> Tool : opens`,
  state: `stateDiagram-v2
  [*] --> Idle
  Idle --> Typing : keypress
  Typing --> Processing : debounce
  Processing --> Valid
  Processing --> Error
  Error --> Typing : fix
  Valid --> [*]`,
  er: `erDiagram
  USER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_ITEM : contains
  PRODUCT ||--o{ ORDER_ITEM : "is in"
  USER {
    int id PK
    string email
  }
  ORDER {
    int id PK
    int user_id FK
    date created_at
  }`,
  gantt: `gantt
  title Release plan
  dateFormat YYYY-MM-DD
  axisFormat %d-%m-%Y
  section Base
  Layout and i18n     :done, a1, 2026-01-05, 10d
  Shared components   :active, a2, after a1, 7d
  section Tools
  Reference tools     :a3, after a2, 10d
  Remaining tools     :a4, after a3, 30d`,
  pie: `pie title Bytes sent to our servers
  "Your data" : 0
  "Static assets" : 100`,
  mindmap: `mindmap
  root((kitforweb))
    JSON
      Formatter
      Diff
    Tokens
      JWT
      Base64
    CSS
      clamp
      Colors`,
  timeline: `timeline
  title History of the web
  section Beginnings
    1991 : First website
    1995 : JavaScript : PHP
    1996 : CSS
  section Modern web
    2008 : Chrome
    2014 : HTML5
    2017 : CSS Grid`,
  journey: `journey
  title Buying online
  section Search
    Open the shop: 5: Customer
    Find the product: 3: Customer
  section Pay
    Fill in the form: 2: Customer
    Confirm payment: 4: Customer, Bank
  section Receive
    Delivery: 5: Customer, Carrier`,
  quadrant: `quadrantChart
  title Priorities
  x-axis Low effort --> High effort
  y-axis Low impact --> High impact
  quadrant-1 Plan
  quadrant-2 Do now
  quadrant-3 Maybe
  quadrant-4 Drop
  Dark theme: [0.3, 0.8]
  Rewrite: [0.9, 0.6]
  New icon: [0.2, 0.2]
  Own CMS: [0.85, 0.2]`,
  xychart: `xychart-beta
  title "Visits per month"
  x-axis [Jan, Feb, Mar, Apr, May, Jun]
  y-axis "Visits" 0 --> 6000
  bar [1200, 1800, 2500, 3100, 4200, 5600]
  line [1200, 1800, 2500, 3100, 4200, 5600]`,
  git: `gitGraph
  commit id: "init"
  branch develop
  commit id: "api"
  branch feature
  commit id: "login"
  checkout develop
  merge feature
  checkout main
  merge develop tag: "v1.0"
  commit id: "docs"`,
} as const;

export type MermaidTemplate = keyof typeof mermaidTemplates;

/** The diagram type each template shows, by the keyword its code starts with. */
const keywords: [RegExp, MermaidTemplate][] = [
  [/^(flowchart|graph)\b/, "flowchart"],
  [/^sequenceDiagram\b/, "sequence"],
  [/^classDiagram\b/, "class"],
  [/^stateDiagram\b/, "state"],
  [/^erDiagram\b/, "er"],
  [/^gantt\b/, "gantt"],
  [/^pie\b/, "pie"],
  [/^mindmap\b/, "mindmap"],
  [/^timeline\b/, "timeline"],
  [/^journey\b/, "journey"],
  [/^quadrantChart\b/, "quadrant"],
  [/^xychart\b/, "xychart"],
  [/^gitGraph\b/, "git"],
];

/** The template of the same type as a diagram, or null when it is empty or there is none. */
export function templateOf(code: string): MermaidTemplate | null {
  // Front matter and %% comments or directives can go before the keyword
  const start = code
    .replace(/^\s*---\r?\n[\s\S]*?\r?\n---[^\S\n]*\r?\n/, "")
    .replace(/^(\s*%%.*(\r?\n|$))+/, "")
    .trimStart();
  return keywords.find(([re]) => re.test(start))?.[1] ?? null;
}
