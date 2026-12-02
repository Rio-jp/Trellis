// System test (総合試験): exhaustively applies every context-menu action, Delete
// and every palette part to every kind of element of the sample diagrams, using
// the real UI (Edge, headless) and the real PlantUML engine (npm run dev).
//
// After each operation it checks:
//   1. PlantUML renders it without a syntax error   (the source is still valid)
//   2. the page raised no JavaScript error
//   3. Ctrl+Z restores the previous source exactly    (undo is reliable)
//
//   node e2e/system.mjs [--url http://localhost:1430/] [--limit 2] [--lang ja|en]
import puppeteer from "puppeteer-core";
import { existsSync } from "node:fs";

const arg = (name, def) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : def);
const BASE = arg("--url", process.env.TRELLIS_URL ?? "http://localhost:1420/");
const PER_KIND = Number(arg("--limit", "2"));
// UI language (labels below are matched per language).
const LANG = arg("--lang", "ja") === "en" ? "en" : "ja";
const TEMPLATES = ["class", "class-pattern", "class-domain", "object", "sequence", "sequence-advanced", "system-config", "software-config"];
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((p) => existsSync(p));

const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, defaultViewport: { width: 1500, height: 950 } });
const page = await browser.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(e.message));
page.on("dialog", (d) => d.accept());
await page.goto(`${BASE}?mode=visual&lang=${LANG}`, { waitUntil: "networkidle0" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = () => page.evaluate(() => window.__trellis.getText());
const renderState = () =>
  page.evaluate(() => {
    const r = window.__trellis.useApp.getState().render;
    return { pending: r.pending, error: r.errorMessage, engine: r.engineError, svg: r.svg.length };
  });
const waitRender = async () => {
  await page.waitForFunction(() => !window.__trellis.useApp.getState().render.pending, { timeout: 15000 });
  await sleep(120);
};
const undo = async () => {
  await page.keyboard.down("Control");
  await page.keyboard.press("z");
  await page.keyboard.up("Control");
  await waitRender();
};
const closeOverlays = async () => {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
};

/**
 * Operations whose PlantUML error is the correct outcome (the diagram itself
 * makes them contradictory), with the reason.
 */
const EXPECTED_ERRORS = [
  // "!! destroy the receiver" while the sample activates the same participant right after.
  { where: /select#\d+=!!$/, error: /Activate\/Deactivate already done/ },
];

const failures = [];
let checks = 0;
const record = (where, problem, extra = "") => {
  failures.push({ where, problem, extra });
  console.log(`  FAIL ${where}: ${problem}${extra ? `\n       ${extra.split("\n").join("\n       ")}` : ""}`);
};

/** Runs one operation and verifies render + undo. */
async function verify(where, operation) {
  const before = await text();
  const errorsBefore = pageErrors.length;
  await operation();
  await waitRender();
  await closeOverlays();
  await waitRender();
  checks++;
  const after = await text();
  const r = await renderState();
  if (pageErrors.length > errorsBefore) record(where, "JavaScript error", pageErrors.slice(errorsBefore).join("\n"));
  if (r.engine) record(where, "engine error", r.engine);
  const expected = EXPECTED_ERRORS.some((x) => x.where.test(where) && x.error.test(r.error ?? ""));
  if (r.error && after !== before && !expected) record(where, `PlantUML error: ${r.error}`, diff(before, after));
  if (after !== before) {
    await undo();
    const restored = await text();
    if (restored !== before) record(where, "undo did not restore the source", diff(before, restored));
  }
}

function diff(a, b) {
  const x = a.split("\n");
  const y = b.split("\n");
  const out = [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) out.push(`${i + 1}: - ${x[i] ?? ""}\n${i + 1}: + ${y[i] ?? ""}`);
  return out.slice(0, 6).join("\n");
}

/** Screen points of mapped elements by category (first `PER_KIND` of each). */
const targets = () =>
  page.evaluate((limit) => {
    const svg = document.querySelector(".preview-paper svg");
    if (!svg) return [];
    const out = [];
    const center = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const pathMid = (p) => {
      const len = p.getTotalLength();
      const pt = p.getPointAtLength(len / 2);
      const m = p.getScreenCTM();
      return { x: pt.x * m.a + pt.y * m.c + m.e, y: pt.x * m.b + pt.y * m.d + m.f };
    };
    const lineMid = (l) => {
      const r = l.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const take = (kind, els, point) => els.slice(0, limit).forEach((el, i) => out.push({ kind: `${kind}#${i + 1}`, ...point(el) }));
    take("entity", [...svg.querySelectorAll("g.entity")].filter((g) => !/^GMN|^N\d/.test(g.getAttribute("data-entity") ?? "")), (g) => center(g.querySelector("text") ?? g));
    take("note", [...svg.querySelectorAll("g.entity")].filter((g) => /^GMN|^N\d/.test(g.getAttribute("data-entity") ?? "")), center);
    take("member", [...svg.querySelectorAll("g.entity text")].slice(1), center);
    take("link", [...svg.querySelectorAll("g.link path")], pathMid);
    take("package", [...svg.querySelectorAll("g.cluster")], (g) => center(g.querySelector("text") ?? g));
    // Sequence groups (box): the bold title drawn right after the box rect, before the participants.
    const boxTitles = [];
    for (const el of svg.querySelector("g")?.children ?? []) {
      if (el.tagName.toLowerCase() === "g") break;
      if (el.tagName.toLowerCase() === "text" && el.previousElementSibling?.tagName.toLowerCase() === "rect") boxTitles.push(el);
    }
    take("group", boxTitles, center);
    take("participant", [...svg.querySelectorAll("g.participant-head")], center);
    take("message", [...svg.querySelectorAll("g.message line")], lineMid);
    take("fragment", [...svg.querySelectorAll("path")].filter((p) => p.nextElementSibling?.tagName === "rect" && p.nextElementSibling.getAttribute("fill") === "none"), center);
    return out;
  }, PER_KIND);

const TEMPLATE_LABELS = {
  ja: { class: "クラス図", "class-pattern": "クラス図 (デザインパターン)", "class-domain": "クラス図 (ドメインモデル)", object: "オブジェクト図", sequence: "シーケンス図", "sequence-advanced": "シーケンス図 (応用)", "system-config": "システム構成図", "software-config": "ソフトウェア構成図" },
  en: { class: "Class diagram", "class-pattern": "Class diagram (design pattern)", "class-domain": "Class diagram (domain model)", object: "Object diagram", sequence: "Sequence diagram", "sequence-advanced": "Sequence diagram (advanced)", "system-config": "System configuration", "software-config": "Software configuration" },
};

async function openTemplate(id) {
  await page.click(".tab-new");
  await page.waitForSelector(".template-card");
  const idx = await page.$$eval(
    ".template-card",
    (els, labels, tid) => {
      return els.findIndex((e) => e.querySelector(".template-label")?.textContent === labels[tid]);
    },
    TEMPLATE_LABELS[LANG],
    id,
  );
  const cards = await page.$$(".template-card");
  await cards[idx].click({ count: 2 });
  await waitRender();
  if (!(await page.$(".palette"))) {
    await page.keyboard.down("Control");
    await page.keyboard.press("4");
    await page.keyboard.up("Control");
  }
  await waitRender();
}

for (const id of TEMPLATES) {
  console.log(`\n=== ${id}`);
  await openTemplate(id);
  const r0 = await renderState();
  if (r0.error || r0.engine || !r0.svg) record(id, "sample does not render", r0.error ?? r0.engine ?? "empty");

  // 1) Every context-menu action on every kind of element.
  const list = await targets();
  const kinds = {};
  for (const t of list) kinds[t.kind.split("#")[0]] = (kinds[t.kind.split("#")[0]] ?? 0) + 1;
  console.log(`  targets: ${Object.entries(kinds).map(([k, n]) => `${k}×${n}`).join(", ")}`);
  for (const t of list) {
    await page.mouse.click(t.x, t.y, { button: "right" });
    const items = await page.$$eval(".context-menu .menu-item", (els) => els.map((e) => e.querySelector(".menu-label")?.textContent ?? ""));
    await closeOverlays();
    if (!items.length) {
      record(`${id} ${t.kind}`, "no context menu");
      continue;
    }
    for (let i = 0; i < items.length; i++) {
      if (/コードで表示|^Show in code$/.test(items[i])) continue;
      await verify(`${id} ${t.kind} 「${items[i]}」`, async () => {
        await page.mouse.click(t.x, t.y, { button: "right" });
        await page.waitForSelector(".context-menu", { timeout: 2000 });
        const all = await page.$$(".context-menu .menu-item");
        await all[i].click();
      });
      await page.evaluate(() => window.__trellis.useApp.getState().setTool({ kind: "select" }));
    }
    // Delete key.
    await verify(`${id} ${t.kind} Delete`, async () => {
      await page.mouse.click(t.x, t.y);
      await page.keyboard.press("Delete");
    });
    // Every choice of every drop-down in the inspector (kind, arrow, position, ...).
    await page.mouse.click(t.x, t.y);
    await sleep(80);
    const selects = await page.$$eval(".inspector select", (els) => els.map((e) => [...e.options].map((o) => o.value)));
    await closeOverlays();
    for (let s = 0; s < selects.length; s++) {
      for (const v of selects[s]) {
        await verify(`${id} ${t.kind} inspector select#${s + 1}=${v || "(none)"}`, async () => {
          await page.mouse.click(t.x, t.y);
          await sleep(80);
          await page.evaluate(
            (si, val) => {
              const el = document.querySelectorAll(".inspector select")[si];
              if (!el || el.value === val) return;
              el.value = val;
              el.dispatchEvent(new Event("change", { bubbles: true }));
            },
            s,
            v,
          );
        });
      }
    }
    // Every choice shown as a picture (kind, line shape, border, direction, ...).
    await page.mouse.click(t.x, t.y);
    await sleep(80);
    const choices = await page.$$eval(".inspector .choice, .inspector .pad-btn", (els) => els.map((e) => `${e.closest("[aria-label]")?.getAttribute("aria-label")}=${e.getAttribute("data-value")}`));
    await closeOverlays();
    for (let c = 0; c < choices.length; c++) {
      await verify(`${id} ${t.kind} inspector choice ${choices[c]}`, async () => {
        await page.mouse.click(t.x, t.y);
        await sleep(80);
        await page.evaluate((ci) => document.querySelectorAll(".inspector .choice, .inspector .pad-btn")[ci]?.click(), c);
      });
    }
  }

  // 2) Every palette part (tools excluded).
  const parts = await page.$$eval(".palette .palette-item", (els) => els.map((e) => e.getAttribute("title") ?? ""));
  for (let i = 0; i < parts.length; i++) {
    if (!/を追加$|^Add /.test(parts[i])) continue;
    await verify(`${id} palette ${parts[i]}`, async () => {
      const all = await page.$$(".palette .palette-item");
      await all[i].click();
    });
  }
  console.log(`  ${checks} checks so far, ${failures.length} failures`);
}

// 3) Syntax errors are reported on the right line.
console.log("\n=== error line reporting");
for (const at of [1, 3, 6]) {
  await page.evaluate((line) => {
    window.__trellis.applyEdit({ edits: [{ kind: "insert", before: line, lines: ["this is broken (("] }] });
  }, at);
  await waitRender();
  const err = await page.evaluate(() => window.__trellis.useApp.getState().render.errorLine);
  checks++;
  if (err !== at) record(`error line at ${at + 1}`, `reported line ${err === null ? "none" : err + 1}`);
  await undo();
}

await browser.close();
console.log(`\n${checks} operations checked, ${failures.length} failures`);
process.exit(failures.length ? 1 : 0);
