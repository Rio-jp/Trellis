import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "../lib/i18n";

export type MenuEntry =
  | { kind: "item"; label: string; hint?: string; icon?: React.ReactNode; danger?: boolean; checked?: boolean; onSelect: () => void }
  | { kind: "header"; label: string }
  | { kind: "separator" }
  | { kind: "swatches"; label: string; onPick: (color: string) => void };

const SWATCHES = ["", "#FFFFFF", "#FFF4CC", "#FFE0B2", "#FFCDD2", "#F8BBD0", "#E1BEE7", "#C5CAE9", "#BBDEFB", "#B2EBF2", "#C8E6C9", "#DCEDC8"];

/** Floating context menu positioned at the pointer, clamped to the window. */
export function ContextMenu(props: { x: number; y: number; entries: MenuEntry[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: props.x, y: props.y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      x: Math.min(props.x, window.innerWidth - r.width - 8),
      y: Math.min(props.y, window.innerHeight - r.height - 8),
    });
  }, [props.x, props.y]);

  useEffect(() => {
    const close = (e: Event) => {
      if (e.type === "keydown" && (e as KeyboardEvent).key !== "Escape") return;
      if (e.type === "pointerdown" && ref.current?.contains(e.target as Node)) return;
      props.onClose();
    };
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", close, true);
    window.addEventListener("wheel", close, true);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", close, true);
      window.removeEventListener("wheel", close, true);
      window.removeEventListener("blur", close);
    };
  }, [props]);

  const run = (fn: () => void) => {
    props.onClose();
    fn();
  };

  return (
    <div className="context-menu" ref={ref} style={{ left: pos.x, top: pos.y }} role="menu" onContextMenu={(e) => e.preventDefault()}>
      {props.entries.map((e, i) => {
        switch (e.kind) {
          case "separator":
            return <div key={i} className="menu-sep" />;
          case "header":
            return (
              <div key={i} className="context-header">
                {e.label}
              </div>
            );
          case "swatches":
            return (
              <div key={i} className="context-swatches">
                <span className="context-header">{e.label}</span>
                <div className="context-swatch-row">
                  {SWATCHES.map((c) => (
                    <button
                      key={c || "none"}
                      className={`swatch ${c ? "" : "none"}`}
                      style={c ? { background: c } : undefined}
                      title={c || t("color.none")}
                      onClick={() => run(() => e.onPick(c))}
                    />
                  ))}
                </div>
              </div>
            );
          default:
            return (
              <button key={i} role="menuitem" className={`menu-item ${e.danger ? "danger" : ""}`} onClick={() => run(e.onSelect)}>
                <span className="menu-icon">{e.checked ? "✓" : e.icon}</span>
                <span className="menu-label">{e.label}</span>
                {e.hint && <span className="menu-hint">{e.hint}</span>}
              </button>
            );
        }
      })}
    </div>
  );
}
