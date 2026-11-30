/**
 * Real-time rendering.
 *
 * The PlantUML engine stays resident (warm renders take a few ms), so instead
 * of a fixed debounce we use "latest wins" coalescing: a change is sent
 * immediately when the engine is idle; changes made while a render is in
 * flight replace a single queued job, which is sent as soon as the engine
 * becomes free. The preview therefore never lags more than one render behind
 * the text and never piles up stale work.
 */
import { t, type MessageKey } from "./i18n";
import { useEffect } from "react";
import { useApp } from "../store";
import { markErrorLine } from "./editorBridge";
import { findBlocks, type Block } from "./plantuml/blocks";
import { detectDiagramType } from "./plantuml/detect";
import { injectDirectives, styleDirectives } from "./plantuml/style";
import { renderPlantUml, type LayoutEngine, type RenderResult } from "./tauri";

const CACHE_LIMIT = 80;
const cache = new Map<string, RenderResult>();

function cacheGet(key: string): RenderResult | undefined {
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
  }
  return hit;
}

function cachePut(key: string, value: RenderResult) {
  cache.set(key, value);
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}

/** Kept for API compatibility: visual edits already render immediately. */
export function markVisualEdit() {}

export async function renderBlock(text: string, layout: LayoutEngine): Promise<RenderResult> {
  const key = `${layout}|${text}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const res = await renderPlantUml(text, layout);
  cachePut(key, res);
  return res;
}

export function clearRenderCache() {
  cache.clear();
}

interface Job {
  key: string;
  text: string;
  layout: LayoutEngine;
  block: Block;
  /** Lines of remembered style injected after `@startxxx` (shifts PlantUML line numbers). */
  injected: number;
}

let inFlight = false;
let queued: Job | null = null;
let delayTimer: number | undefined;

function apply(job: Job, res: RenderResult, totalMs: number) {
  const app = useApp.getState();
  const offset = res.lineOffset + job.injected;
  const errorLine = res.errorLine !== null ? Math.max(job.block.start, job.block.start + res.errorLine - offset) : null;
  // On syntax errors PlantUML returns no image: keep showing the last good diagram.
  const keepOld = !res.svg && !!app.render.svg;
  app.setRender({
    svg: keepOld ? app.render.svg : res.svg,
    lineOffset: keepOld ? app.render.lineOffset : offset,
    errorLine,
    // An empty diagram is not an error: the start screen is shown instead.
    errorMessage: res.errorMessage && /Empty description/i.test(res.errorMessage) ? null : res.errorMessage,
    engineError: null,
    elapsedMs: Math.round(totalMs),
    pending: queued !== null,
    renderedText: job.key,
  });
  markErrorLine(errorLine);
}

/** Errors the engine reports with a fixed text (src-tauri/src/plantuml.rs), shown translated. */
const ENGINE_ERRORS: Record<string, MessageKey> = {
  "Java was not found.": "engine.javaNotFound",
  "The PlantUML engine (plantuml.jar) was not found.": "engine.jarNotFound",
};

export function engineErrorMessage(message: string): string {
  const key = ENGINE_ERRORS[message.trim()];
  return key ? t(key) : message;
}

async function run(job: Job) {
  inFlight = true;
  useApp.getState().setRender({ pending: true });
  const started = performance.now();
  try {
    const res = await renderBlock(job.text, job.layout);
    // Skip applying a result that is already outdated: the queued job supersedes it.
    if (!queued) apply(job, res, performance.now() - started);
  } catch (e) {
    if (!queued) {
      useApp.getState().setRender({
        engineError: engineErrorMessage(e instanceof Error ? e.message : String(e)),
        pending: false,
        renderedText: job.key,
      });
    }
  } finally {
    inFlight = false;
    const next = queued;
    queued = null;
    if (next) run(next);
  }
}

function schedule(job: Job, delayMs: number) {
  window.clearTimeout(delayTimer);
  const go = () => {
    if (inFlight) queued = job;
    else run(job);
  };
  if (delayMs > 0) delayTimer = window.setTimeout(go, delayMs);
  else go();
}

/** Keeps the preview in sync with the active diagram block. */
export function useAutoRender() {
  const source = useApp((s) => s.source);
  const activeBlock = useApp((s) => s.activeBlock);
  const layout = useApp((s) => s.settings.layout);
  const delayMs = useApp((s) => s.settings.debounceMs);
  const renderToken = useApp((s) => s.renderToken);
  const styles = useApp((s) => s.settings.styles);

  useEffect(() => {
    const blocks = findBlocks(source);
    const block = blocks[Math.min(activeBlock, blocks.length - 1)];
    const type = detectDiagramType(block);
    const directives = styleDirectives(type, block.kind, styles[type], source.split("\n"), block);
    const text = injectDirectives(block.text, block.bare, directives);
    const key = `${layout}|${text}`;
    const app = useApp.getState();
    if (app.render.renderedText === key && !app.render.engineError) return;
    schedule({ key, text, layout, block, injected: directives.length }, delayMs);
  }, [source, activeBlock, layout, delayMs, renderToken, styles]);
}

/** Forces a re-render of the current block (e.g. after restarting the engine). */
export function forceRerender() {
  clearRenderCache();
  const app = useApp.getState();
  app.setRender({ renderedText: "", engineError: null });
  app.bumpRender();
}
