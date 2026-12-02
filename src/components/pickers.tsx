import type { ReactNode } from "react";
import { DIRECTION_LABELS, type Direction } from "../lib/plantuml/classEdits";
import { t } from "../lib/i18n";

/** A titled group of fields in the inspector ("Basics", "Line", "Look", "Layout", ...). */
export function Section(props: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="insp-section">
      <div className="insp-section-title">
        {props.title}
        {props.hint && <span className="insp-section-hint">{props.hint}</span>}
      </div>
      {props.children}
    </section>
  );
}

/** Like `Field`, but a `div` (a `label` would forward clicks to its first button). */
export function FieldGroup(props: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="field" role="group" aria-label={props.label}>
      <span className="field-label">
        {props.label}
        {props.hint && <span className="field-hint">{props.hint}</span>}
      </span>
      {props.children}
    </div>
  );
}

export interface Choice {
  value: string;
  label: string;
  glyph: ReactNode;
  /** Longer explanation (tooltip). */
  title?: string;
  disabled?: boolean;
}

/** Choices shown as what they look like (a drawn line, a shape) with a short name. */
export function ChoiceGrid(props: { value: string; options: Choice[]; onChange: (v: string) => void; label: string; /** Fixed number of columns (default: as many as fit). */ cols?: number }) {
  return (
    <div className="choice-grid" style={props.cols ? { gridTemplateColumns: `repeat(${props.cols}, 1fr)` } : undefined} role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            className={`choice ${on ? "active" : ""}`}
            data-value={o.value}
            title={o.title ?? o.label}
            disabled={o.disabled && !on}
            onClick={() => !on && props.onChange(o.value)}
          >
            <span className="choice-glyph">{o.glyph}</span>
            <span className="choice-label">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const PAD: Array<{ d: Direction; area: string; arrow: string }> = [
  { d: "up", area: "up", arrow: "↑" },
  { d: "left", area: "left", arrow: "←" },
  { d: "", area: "mid", arrow: "" },
  { d: "right", area: "right", arrow: "→" },
  { d: "down", area: "down", arrow: "↓" },
];

/** Where the target of a line is placed: a cross of four arrows with "auto" in the middle. */
export function DirectionPad(props: { value: Direction; onChange: (d: Direction) => void }) {
  return (
    <div className="direction-pad" role="radiogroup" aria-label={t("insp.direction")}>
      {PAD.map((p) => {
        const on = p.d === props.value;
        return (
          <button
            key={p.area}
            type="button"
            role="radio"
            aria-checked={on}
            className={`pad-btn ${p.area} ${on ? "active" : ""}`}
            data-value={p.d}
            title={DIRECTION_LABELS[p.d]}
            onClick={() => !on && props.onChange(p.d)}
          >
            {p.arrow || t("direction.auto")}
          </button>
        );
      })}
    </div>
  );
}
