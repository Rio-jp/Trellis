// Captures the screenshots used in README and on the website, in English and Japanese.
//
//   npm run dev            (in another terminal; needs Java for rendering)
//   node e2e/screenshots.mjs [outDir] [--lang en|ja]   (default: docs/images, both languages)
//
// Output: <outDir>/<lang>/<name>.png
import puppeteer from "puppeteer-core";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.TRELLIS_URL ?? "http://localhost:1420/";
const args = process.argv.slice(2);
const langArg = args.includes("--lang") ? args[args.indexOf("--lang") + 1] : null;
const OUT = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--lang") ?? "docs/images";
const LANGS = langArg ? [langArg] : ["en", "ja"];
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((p) => existsSync(p));

/** Text of the elements each scene interacts with, per language (see the samples). */
const TARGETS = {
  en: { selectClass: "Item", menuClass: "Book", message: "createOrder", sample: "State diagram" },
  ja: { selectClass: "資料", menuClass: "書籍", message: "注文作成", sample: "状態遷移図" },
};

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

for (const lang of LANGS) {
  const out = join(OUT, lang);
  mkdirSync(out, { recursive: true });
  const target = TARGETS[lang];

  const open = async (mode) => {
    await page.goto(`${BASE}?mode=${mode}&lang=${lang}`, { waitUntil: "networkidle0" });
    await waitRender();
  };
  /** Replaces the document with a built-in sample (by id) in the current language. */
  const loadTemplate = async (id, mode) => {
    await page.evaluate(
      async (tid, m) => {
        const { getTemplates } = await import("/src/lib/plantuml/templates.ts");
        const { loadDocument } = await import("/src/lib/editorBridge.ts");
        loadDocument(getTemplates().find((x) => x.id === tid).source);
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
  const shot = async (name, { keepPointer = false } = {}) => {
    if (!keepPointer) await page.mouse.move(1, 1);
    await sleep(200);
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log(`saved ${lang}/${name}`);
  };

  // 1. Direct editing: a class is selected and the inspector shows its properties.
  await open("visual");
  {
    const c = await center(".preview-paper g.entity", target.selectClass);
    await page.mouse.click(c.x, c.y - 20);
    await sleep(400);
    await page.mouse.move(c.x, c.y - 20);
    await shot("direct-edit", { keepPointer: true });
  }

  // 2. Right-click menu on a class.
  {
    const c = await center(".preview-paper g.entity", target.menuClass);
    await page.mouse.click(c.x, c.y, { button: "right" });
    await page.waitForSelector(".context-menu");
    await sleep(300);
    await shot("context-menu", { keepPointer: true });
    await page.keyboard.press("Escape");
  }

  // 3. Split view with a sequence diagram (code on the left, diagram on the right).
  await open("split");
  await loadTemplate("sequence-advanced", "split");
  await shot("split-view");

  // 4. Sequence diagram in direct editing (groups, palette, a message selected).
  await loadTemplate("sequence-advanced", "visual");
  {
    const m = await center(".preview-paper g.message", target.message);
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

  // 6. Another diagram type (preview mode).
  await loadTemplate("activity-swimlane", "preview");
  await shot("activity-preview");

  // 7. New diagram dialog with a live preview of the selected sample.
  await open("visual");
  await page.evaluate(() => window.__trellis.useApp.getState().setDialog("new"));
  await page.waitForSelector(".template-card");
  {
    const idx = await page.$$eval(".template-card", (els, s) => els.findIndex((e) => e.querySelector(".template-label")?.textContent === s), target.sample);
    const cards = await page.$$(".template-card");
    if (idx >= 0) await cards[idx].click();
    await page.waitForSelector(".template-render-svg svg", { timeout: 20000 }).catch(() => {});
    await sleep(800);
    await shot("new-diagram");
  }
}

await browser.close();
