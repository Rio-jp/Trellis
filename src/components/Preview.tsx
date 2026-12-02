import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { blurEditor } from "../lib/editorBridge";
import type { Selection } from "../lib/plantuml/lineEdits";
import { hitTest, sanitizeSvg, selectionKey, type HitMap } from "../lib/plantuml/svgMap";
import { useApp, type PlaceItem } from "../store";

export interface Hit {
  el: Element;
  sel: Selection;
}

export interface CanvasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Helpers handed to drag callbacks (all coordinates are canvas-relative). */
export interface PreviewCtx {
  map: HitMap;
  rectOf: (el: Element) => CanvasRect;
  /** Rects of every element mapped to the given selection key. */
  rectsOf: (key: string) => CanvasRect[];
  /** SVG elements mapped to the given selection key. */
  elsOf: (key: string) => Element[];
  under: Hit | null;
  /** Pointer position while hovering (handles that follow the pointer). */
  pointer?: { x: number; y: number };
  paper: CanvasRect;
  /** Converts a client (screen) point to canvas coordinates. */
  toCanvas: (clientX: number, clientY: number) => { x: number; y: number };
}

export type DropIndicator =
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; label?: string }
  /** A provisional message/arrow drawn where the item would end up. */
  | { kind: "arrow"; x1: number; y1: number; x2: number; y2: number; label?: string; dashed?: boolean; self?: boolean }
  | { kind: "box"; x: number; y: number; w: number; h: number; label?: string };

export interface Handle {
  id: string;
  x: number;
  y: number;
  title?: string;
  /** "connect" handles start a new connection (crosshair) instead of moving an end. */
  variant?: "end" | "connect";
}

/** Grab handles shown on a hovered/selected item (e.g. both ends of a message). */
export interface HandleSpec {
  handlesFor: (sel: Selection, ctx: PreviewCtx) => Handle[];
  /** Handles of this item move with the pointer (recomputed on every move while hovering). */
  followsPointer?: (sel: Selection) => boolean;
  preview: (sel: Selection, handleId: string, p: { x: number; y: number }, ctx: PreviewCtx) => DropIndicator | null;
  drop: (sel: Selection, handleId: string, p: { x: number; y: number }, ctx: PreviewCtx) => void;
}

export interface ConnectSpec {
  accepts: (s: Selection) => boolean;
  /** Optional live preview while connecting (start = where the drag began). */
  preview?: (from: Selection, start: { x: number; y: number }, p: { x: number; y: number }, ctx: PreviewCtx) => DropIndicator | null;
  /** `to` is null when dropped on empty space (only called then if `preview` is provided). */
  onConnect: (from: Selection, to: Selection | null, start: { x: number; y: number }, end: { x: number; y: number }, ctx: PreviewCtx) => void;
}

/** A palette part dragged onto the diagram: where it would land, and adding it there. */
export interface PlaceSpec {
  preview: (item: PlaceItem, p: { x: number; y: number }, ctx: PreviewCtx) => DropIndicator | null;
  drop: (item: PlaceItem, p: { x: number; y: number }, ctx: PreviewCtx) => void;
}

export interface DragSpec {
  /** `el`: the pressed element (e.g. only the head of a participant can be dragged). */
  canDrag: (sel: Selection, el?: Element) => boolean;
  /** Press-and-hold time before dragging starts (0 / undefined: at once). */
  holdMs?: (sel: Selection, el?: Element) => number;
  /** Label of the drag ghost (e.g. "3 items"); defaults to the pressed element's text. */
  ghostText?: (sel: Selection, el: Element) => string;
  /** Computes where the item would land; null means "no valid drop here". */
  preview: (sel: Selection, p: { x: number; y: number }, ctx: PreviewCtx) => DropIndicator | null;
  drop: (sel: Selection, p: { x: number; y: number }, ctx: PreviewCtx) => void;
}

interface Props {
  svg: string;
  buildMap?: (svg: SVGSVGElement) => HitMap;
  selectedKeys: string[];
  interactive: boolean;
  /** Left-drag on empty space draws a selection rectangle instead of panning. */
  marquee: boolean;
  onHit?: (hit: Hit | null, opts: { additive: boolean }) => void;
  onMarquee?: (sels: Selection[], additive: boolean) => void;
  onDoubleHit?: (hit: Hit, canvas: HTMLElement) => void;
  /** Double-click on empty space of the diagram (canvas coordinates). */
  onDoubleEmpty?: (p: { x: number; y: number }, ctx: PreviewCtx) => void;
  onContext?: (hit: Hit | null, clientX: number, clientY: number, ctx: PreviewCtx, point: { x: number; y: number }) => void;
  connect?: ConnectSpec | null;
  /** Item the connection starts from, without a first click (e.g. chosen from a menu). */
  connectSeed?: Selection | null;
  handles?: HandleSpec | null;
  /** Item whose handles stay visible while not hovered (the selection). */
  handleFallback?: Selection | null;
  drag?: DragSpec | null;
  /** Palette parts dropped on the diagram (the part being dragged is `placing` in the store). */
  place?: PlaceSpec | null;
  /** Selection types that can be hit anywhere inside their bounding box. */
  bandHitTypes?: Selection["type"][];
  overlay?: ReactNode;
  emptyMessage?: ReactNode;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const DRAG_THRESHOLD = 4;

type Gesture =
  | { kind: "pan"; x: number; y: number; sl: number; st: number; moved: boolean }
  | { kind: "press"; x: number; y: number; hit: Hit; moved: boolean; additive: boolean; held: boolean; timer?: number }
  | { kind: "drag"; hit: Hit }
  | { kind: "marquee"; x0: number; y0: number; additive: boolean; moved: boolean }
  | { kind: "connect"; x: number; y: number; started: boolean; moved: boolean }
  | { kind: "handle"; sel: Selection; id: string };

export function Preview(props: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const natural = useRef({ w: 0, h: 0 });
  const mapRef = useRef<HitMap | null>(null);
  const hoverRef = useRef<Element[]>([]);
  const zoom = useApp((s) => s.zoom);
  const setZoom = useApp((s) => s.setZoom);
  const fitToken = useApp((s) => s.fitToken);
  const [mapVersion, setMapVersion] = useState(0);
  const [rubber, setRubber] = useState<null | { x1: number; y1: number; x2: number; y2: number }>(null);
  const [marqueeRect, setMarqueeRect] = useState<CanvasRect | null>(null);
  const [indicator, setIndicator] = useState<DropIndicator | null>(null);
  const [ghost, setGhost] = useState<null | { x: number; y: number; text: string }>(null);
  const connectFrom = useRef<null | Hit>(null);
  const connectStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [handleOwner, setHandleOwner] = useState<Selection | null>(null);
  const [handleList, setHandleList] = useState<Handle[]>([]);
  const hoverCtx = useRef<PreviewCtx | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const spaceDown = useRef(false);
  /** Fit the next svg(s) that arrive before this time (document just opened). */
  const fitUntil = useRef(Number.POSITIVE_INFINITY);

  const applyZoom = useCallback((z: number) => {
    const svg = svgRef.current;
    if (!svg || !natural.current.w) return;
    svg.style.width = `${natural.current.w * z}px`;
    svg.style.height = `${natural.current.h * z}px`;
  }, []);

  const fit = useCallback(() => {
    const scroll = scrollRef.current;
    if (!scroll || !natural.current.w) return;
    const pad = 64;
    const z = Math.min((scroll.clientWidth - pad) / natural.current.w, (scroll.clientHeight - pad) / natural.current.h, 1.5);
    setZoom(Math.max(MIN_ZOOM, z));
  }, [setZoom]);

  // Insert the svg markup.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.replaceChildren();
    svgRef.current = null;
    if (!props.svg) return;
    const svg = sanitizeSvg(props.svg);
    if (!svg) return;
    const vb = svg.getAttribute("viewBox")?.split(/[\s,]+/).map(Number);
    const w = vb?.[2] || Number.parseFloat(svg.getAttribute("width") ?? "") || 400;
    const h = vb?.[3] || Number.parseFloat(svg.getAttribute("height") ?? "") || 300;
    natural.current = { w, h };
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.style.display = "block";
    host.appendChild(svg);
    svgRef.current = svg;
    applyZoom(useApp.getState().zoom);
    if (performance.now() < fitUntil.current) {
      if (fitUntil.current === Number.POSITIVE_INFINITY) fitUntil.current = 0;
      fit();
    }
  }, [props.svg, applyZoom, fit]);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    mapRef.current = svg && props.buildMap ? props.buildMap(svg) : null;
    setMapVersion((v) => v + 1);
  }, [props.svg, props.buildMap]);

  useEffect(() => applyZoom(zoom), [zoom, applyZoom]);

  useEffect(() => {
    if (fitToken === 0) return;
    if (svgRef.current) fit();
    fitUntil.current = performance.now() + 2500;
  }, [fitToken, fit]);

  // Selection highlight.
  const selectedSig = props.selectedKeys.join("\n");
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    svg.querySelectorAll(".tr-selected").forEach((el) => el.classList.remove("tr-selected"));
    if (!mapRef.current) return;
    for (const key of selectedSig ? selectedSig.split("\n") : []) {
      (mapRef.current.byKey.get(key) ?? []).forEach((el) => el.classList.add("tr-selected"));
    }
  }, [selectedSig, mapVersion]);

  // Handle positions for the hovered item (or the selection) in canvas coordinates.
  const ownerKey = handleOwner ? selectionKey(handleOwner) : props.handleFallback ? selectionKey(props.handleFallback) : "";
  useLayoutEffect(() => {
    const owner = handleOwner ?? props.handleFallback ?? null;
    if (!owner || !props.handles || !mapRef.current || !canvasRef.current) {
      setHandleList([]);
      return;
    }
    // The hovered item keeps the hover context (pointer position for handles that follow it).
    const hovered = handleOwner && owner === handleOwner && hoverCtx.current ? hoverCtx.current : ctxFor(null);
    setHandleList(props.handles.handlesFor(owner, hovered));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, mapVersion, zoom, props.handles]);

  // A part dragged from the palette: the pointer is captured by the palette, so follow it on the window.
  const placing = useApp((s) => s.placing);
  useEffect(() => {
    const place = props.place;
    if (!placing || !place) return;
    const over = (e: PointerEvent) => {
      const r = scrollRef.current?.getBoundingClientRect();
      return !!r && !!mapRef.current && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    };
    const at = (e: PointerEvent) => ({ p: toCanvas(e.clientX, e.clientY), ctx: ctxFor(hitAt(document.elementFromPoint(e.clientX, e.clientY), e)) });
    const move = (e: PointerEvent) => {
      if (!over(e)) {
        setGhost(null);
        return setIndicator(null);
      }
      const { p, ctx } = at(e);
      setIndicator(place.preview(placing, p, ctx));
      // On the diagram the ghost also says where the part will go.
      setGhost({ x: p.x, y: p.y, text: `+ ${placing.label}` });
    };
    const up = (e: PointerEvent) => {
      if (over(e)) {
        const { p, ctx } = at(e);
        place.drop(placing, p, ctx);
      }
      setIndicator(null);
      setGhost(null);
      useApp.getState().setPlacing(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setIndicator(null);
      setGhost(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placing, props.place]);

  const startHandle = (h: Handle) => (e: React.PointerEvent) => {
    const owner = handleOwner ?? props.handleFallback;
    if (!owner || e.button !== 0) return;
    e.stopPropagation();
    blurEditor();
    gesture.current = { kind: "handle", sel: owner, id: h.id };
    scrollRef.current?.setPointerCapture(e.pointerId);
    clearHover();
  };

  const clearHold = () => document.querySelectorAll(".tr-hold").forEach((el) => el.classList.remove("tr-hold"));

  const clearHover = () => {
    hoverRef.current.forEach((el) => el.classList.remove("tr-hover"));
    hoverRef.current = [];
  };

  const toCanvas = (clientX: number, clientY: number) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };

  const rectOf = (el: Element): CanvasRect => {
    const r = el.getBoundingClientRect();
    const p = toCanvas(r.left, r.top);
    return { x: p.x, y: p.y, w: r.width, h: r.height };
  };

  const ctxFor = (under: Hit | null): PreviewCtx => ({
    map: mapRef.current!,
    rectOf,
    rectsOf: (key) => (mapRef.current?.byKey.get(key) ?? []).map(rectOf),
    elsOf: (key) => mapRef.current?.byKey.get(key) ?? [],
    under,
    paper: hostRef.current ? rectOf(hostRef.current) : { x: 0, y: 0, w: 0, h: 0 },
    toCanvas,
  });

  const hitAt = (target: EventTarget | null, point?: { clientX: number; clientY: number }): Hit | null => {
    if (!mapRef.current || !svgRef.current) return null;
    // While connecting, only items that can be connected count (e.g. a lifeline
    // behind a message label).
    const accepts = connectFrom.current || gesture.current?.kind === "connect" || props.connect ? props.connect?.accepts : undefined;
    const direct = hitTest(mapRef.current, target, svgRef.current);
    if (direct && (!accepts || accepts(direct.sel))) return direct;
    if (!point || !props.bandHitTypes?.length) return accepts ? null : direct;
    // Thin shapes (sequence messages, lifelines) are hard to grab: accept their whole bounding band.
    let best: Hit | null = null;
    let bestArea = Infinity;
    for (const [el, sel] of mapRef.current.targets) {
      if (!props.bandHitTypes.includes(sel.type)) continue;
      if (accepts && !accepts(sel)) continue;
      const r = el.getBoundingClientRect();
      const pad = 4;
      if (point.clientX < r.left - pad || point.clientX > r.right + pad || point.clientY < r.top - pad || point.clientY > r.bottom + pad) continue;
      const area = r.width * r.height;
      if (area < bestArea) {
        best = { el, sel };
        bestArea = area;
      }
    }
    return best;
  };

  const cancelGesture = () => {
    gesture.current = null;
    setIndicator(null);
    setGhost(null);
    setMarqueeRect(null);
    svgRef.current?.querySelectorAll(".tr-dragging").forEach((el) => el.classList.remove("tr-dragging"));
  };

  // ------------------------------------------------------------- wheel zoom
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const z0 = useApp.getState().zoom;
      const z1 = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z0 * Math.exp(-e.deltaY * 0.0015)));
      const rect = scroll.getBoundingClientRect();
      const px = e.clientX - rect.left + scroll.scrollLeft;
      const py = e.clientY - rect.top + scroll.scrollTop;
      setZoom(z1);
      requestAnimationFrame(() => {
        scroll.scrollLeft = px * (z1 / z0) - (e.clientX - rect.left);
        scroll.scrollTop = py * (z1 / z0) - (e.clientY - rect.top);
      });
    };
    scroll.addEventListener("wheel", onWheel, { passive: false });
    return () => scroll.removeEventListener("wheel", onWheel);
  }, [setZoom]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target as HTMLElement).closest?.("input, textarea, .cm-editor")) spaceDown.current = true;
      if (e.key === "Escape") {
        connectFrom.current = null;
        setRubber(null);
        cancelGesture();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceDown.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    if (!props.connect) {
      connectFrom.current = null;
      setRubber(null);
    }
  }, [props.connect]);

  // Connection already started from a known item: the rubber band follows the pointer at once.
  const seedKey = props.connect && props.connectSeed ? selectionKey(props.connectSeed) : "";
  useEffect(() => {
    const seed = props.connectSeed;
    if (!seedKey || !seed || connectFrom.current || !mapRef.current || !canvasRef.current) return;
    const el = mapRef.current.byKey.get(seedKey)?.[0];
    if (!el) return;
    connectFrom.current = { el, sel: seed };
    const r = rectOf(el);
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    connectStart.current = c;
    setRubber({ x1: c.x, y1: c.y, x2: c.x, y2: c.y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey, mapVersion]);

  // --------------------------------------------------------- pointer logic
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".inline-editor")) return;
    const scroll = scrollRef.current!;
    // Keyboard shortcuts (Delete, F2, ...) must reach the diagram, not a hidden editor or a field.
    blurEditor();
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== scroll && active.closest("input, textarea, select")) active.blur();
    scroll.focus({ preventScroll: true });

    const hit = props.interactive ? hitAt(e.target, e) : null;
    const additive = e.ctrlKey || e.metaKey || e.shiftKey;

    if (e.button === 1 || (e.button === 0 && spaceDown.current)) {
      gesture.current = { kind: "pan", x: e.clientX, y: e.clientY, sl: scroll.scrollLeft, st: scroll.scrollTop, moved: false };
      scroll.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;

    if (props.connect && hit && props.connect.accepts(hit.sel)) {
      const started = !connectFrom.current;
      if (started) {
        connectFrom.current = hit;
        connectStart.current = toCanvas(e.clientX, e.clientY);
        const r = rectOf(hit.el);
        setRubber({ x1: r.x + r.w / 2, y1: r.y + r.h / 2, x2: r.x + r.w / 2, y2: r.y + r.h / 2 });
      }
      gesture.current = { kind: "connect", x: e.clientX, y: e.clientY, started, moved: false };
    } else if (hit) {
      const press: Extract<Gesture, { kind: "press" }> = { kind: "press", x: e.clientX, y: e.clientY, hit, moved: false, additive, held: false };
      const hold = props.drag?.canDrag(hit.sel, hit.el) ? props.drag.holdMs?.(hit.sel, hit.el) ?? 0 : 0;
      if (hold > 0) {
        // Long press: the item lights up when it can be dragged.
        press.timer = window.setTimeout(() => {
          if (gesture.current !== press || press.moved) return;
          press.held = true;
          (mapRef.current?.byKey.get(selectionKey(hit.sel)) ?? [hit.el]).forEach((el) => el.classList.add("tr-hold"));
        }, hold);
      } else press.held = true;
      gesture.current = press;
    } else if (props.marquee) {
      const p = toCanvas(e.clientX, e.clientY);
      gesture.current = { kind: "marquee", x0: p.x, y0: p.y, additive, moved: false };
    } else {
      gesture.current = { kind: "pan", x: e.clientX, y: e.clientY, sl: scroll.scrollLeft, st: scroll.scrollTop, moved: false };
    }
    scroll.setPointerCapture(e.pointerId);
  };

  const updateHover = (clientX: number, clientY: number) => {
    if (!props.interactive || !mapRef.current) return;
    const under = document.elementFromPoint(clientX, clientY);
    if ((under as HTMLElement | null)?.closest?.(".grab-handle")) return; // keep handles while on them
    const hit = hitAt(under, { clientX, clientY });
    if (props.handles) {
      const ctx = { ...ctxFor(hit), pointer: toCanvas(clientX, clientY) };
      hoverCtx.current = ctx;
      const list = hit ? props.handles.handlesFor(hit.sel, ctx) : [];
      const owner = list.length && hit ? hit.sel : null;
      setHandleOwner((cur) => (cur && owner && selectionKey(cur) === selectionKey(owner)) || cur === owner ? cur : owner);
      if (owner && props.handles.followsPointer?.(owner)) setHandleList(list);
    }
    const els = hit ? mapRef.current.byKey.get(selectionKey(hit.sel)) ?? [hit.el] : [];
    if (els[0] !== hoverRef.current[0]) {
      clearHover();
      els.forEach((el) => el.classList.add("tr-hover"));
      hoverRef.current = els;
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (connectFrom.current) {
      const p = toCanvas(e.clientX, e.clientY);
      const custom = props.connect?.preview?.(connectFrom.current.sel, connectStart.current, p, ctxFor(hitAt(document.elementFromPoint(e.clientX, e.clientY), e)));
      if (custom !== undefined) {
        setRubber(null);
        setIndicator(custom);
      } else setRubber((r) => (r ? { ...r, x2: p.x, y2: p.y } : r));
    }
    if (!g) {
      updateHover(e.clientX, e.clientY);
      return;
    }
    const p = toCanvas(e.clientX, e.clientY);
    switch (g.kind) {
      case "pan": {
        const scroll = scrollRef.current!;
        if (Math.abs(e.clientX - g.x) + Math.abs(e.clientY - g.y) > DRAG_THRESHOLD) g.moved = true;
        scroll.scrollLeft = g.sl - (e.clientX - g.x);
        scroll.scrollTop = g.st - (e.clientY - g.y);
        break;
      }
      case "connect":
        if (Math.abs(e.clientX - g.x) + Math.abs(e.clientY - g.y) > DRAG_THRESHOLD) g.moved = true;
        updateHover(e.clientX, e.clientY);
        break;
      case "marquee":
        g.moved = true;
        setMarqueeRect(rectBetween({ x: g.x0, y: g.y0 }, p));
        break;
      case "press": {
        if (Math.abs(e.clientX - g.x) + Math.abs(e.clientY - g.y) <= DRAG_THRESHOLD) break;
        if (props.drag?.canDrag(g.hit.sel, g.hit.el) && g.held) {
          gesture.current = { kind: "drag", hit: g.hit };
          clearHover();
          clearHold();
          (mapRef.current?.byKey.get(selectionKey(g.hit.sel)) ?? [g.hit.el]).forEach((el) => el.classList.add("tr-dragging"));
          const text = props.drag.ghostText?.(g.hit.sel, g.hit.el) ?? (g.hit.el.textContent ?? "").trim().slice(0, 40);
          setGhost({ x: p.x, y: p.y, text });
        } else {
          // Moved before the long press completed: not a drag (and not a click).
          g.moved = true;
          if (g.timer) clearTimeout(g.timer);
        }
        break;
      }
      case "handle": {
        const under = hitAt(document.elementFromPoint(e.clientX, e.clientY), e);
        setIndicator(props.handles?.preview(g.sel, g.id, p, ctxFor(under)) ?? null);
        break;
      }
      case "drag": {
        const under = hitAt(document.elementFromPoint(e.clientX, e.clientY), e);
        setGhost((gh) => (gh ? { ...gh, x: p.x, y: p.y } : gh));
        setIndicator(props.drag?.preview(g.hit.sel, p, ctxFor(under)) ?? null);
        break;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const p = toCanvas(e.clientX, e.clientY);
    switch (g.kind) {
      case "connect": {
        if (!props.connect || !connectFrom.current) return;
        if (g.started && !g.moved) return; // click-click: wait for the target click
        const target = hitAt(under, e);
        const from = connectFrom.current;
        connectFrom.current = null;
        setRubber(null);
        setIndicator(null);
        if (target && props.connect.accepts(target.sel)) props.connect.onConnect(from.sel, target.sel, connectStart.current, p, ctxFor(target));
        else if (props.connect.preview) props.connect.onConnect(from.sel, null, connectStart.current, p, ctxFor(target));
        return;
      }
      case "handle": {
        const ctx = ctxFor(hitAt(under, e));
        if (props.handles?.preview(g.sel, g.id, p, ctx)) props.handles.drop(g.sel, g.id, p, ctx);
        setIndicator(null);
        return;
      }
      case "drag": {
        const ctx = ctxFor(hitAt(under, e));
        if (props.drag?.preview(g.hit.sel, p, ctx)) props.drag.drop(g.hit.sel, p, ctx);
        cancelGesture();
        return;
      }
      case "marquee": {
        setMarqueeRect(null);
        const rect = rectBetween({ x: g.x0, y: g.y0 }, p);
        if (!g.moved || rect.w < 3 || rect.h < 3) props.onHit?.(null, { additive: g.additive });
        else props.onMarquee?.(collectInRect(rect), g.additive);
        return;
      }
      case "press":
        if (g.timer) clearTimeout(g.timer);
        clearHold();
        if (!g.moved) props.onHit?.(g.hit, { additive: g.additive });
        return;
      case "pan":
        if (!g.moved && e.button === 0) props.onHit?.(null, { additive: false });
        return;
    }
  };

  /** Items whose shapes lie completely inside the rectangle (draw.io behaviour). */
  const collectInRect = (rect: CanvasRect): Selection[] => {
    const map = mapRef.current;
    if (!map) return [];
    const out: Selection[] = [];
    for (const els of map.byKey.values()) {
      const sel = map.targets.get(els[0]);
      if (!sel || sel.type === "member" || sel.type === "line") continue;
      const inside = els.some((el) => {
        const r = rectOf(el);
        return r.x >= rect.x && r.y >= rect.y && r.x + r.w <= rect.x + rect.w && r.y + r.h <= rect.y + rect.h;
      });
      if (inside) out.push(sel);
    }
    return out;
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (!props.interactive || !mapRef.current) return;
    const hit = hitAt(document.elementFromPoint(e.clientX, e.clientY), e);
    if (hit && canvasRef.current) props.onDoubleHit?.(hit, canvasRef.current);
    else if (!hit && props.onDoubleEmpty) {
      // Only on the diagram itself, not the margin around it.
      const ctx = ctxFor(null);
      const p = toCanvas(e.clientX, e.clientY);
      if (p.x >= ctx.paper.x && p.x <= ctx.paper.x + ctx.paper.w && p.y >= ctx.paper.y && p.y <= ctx.paper.y + ctx.paper.h) props.onDoubleEmpty(p, ctx);
    }
  };

  return (
    <div
      className={`preview-scroll ${props.interactive ? "interactive" : ""} ${props.connect ? "connecting" : ""} ${ghost ? "dragging" : ""}`}
      ref={scrollRef}
      tabIndex={-1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelGesture}
      onPointerLeave={() => {
        clearHover();
        if (!gesture.current) setHandleOwner(null);
      }}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => {
        if (!props.onContext) return;
        e.preventDefault();
        const hit = props.interactive ? hitAt(document.elementFromPoint(e.clientX, e.clientY), e) : null;
        props.onContext(hit, e.clientX, e.clientY, ctxFor(hit), toCanvas(e.clientX, e.clientY));
      }}
    >
      <div className="preview-canvas" ref={canvasRef}>
        <div className="preview-paper" ref={hostRef} />
        {(rubber || indicator) && (
          <svg className="rubber-band" width="100%" height="100%">
            <defs>
              <marker id="rb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" />
              </marker>
            </defs>
            {rubber && <line x1={rubber.x1} y1={rubber.y1} x2={rubber.x2} y2={rubber.y2} markerEnd="url(#rb-arrow)" />}
            {indicator?.kind === "line" && (
              <g className="drop-line">
                <line x1={indicator.x1} y1={indicator.y1} x2={indicator.x2} y2={indicator.y2} />
                <circle cx={indicator.x1} cy={indicator.y1} r={4} />
                <circle cx={indicator.x2} cy={indicator.y2} r={4} />
              </g>
            )}
            {indicator?.kind === "box" && <rect className="drop-box" x={indicator.x} y={indicator.y} width={indicator.w} height={indicator.h} rx={4} />}
            {indicator?.kind === "arrow" && (
              <g className={`drop-arrow ${indicator.dashed ? "dashed" : ""}`}>
                {indicator.self ? (
                  <path d={`M${indicator.x1},${indicator.y1} h28 v14 h-28`} fill="none" markerEnd="url(#rb-arrow)" />
                ) : (
                  <line x1={indicator.x1} y1={indicator.y1} x2={indicator.x2} y2={indicator.y2} markerEnd="url(#rb-arrow)" />
                )}
                <circle cx={indicator.x1} cy={indicator.y1} r={3.5} />
                {indicator.label && (
                  <text x={indicator.self ? indicator.x1 + 34 : (indicator.x1 + indicator.x2) / 2} y={indicator.y1 - 6} textAnchor={indicator.self ? "start" : "middle"}>
                    {indicator.label}
                  </text>
                )}
              </g>
            )}
          </svg>
        )}
        {props.interactive &&
          handleList.map((h) => (
            <div key={h.id} className={`grab-handle ${h.variant ?? ""}`} title={h.title} style={{ left: h.x, top: h.y }} onPointerDown={startHandle(h)} />
          ))}
        {marqueeRect && <div className="marquee" style={{ left: marqueeRect.x, top: marqueeRect.y, width: marqueeRect.w, height: marqueeRect.h }} />}
        {ghost && indicator?.kind !== "arrow" && (
          <div className="drag-ghost" style={{ left: ghost.x + 14, top: ghost.y + 10 }}>
            {ghost.text}
            {indicator?.label && <span className="drag-ghost-hint">{indicator.label}</span>}
          </div>
        )}
        {props.overlay}
      </div>
      {!props.svg && <div className="preview-empty">{props.emptyMessage}</div>}
    </div>
  );
}

function rectBetween(a: { x: number; y: number }, b: { x: number; y: number }): CanvasRect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}
