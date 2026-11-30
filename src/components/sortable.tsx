import { useRef, useState } from "react";

/**
 * Pointer-based drag & drop reordering (HTML5 DnD is unavailable in Tauri on
 * Windows while native file drops are enabled).
 *
 * `onMove(from, to)` receives the target index among the *other* items,
 * matching `moveMemberTo` / `moveTab` semantics.
 */
export function useSortable(opts: { axis: "x" | "y"; onMove: (from: number, to: number) => void; threshold?: number }) {
  const container = useRef<HTMLElement | null>(null);
  const [drag, setDrag] = useState<null | { from: number; over: number; offset: number }>(null);
  const state = useRef<null | { from: number; start: number; active: boolean; centers: number[]; over: number }>(null);

  const pos = (e: { clientX: number; clientY: number }) => (opts.axis === "x" ? e.clientX : e.clientY);

  const onPointerDown = (index: number) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("input, textarea, select, button:not([data-sort-handle])")) return;
    const items = Array.from(container.current?.querySelectorAll<HTMLElement>("[data-sort-index]") ?? []);
    const centers = items.map((el) => {
      const r = el.getBoundingClientRect();
      return opts.axis === "x" ? r.left + r.width / 2 : r.top + r.height / 2;
    });
    state.current = { from: index, start: pos(e), active: false, centers, over: index };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = state.current;
    if (!s) return;
    const delta = pos(e) - s.start;
    if (!s.active && Math.abs(delta) < (opts.threshold ?? 4)) return;
    s.active = true;
    const others = s.centers.filter((_, i) => i !== s.from);
    let over = 0;
    while (over < others.length && others[over] < pos(e)) over++;
    s.over = over;
    setDrag({ from: s.from, over, offset: delta });
  };

  const finish = (commit: boolean) => {
    const s = state.current;
    state.current = null;
    if (s?.active && commit && s.over !== s.from) opts.onMove(s.from, s.over);
    setDrag(null);
    return !!s?.active;
  };

  const itemProps = (index: number) => ({
    "data-sort-index": index,
    onPointerDown: onPointerDown(index),
    onPointerMove,
    onPointerUp: (e: React.PointerEvent) => {
      if (finish(true)) e.preventDefault();
    },
    onPointerCancel: () => finish(false),
    className: drag?.from === index ? "sort-dragging" : "",
    style: drag?.from === index ? { transform: opts.axis === "x" ? `translateX(${drag.offset}px)` : `translateY(${drag.offset}px)` } : undefined,
  });

  /** True if the drop marker should be drawn before item `index`. */
  const markerBefore = (index: number) => {
    if (!drag) return false;
    // Translate "index among others" back to an absolute position.
    const abs = drag.over >= drag.from ? drag.over + 1 : drag.over;
    return abs === index && index !== drag.from && index !== drag.from + 1;
  };
  const markerAtEnd = (count: number) => {
    if (!drag) return false;
    const abs = drag.over >= drag.from ? drag.over + 1 : drag.over;
    return abs === count && drag.from !== count - 1;
  };

  return { container, itemProps, markerBefore, markerAtEnd, dragging: drag !== null };
}
