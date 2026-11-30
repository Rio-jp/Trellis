// Captures the screenshots used in README and on the website.
//
//   npm run dev            (in another terminal; needs Java for rendering)
//   node e2e/screenshots.mjs [outDir]      (default: docs/images)
import puppeteer from "puppeteer-core";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.TRELLIS_URL ?? "http://localhost:1420/";
const OUT = process.argv[2] ?? "docs/images";
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((p) => existsSync(p));
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 2 },
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
page.on("dialog", (d) => d.accept());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitRender = async () => {
  await page.waitForFunction(
    () => {
      const s = window.__trellis.useApp.getState();
      return !s.render.pending && s.render.svg.length > 0;
    },
    { timeout: 20000 },
  );
  await sleep(600);
};
const open = async (mode) => {
  await page.goto(`${BASE}?mode=${mode}`, { waitUntil: "networkidle0" });
  await waitRender();
};
/** Replaces the document with a built-in template (by id). */
const loadTemplate = async (id, mode) => {
  await page.evaluate(
    async (tid, m) => {
      const { TEMPLATES } = await import("/src/lib/plantuml/templates.ts");
      const { loadDocument } = await import("/src/lib/editorBridge.ts");
      const t = TEMPLATES.find((x) => x.id === tid);
      loadDocument(t.source);
      const app = window.__trellis.useApp.getState();
      app.setMode(m);
      app.bumpRender();
    },
    id,
    mode,
  );
  await sleep(300);
  await waitRender();
  await page.evaluate(() => window.__trellis.useApp.getState().requestFit());
  await sleep(500);
};
const center = (selector, text) =>
  page.evaluate(
    (sel, t) => {
      const el = [...document.querySelectorAll(sel)].find((e) => (e.textContent ?? "").replace(/\s+/g, " ").includes(t));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    selector,
    text,
  );
const shot = async (name) => {
  await page.mouse.move(1, 1);
  await sleep(200);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log("saved", name);
};

// 1. Direct editing: a class is selected and the inspector shows its properties.
await open("visual");
{
  const c = await center(".preview-paper g.entity", "資料");
  await page.mouse.click(c.x, c.y - 20);
  await sleep(400);
  await page.mouse.move(c.x, c.y - 20);
  await sleep(200);
  await page.screenshot({ path: join(OUT, "direct-edit.png") });
  console.log("saved direct-edit");
}

// 2. Right-click menu on a class.
{
  const c = await center(".preview-paper g.entity", "書籍");
  await page.mouse.click(c.x, c.y, { button: "right" });
  await page.waitForSelector(".context-menu");
  await sleep(300);
  await page.screenshot({ path: join(OUT, "context-menu.png") });
  console.log("saved context-menu");
  await page.keyboard.press("Escape");
}

// 3. Split view with a sequence diagram (code on the left, diagram on the right).
await open("split");
await loadTemplate("sequence-advanced", "split");
await shot("split-view");

// 4. Sequence diagram in direct editing (groups, palette, message selected).
await loadTemplate("sequence-advanced", "visual");
{
  const m = await center(".preview-paper g.message", "注文作成");
  if (m) {
    await page.mouse.click(m.x, m.y);
    await sleep(400);
  }
  await shot("sequence-edit");
}

// 5. Style panel.
await open("visual");
await page.evaluate(() => window.__trellis.useApp.getState().setSidePanel("style"));
await sleep(400);
await shot("style-panel");

// 6. Other diagram types (preview mode).
await loadTemplate("activity-swimlane", "preview");
await shot("activity-preview");

// 7. New diagram dialog with a live preview of the selected sample.
await open("visual");
await page.evaluate(() => window.__trellis.useApp.getState().setDialog("new"));
await page.waitForSelector(".template-card");
{
  const idx = await page.$$eval(".template-card", (els) => els.findIndex((e) => e.textContent?.includes("状態遷移図")));
  const cards = await page.$$(".template-card");
  if (idx >= 0) await cards[idx].click();
  await page.waitForSelector(".template-render-svg svg", { timeout: 20000 }).catch(() => {});
  await sleep(800);
  await shot("new-diagram");
}

await browser.close();
