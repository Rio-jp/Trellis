import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "../lib/i18n";

export function IconButton(props: {
  title: string;
  onClick?: () => void;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      className={`icon-btn ${props.active ? "active" : ""} ${props.className ?? ""}`}
      title={props.title}
      aria-label={props.title}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {props.children}
      {props.label && <span className="icon-btn-label">{props.label}</span>}
    </button>
  );
}

export interface MenuItem {
  label: string;
  hint?: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  separator?: boolean;
}

export function Menu(props: { button: ReactNode; title: string; items: MenuItem[]; align?: "left" | "right"; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className={`menu ${props.className ?? ""}`} ref={ref}>
      <button type="button" className={`icon-btn ${open ? "active" : ""}`} title={props.title} onClick={() => setOpen(!open)}>
        {props.button}
      </button>
      {open && (
        <div className={`menu-pop ${props.align === "right" ? "right" : ""}`} role="menu">
          {props.items.map((it, i) =>
            it.separator ? (
              <div key={i} className="menu-sep" />
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={it.disabled}
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
              >
                {it.icon && <span className="menu-icon">{it.icon}</span>}
                <span className="menu-label">{it.label}</span>
                {it.hint && <span className="menu-hint">{it.hint}</span>}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/** Text input that commits on Enter / blur instead of every keystroke. */
export function CommitInput(props: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
  /** Focus once (e.g. right after the element was added); `onAutoFocused` acknowledges it. */
  autoFocus?: boolean;
  onAutoFocused?: () => void;
  multiline?: boolean;
  mono?: boolean;
}) {
  const [draft, setDraft] = useState(props.value);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => setDraft(props.value), [props.value]);
  const { autoFocus, onAutoFocused } = props;
  useEffect(() => {
    if (!autoFocus) return;
    const el = ref.current;
    el?.focus();
    // Select on the next frame: when the field is reused for another element (e.g. a class was
    // added while another one was selected) its new value is rendered after this effect runs,
    // and replacing the value would drop a selection made now.
    requestAnimationFrame(() => el?.select());
    onAutoFocused?.();
  }, [autoFocus, onAutoFocused]);
  const commit = () => {
    if (draft !== props.value) props.onCommit(draft);
  };
  const common = {
    ref,
    value: draft,
    placeholder: props.placeholder,
    className: `input ${props.mono ? "mono" : ""} ${props.className ?? ""}`,
    onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: commit,
    onKeyDown: (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Enter" && (!props.multiline || e.ctrlKey)) {
        e.preventDefault();
        commit();
      } else if (e.key === "Escape") {
        setDraft(props.value);
        (e.target as HTMLElement).blur();
      }
    },
    spellCheck: false,
  };
  return props.multiline ? <textarea rows={3} {...common} /> : <input type="text" {...common} />;
}

export function Field(props: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">
        {props.label}
        {props.hint && <span className="field-hint">{props.hint}</span>}
      </span>
      {props.children}
    </label>
  );
}

export function Select(props: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }> }) {
  const known = props.options.some((o) => o.value === props.value);
  return (
    <select className="input" value={props.value} onChange={(e) => props.onChange(e.target.value)}>
      {!known && <option value={props.value}>{props.value}</option>}
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="toggle-track">
        <span className="toggle-thumb" />
      </span>
      <span>{props.label}</span>
    </label>
  );
}

const SWATCHES = [
  "", "#FFFFFF", "#F5F5F5", "#FFF4CC", "#FFE0B2", "#FFCDD2", "#F8BBD0", "#E1BEE7",
  "#D1C4E9", "#C5CAE9", "#BBDEFB", "#B2EBF2", "#B2DFDB", "#C8E6C9", "#DCEDC8", "#F0F4C3",
];

function toHex(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : "#ffffff";
}

export function ColorField(props: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  return (
    <div className="color-field">
      <div className="swatches">
        {SWATCHES.map((c) => (
          <button
            key={c || "none"}
            type="button"
            className={`swatch ${props.value.toLowerCase() === c.toLowerCase() ? "active" : ""} ${c ? "" : "none"}`}
            style={c ? { background: c } : undefined}
            title={c || t("color.none")}
            onClick={() => props.onChange(c)}
          />
        ))}
      </div>
      <div className="color-row">
        <input type="color" className="color-picker" value={toHex(props.value)} onChange={(e) => props.onChange(e.target.value.toUpperCase())} />
        <CommitInput value={props.value} onCommit={(v) => props.onChange(v.trim())} placeholder={t("color.placeholder")} mono />
      </div>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
