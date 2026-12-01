import type { Block } from "./blocks";
import { localized } from "../i18n";

export type DiagramType =
  | "sequence"
  | "class"
  | "object"
  | "usecase"
  | "activity"
  | "component"
  | "deployment"
  | "state"
  | "timing"
  | "er"
  | "mindmap"
  | "wbs"
  | "gantt"
  | "json"
  | "yaml"
  | "salt"
  | "nwdiag"
  | "chronology"
  | "ebnf"
  | "regex"
  | "math"
  | "other";

export const DIAGRAM_LABELS: Readonly<Record<DiagramType, string>> = localized({
  sequence: "diagram.sequence",
  class: "diagram.class",
  object: "diagram.object",
  usecase: "diagram.usecase",
  activity: "diagram.activity",
  component: "diagram.component",
  deployment: "diagram.deployment",
  state: "diagram.state",
  timing: "diagram.timing",
  er: "diagram.er",
  mindmap: "diagram.mindmap",
  wbs: "diagram.wbs",
  gantt: "diagram.gantt",
  json: "diagram.json",
  yaml: "diagram.yaml",
  salt: "diagram.salt",
  nwdiag: "diagram.nwdiag",
  chronology: "diagram.chronology",
  ebnf: "diagram.ebnf",
  regex: "diagram.regex",
  math: "diagram.math",
  other: "diagram.other",
});

/** Diagram types that support direct (visual) editing of their structure. */
export const VISUAL_TYPES: DiagramType[] = ["class", "object", "sequence", "deployment"];

const BLOCK_KINDS: Record<string, DiagramType> = {
  mindmap: "mindmap",
  wbs: "wbs",
  gantt: "gantt",
  json: "json",
  yaml: "yaml",
  salt: "salt",
  nwdiag: "nwdiag",
  chronology: "chronology",
  ebnf: "ebnf",
  regex: "regex",
  math: "math",
  latex: "math",
  chen: "er",
};

type Rule = [DiagramType, RegExp, number];

const RULES: Rule[] = [
  ["sequence", /^(participant|boundary|control|collections|queue)\b/i, 3],
  ["sequence", /^(autonumber|activate|deactivate|destroy|return\b|ref over|alt\b|else\b|loop\b|opt\b|par\b|break\b|critical\b|group\b|newpage|hide footbox|box\b|\.\.\.|\|\|\|)/i, 2],
  ["sequence", /^("[^"]+"|[\p{L}\p{N}_.$]+|\[|\?)\s*[ox]?(<<?|\\\\?|\/\/?)?-(\[[^\]]*\])?-?(>>?|\\\\?|\/\/?)[ox]?\s*("[^"]+"|[\p{L}\p{N}_.$]+|\]|\?)\s*(\+\+|--|\*\*|!!)?\s*(:.*)?$/u, 1],
  ["class", /^(abstract\s+class|abstract|class|interface|enum|annotation|struct|record|protocol|exception|metaclass|dataclass)\s/i, 4],
  ["class", /^[\p{L}\p{N}_.$"]+\s*("[^"]*"\s*)?(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o)/u, 2],
  ["object", /^(object|map)\s/i, 4],
  ["object", /^json\s/i, 2],
  ["usecase", /^(usecase\b|\([^)]+\)|:[^:]+:\s*(as\b|-|<|$))/i, 2],
  ["usecase", /^actor\b/i, 1],
  ["activity", /^(start|stop|end|endif|endwhile|fork|end fork|repeat|detach|kill)\s*$/i, 3],
  ["activity", /^(:.*;?|if\s*\(.*\)\s*then|while\s*\(|elseif\s*\(|partition\b|swimlane|\|[^|]+\|)/i, 3],
  ["component", /^(component|interface|port|portin|portout|\[[^\]]+\])/i, 2],
  ["deployment", /^(node|artifact|cloud|database|storage|frame|folder|file|card|stack|agent|queue)\b/i, 2],
  // Boxes and components also appear in use case / component diagrams: they only tip the balance.
  ["deployment", /^(rectangle|component)\b/i, 1],
  ["state", /^(state\b|\[\*\])/i, 3],
  ["timing", /^(robust|concise|clock|binary|analog)\b/i, 4],
  ["timing", /^@[+\d]/, 2],
  ["er", /^entity\b/i, 2],
];

export function detectDiagramType(block: Block): DiagramType {
  const mapped = BLOCK_KINDS[block.kind];
  if (mapped) return mapped;
  if (block.kind !== "uml") return "other";

  const score = new Map<DiagramType, number>();
  const lines = block.text.split("\n");
  let inComment = false;
  for (const raw of lines) {
    const t = raw.trim();
    if (inComment) {
      if (t.includes("'/")) inComment = false;
      continue;
    }
    if (t.startsWith("/'")) {
      inComment = !t.includes("'/");
      continue;
    }
    if (!t || t.startsWith("'") || t.startsWith("@") || t.startsWith("!") || /^(skinparam|title|hide|show|scale)\b/i.test(t)) continue;
    for (const [type, re, w] of RULES) {
      if (re.test(t)) score.set(type, (score.get(type) ?? 0) + w);
    }
  }
  // `entity` with braces is an ER entity; with class keywords around, treat as class.
  if ((score.get("er") ?? 0) > 0 && (score.get("class") ?? 0) > 0) {
    score.set("class", (score.get("class") ?? 0) + (score.get("er") ?? 0));
    score.delete("er");
  }
  let best: DiagramType = "other";
  let bestScore = 0;
  for (const [type, s] of score) {
    if (s > bestScore) {
      best = type;
      bestScore = s;
    }
  }
  return best;
}
