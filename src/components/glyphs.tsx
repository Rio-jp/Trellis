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

export function RelationGlyph({ type }: { type: RelationType }) {
  const dashed = type === "realization" || type === "dependency" || type === "bidirectionalDotted";
  const both = type === "bidirectional" || type === "bidirectionalDotted";
  const line = <path d={both ? "M4 11H18" : "M3 11H17"} strokeDasharray={dashed ? "2.5 2" : undefined} />;
  let head: React.ReactNode = null;
  switch (type) {
    case "bidirectional":
    case "bidirectionalDotted":
      head = <path d="M15 7l4 4-4 4M7 7l-4 4 4 4" />;
      break;
    case "directed":
    case "dependency":
      head = <path d="M15 7l4 4-4 4" />;
      break;
    case "inheritance":
    case "realization":
      head = <path d="M15 7l5 4-5 4z" fill="var(--panel)" />;
      break;
    case "aggregation":
      head = <path d="M3 11l3-3 3 3-3 3z" fill="var(--panel)" />;
      break;
    case "composition":
      head = <path d="M3 11l3-3 3 3-3 3z" fill="currentColor" />;
      break;
  }
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" {...S}>
      {line}
      {head}
    </svg>
  );
}
