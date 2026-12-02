import type { RelationType } from "../lib/plantuml/classEdits";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.4 } as const;

export function ShapeGlyph({ kind }: { kind: string }) {
  const letter: Record<string, string> = { class: "C", abstract: "A", interface: "I", enum: "E", annotation: "@", entity: "E", struct: "S", record: "R", exception: "X" };
  switch (kind) {
    case "actor":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <circle cx="11" cy="5" r="3" />
          <path d="M11 8v7M5 11h12M11 15l-4 5M11 15l4 5" />
        </svg>
      );
    case "database":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <ellipse cx="11" cy="5" rx="7" ry="2.5" />
          <path d="M4 5v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V5" />
        </svg>
      );
    case "boundary":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <path d="M3 5v12M3 11h4" />
          <circle cx="13" cy="11" r="6" />
        </svg>
      );
    case "control":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <circle cx="11" cy="12" r="6.5" />
          <path d="M9 3l3 2.5L9 8" />
        </svg>
      );
    case "collections":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="6" y="4" width="13" height="10" />
          <rect x="3" y="7" width="13" height="10" fill="var(--panel)" />
        </svg>
      );
    case "queue":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <path d="M5 6h12a2.5 5 0 0 1 0 10H5a2.5 5 0 0 1 0-10z" />
          <path d="M17 6a2.5 5 0 0 0 0 10" />
        </svg>
      );
    case "participant":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="6" width="16" height="9" rx="1.5" />
          <path d="M11 15v5" strokeDasharray="2 2" />
        </svg>
      );
    case "object":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="4" width="16" height="14" rx="1" />
          <path d="M3 9h16M7 7h8" />
        </svg>
      );
    case "map":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="4" width="16" height="14" rx="1" />
          <path d="M3 9h16M3 13.5h16M10 9v9" />
        </svg>
      );
    case "node":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <path d="M3 8l4-4h12v10l-4 4H3z" />
          <path d="M3 8h12v10M15 8l4-4" />
        </svg>
      );
    case "component":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="5" y="4" width="14" height="14" rx="1" />
          <rect x="3" y="7" width="4" height="2.5" fill="var(--panel)" />
          <rect x="3" y="12.5" width="4" height="2.5" fill="var(--panel)" />
        </svg>
      );
    case "file":
    case "artifact":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <path d="M5 3h8l4 4v12H5z" />
          <path d="M13 3v4h4" />
        </svg>
      );
    case "cloud":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <path d="M6.5 17a3.5 3.5 0 0 1-.4-7A5 5 0 0 1 15.8 9a4 4 0 0 1 .2 8z" />
        </svg>
      );
    case "storage":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="5" width="16" height="12" rx="5" />
        </svg>
      );
    case "package":
    case "namespace":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <path d="M3 8V4h7v4" />
          <rect x="3" y="8" width="16" height="10" />
        </svg>
      );
    case "folder":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <path d="M3 6h6l1.5 2H19v10H3z" />
        </svg>
      );
    case "frame":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="4" width="16" height="14" />
          <path d="M3 8h6l1-2V4" />
        </svg>
      );
    case "rectangle":
    case "card":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="5" width="16" height="12" rx={kind === "card" ? 3 : 1.5} />
        </svg>
      );
    case "entity":
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="4" width="16" height="14" rx="1" />
          <path d="M3 9h16" />
          <circle cx="7" cy="6.5" r="1" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
          <rect x="3" y="3" width="16" height="16" rx="1.5" strokeDasharray={kind === "interface" ? "3 2" : undefined} />
          <path d="M3 9h16M3 14h16" />
          <text x="11" y="7.6" fontSize="5" textAnchor="middle" fill="currentColor" stroke="none" fontStyle={kind === "abstract" ? "italic" : undefined}>
            {letter[kind] ?? "C"}
          </text>
        </svg>
      );
  }
}

/** A relation drawn as PlantUML draws it (line style and heads). `w`: width of the glyph. */
export function RelationGlyph({ type, w = 22 }: { type: RelationType; w?: number }) {
  const dashed = type === "realization" || type === "dependency" || type === "bidirectionalDotted";
  const both = type === "bidirectional" || type === "bidirectionalDotted";
  const R = w - 3;
  const diamond = type === "aggregation" || type === "composition";
  const x0 = diamond ? 9 : both ? 4 : 3;
  const x1 = type === "inheritance" || type === "realization" ? R - 5 : both ? R - 1 : R;
  const line = <path d={`M${x0} 11H${x1}`} strokeDasharray={dashed ? "2.5 2" : undefined} />;
  let head: React.ReactNode = null;
  switch (type) {
    case "bidirectional":
    case "bidirectionalDotted":
      head = <path d={`M${R - 4} 7l4 4-4 4M7 7l-4 4 4 4`} />;
      break;
    case "directed":
    case "dependency":
      head = <path d={`M${R - 4} 7l4 4-4 4`} />;
      break;
    case "inheritance":
    case "realization":
      head = <path d={`M${R - 5} 7l5 4-5 4z`} fill="var(--panel)" />;
      break;
    case "aggregation":
      head = <path d="M3 11l3-3 3 3-3 3z" fill="var(--panel)" />;
      break;
    case "composition":
      head = <path d="M3 11l3-3 3 3-3 3z" fill="currentColor" />;
      break;
  }
  return (
    <svg width={w} height="22" viewBox={`0 0 ${w} 22`} {...S}>
      {line}
      {head}
    </svg>
  );
}

/** A sequence message arrow (`->`, `->>`, `-->`, `-->>`, `->x`, `<->`) as it is drawn. */
export function MessageGlyph({ arrow, w = 44 }: { arrow: string; w?: number }) {
  const a = arrow.replace(/\[[^\]]*\]/g, "");
  const dashed = /--/.test(a);
  const R = w - 3;
  const left = a.startsWith("<");
  const open = />>/.test(a);
  const lost = /x$/.test(a);
  const right = />/.test(a);
  const filledHead = (x: number, dir: 1 | -1) => <path d={`M${x} 11l${-6 * dir} -3.5v7z`} fill="currentColor" />;
  return (
    <svg width={w} height="22" viewBox={`0 0 ${w} 22`} {...S}>
      <path d={`M${left ? 5 : 3} 11H${lost ? R - 6 : right && !open ? R - 4 : R}`} strokeDasharray={dashed ? "3 2.5" : undefined} />
      {right && (open ? <path d={`M${R - 6} 7.5l6 3.5-6 3.5`} /> : filledHead(R, 1))}
      {lost && <path d={`M${R - 6} 7.5l6 7M${R} 7.5l-6 7`} />}
      {left && filledHead(3, -1)}
    </svg>
  );
}

/** A border sample (solid / dashed / dotted / bold). */
export function BorderGlyph({ style }: { style: string }) {
  const dash = style === "dashed" ? "4 2.5" : style === "dotted" ? "1 2" : undefined;
  return (
    <svg width="30" height="22" viewBox="0 0 30 22" {...S} strokeWidth={style === "bold" ? 2.6 : 1.4}>
      <rect x="3" y="4" width="24" height="14" rx="1.5" strokeDasharray={dash} />
    </svg>
  );
}

/** What an activation mark does on the lifelines: `++` starts a bar, `--` ends one, `**` creates, `!!` destroys. */
export function ActivationGlyph({ value }: { value: string }) {
  const lifeline = (x: number, y0 = 2, y1 = 20) => <path d={`M${x} ${y0}V${y1}`} strokeDasharray="2 2" strokeWidth={1} />;
  const arrow = <path d="M8 11H29m-4-3l4 3-4 3" />;
  switch (value) {
    case "++":
      return (
        <svg width="40" height="22" viewBox="0 0 40 22" {...S}>
          {lifeline(6)}
          {lifeline(33, 2, 11)}
          {arrow}
          <rect x="30.5" y="11" width="5" height="9" fill="var(--accent-soft)" />
        </svg>
      );
    case "--":
      return (
        <svg width="40" height="22" viewBox="0 0 40 22" {...S}>
          <rect x="3.5" y="2" width="5" height="9" fill="var(--accent-soft)" />
          {lifeline(6, 11, 20)}
          {lifeline(33)}
          {arrow}
        </svg>
      );
    case "**":
      return (
        <svg width="40" height="22" viewBox="0 0 40 22" {...S}>
          {lifeline(6)}
          <path d="M8 11H22m-4-3l4 3-4 3" />
          <rect x="23" y="6" width="14" height="10" rx="1" />
          {lifeline(30, 16, 21)}
        </svg>
      );
    case "!!":
      return (
        <svg width="40" height="22" viewBox="0 0 40 22" {...S}>
          {lifeline(6)}
          {lifeline(33, 2, 11)}
          {arrow}
          <path d="M29 7l8 8M37 7l-8 8" strokeWidth={1.8} />
        </svg>
      );
    default:
      return (
        <svg width="40" height="22" viewBox="0 0 40 22" {...S}>
          {lifeline(6)}
          {lifeline(33)}
          {arrow}
        </svg>
      );
  }
}
