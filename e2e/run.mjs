// End-to-end UI test: drives the real UI in Microsoft Edge (headless) against
// `npm run dev`, which renders with the bundled PlantUML jar.
//
//   npm run dev            (in another terminal)
//   node e2e/run.mjs [--shots <dir>]
import puppeteer from "puppeteer-core";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// The checks select UI by its Japanese text, so the UI language is forced to Japanese.
const forceJa = (u) => (/[?&]lang=/.test(u) ? u : `${u}${u.includes("?") ? "&" : "?"}lang=ja`);
const URL = forceJa(process.env.TRELLIS_URL ?? "http://localhost:1420/?mode=visual");
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((p) => existsSync(p));
const shotsDir = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, defaultViewport: { width: 1400, height: 880 } });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
// Unsaved-changes prompts (beforeunload) are expected; accept them.
page.on("dialog", (d) => d.accept());
await page.goto(URL, { waitUntil: "networkidle0" });

const text = () => page.evaluate(() => window.__trellis.getText());
const state = (fn) => page.evaluate(fn);
const shot = async (name) => shotsDir && page.screenshot({ path: join(shotsDir, `${name}.png`) });
const waitRender = async () => {
  await page.waitForFunction(() => {
    const s = window.__trellis.useApp.getState();
    return !s.render.pending && s.render.svg.length > 0;
  }, { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 150));
};
/** Center of the first mapped element whose text matches. */
const centerOf = (selector, text) =>
  page.evaluate(
    (sel, t) => {
      const el = [...document.querySelectorAll(sel)].find((e) => (e.textContent ?? "").replace(/\s+/g, " ").includes(t));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top, left: r.left };
    },
    selector,
    text,
  );
/** Center of the class box whose title is exactly `name`. */
const entityCenter = (name) =>
  page.evaluate((n) => {
    const el = [...document.querySelectorAll(".preview-paper g.entity")].find((g) => (g.querySelector("text")?.textContent ?? "").trim() === n);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top, left: r.left };
  }, name);
const drag = async (from, to, steps = 12) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
  await new Promise((r) => setTimeout(r, 80));
  await page.mouse.up();
};

// ------------------------------------------------------------- class diagram
await waitRender();
await shot("01-class");
check("class diagram rendered", (await state(() => document.querySelectorAll(".preview-paper g.entity").length)) >= 5);

// Select + Delete (regression: Delete used to clear the name field instead).
let c = await entityCenter("雑誌");
await page.mouse.click(c.x, c.y);
await new Promise((r) => setTimeout(r, 100));
check("click selects entity", (await state(() => document.querySelector(".panel-title")?.textContent)) === "雑誌");
await page.keyboard.press("Delete");
await waitRender();
check("Delete removes the entity and its relations", !(await text()).includes("雑誌"));
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
await waitRender();
check("Ctrl+Z restores it", (await text()).includes("class 雑誌"));

// After adding an element the name field is focused once; Delete afterwards still deletes the element.
await page.click(".palette-item[title='クラスを追加']");
await waitRender();
const focused = await state(() => document.activeElement?.tagName === "INPUT");
check("new element: name field focused once", focused);
await page.keyboard.type("書店");
await page.keyboard.press("Enter");
await waitRender();
check("rename via focused name field", (await text()).includes("class 書店"));
c = await entityCenter("書店");
await page.mouse.click(c.x, c.y);
await page.keyboard.press("Delete");
await waitRender();
check("Delete after selecting removes element (not text in name field)", !(await text()).includes("書店"));

// Member drag & drop within a class (canvas).
const before = await text();
const m1 = await centerOf(".preview-paper g.entity text", "貸出可能()");
const m0 = await centerOf(".preview-paper g.entity text", "タイトル");
await drag(m1, { x: m0.x, y: m0.top + 1 });
await waitRender();
const after = await text();
check(
  "drag member up within class",
  after.indexOf("+貸出可能() : bool") < after.indexOf("+タイトル : String") && before.indexOf("+貸出可能() : bool") > before.indexOf("+タイトル : String"),
);

// Member drag to another class.
const isbn = await centerOf(".preview-paper g.entity text", "ISBN");
const target = await entityCenter("会員");
await drag(isbn, { x: target.x, y: target.y + target.h / 2 - 4 });
await waitRender();
const moved = await text();
const movedOk = /class 会員 \{[\s\S]*\+ISBN : String[\s\S]*?\}/.test(moved) && !/class 書籍 \{\s*\+ISBN/.test(moved);
check("drag member to another class", movedOk);
if (!movedOk) console.log(moved);
await shot("02-member-moved");

// Ctrl+click multi-select and batch color.
const a = await entityCenter("書籍");
const b = await entityCenter("会員");
await page.mouse.click(a.x, a.y);
await page.keyboard.down("Control");
await page.mouse.click(b.x, b.y);
await page.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 100));
check("ctrl+click selects two", (await state(() => window.__trellis.useApp.getState().multi.length)) === 2);
await page.click(".swatch[title='#FFE0B2']");
await waitRender();
const colored = await text();
const colorOk = /class 書籍 #FFE0B2/.test(colored) && /class 会員 #FFE0B2/.test(colored);
check("batch color applied to both", colorOk);
if (!colorOk) console.log(colored, await state(() => JSON.stringify(window.__trellis.useApp.getState().multi)));
await shot("03-multi-color");

// Class relations by mouse: draw from a connection point, re-attach an end with its ●.
await page.keyboard.press("Escape");
const relBase = await text();
const books = await entityCenter("書籍");
await page.mouse.move(books.x, books.y);
await new Promise((r) => setTimeout(r, 100));
const connectHandles = await page.$$eval(".grab-handle.connect", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
check("hovering a class shows connection points", connectHandles.length === 4, `${connectHandles.length}`);
const member = await entityCenter("会員");
await drag(connectHandles.sort((p, q) => q.x - p.x)[0], member);
await waitRender();
check("dragging a connection point draws a relation", /^書籍 \S+ 会員$/m.test(await text()));
check("drawn from the right ●, the target is placed to the right", /^書籍 -right- 会員$/m.test(await text()));
// The label editor opened on the new line; leave it as is.
if (await page.$("input.inline-editor")) await page.keyboard.press("Escape");
await page.mouse.move(5, 300); // off the target class, so the selection's handles show
await new Promise((r) => setTimeout(r, 150));
const endHandles = await page.$$eval(".grab-handle.end", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { title: e.title, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
check("selected relation shows ● on both ends", endHandles.length === 2, `${endHandles.length}`);
const toEnd = endHandles.find((h) => h.title.includes("接続先"));
const magazine = await entityCenter("雑誌");
if (toEnd) await drag(toEnd, magazine);
await waitRender();
const reattached = await text();
check("dragging the ● end re-attaches the relation", /^書籍 \S+ 雑誌$/m.test(reattached) && !/^書籍 \S+ 会員$/m.test(reattached), reattached.split("\n").filter((l) => l.startsWith("書籍")).join(" | ") + ` handles=${JSON.stringify(endHandles)}`);
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.press("z");
await page.keyboard.up("Control");
await waitRender();
check("undo removes the drawn relation", (await text()) === relBase);

// "ここから関係を引く" starts the connection from that class.
await page.mouse.click(books.x, books.y, { button: "right" });
const fromIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("ここから関係を引く")));
(await page.$$(".context-menu .menu-item"))[fromIdx].click();
await new Promise((r) => setTimeout(r, 100));
await page.mouse.move(member.x - 30, member.y);
await new Promise((r) => setTimeout(r, 100));
check("context menu connection starts at the class (rubber band shown)", !!(await page.$(".rubber-band line")));
await page.mouse.click(member.x, member.y);
await waitRender();
check("one click on the target adds the relation", /^書籍 \S+ 会員$/m.test(await text()));
check("tool returns to select afterwards", (await state(() => window.__trellis.useApp.getState().tool.kind)) === "select");
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
await waitRender();

// Marquee selection over the whole diagram.
const paper = await centerOf(".preview-paper", "");
await page.mouse.click(paper.left - 20, paper.top - 20);
await drag({ x: paper.left - 20, y: paper.top - 20 }, { x: paper.left + paper.w + 20, y: paper.top + paper.h + 20 });
const marqueeCount = await state(() => window.__trellis.useApp.getState().multi.length);
check("marquee selects many items", marqueeCount >= 5, `${marqueeCount} selected`);
await shot("04-marquee");
await page.keyboard.press("Escape");

// ------------------------------------------------------------ tabs + sequence
await page.click(".tab-new");
await page.waitForSelector(".template-card");
const seqCard = await page.$$eval(".template-card", (els) => els.findIndex((e) => e.textContent?.startsWith("シーケンス図オブジェクト間")));
const cards = await page.$$(".template-card");
await cards[seqCard].click();
await new Promise((r) => setTimeout(r, 600));
await shot("05-template-dialog");
await cards[seqCard].click({ count: 2 });
await waitRender();
check("new tab opened", (await state(() => window.__trellis.useApp.getState().docs.length)) === 2);
await shot("06-sequence");

// Drag participant DB (by its head) to the first position.
const dbHead = await centerOf(".preview-paper g.participant-head", "DB");
const userHead = await centerOf(".preview-paper g.participant-head", "利用者");
await drag(dbHead, { x: userHead.left - 10, y: userHead.y });
await waitRender();
const seqText = await text();
check("drag participant reorders declarations", seqText.indexOf("database DB") < seqText.indexOf("actor 利用者"));

// Drag the last message to the top.
const lastMsg = await centerOf(".preview-paper g.message", "会員情報");
const firstMsg = await centerOf(".preview-paper g.message", "ログイン");
await drag(lastMsg, { x: firstMsg.x, y: firstMsg.top - 4 });
await waitRender();
const seqText2 = await text();
check("drag message reorders lines", seqText2.indexOf("DB --> Web : 会員情報") < seqText2.indexOf("利用者 -> Web : ログイン"));
await shot("07-sequence-reordered");

// --- sequence UX: draw at a height, provisional arrow while moving, ● handles.
const lifeX = (name) =>
  page.evaluate((n) => {
    const g = [...document.querySelectorAll(".preview-paper g.participant-head")].find((e) => (e.textContent ?? "").trim() === n);
    const r = g.getBoundingClientRect();
    return r.left + r.width / 2;
  }, name);
const msgY = (label) =>
  page.evaluate((l) => {
    const g = [...document.querySelectorAll(".preview-paper g.message")].find((e) => (e.textContent ?? "").includes(l));
    const r = g.querySelector("line").getBoundingClientRect();
    return r.top + r.height / 2;
  }, label);

// Draw a new message between "ログイン" and "会員を検索".
const yMid = ((await msgY("ログイン")) + (await msgY("会員を検索"))) / 2;
const syncIdx = await page.$$eval(".palette-item .palette-label", (els) => els.findIndex((e) => e.textContent === "同期メッセージ"));
await (await page.$$(".palette-item"))[syncIdx].click();
await page.mouse.move(await lifeX("利用者"), yMid);
await page.mouse.down();
for (let i = 1; i <= 10; i++) await page.mouse.move((await lifeX("利用者")) + (((await lifeX("DB")) - (await lifeX("利用者"))) * i) / 10, yMid + 3);
check("drawing shows a provisional arrow", !!(await page.$(".drop-arrow")));
await shot("12-draw-message");
await page.mouse.up();
await waitRender();
await page.keyboard.press("Escape");
const drawn = await text();
check(
  "new message inserted where it was drawn",
  /ログイン\(ID, パスワード\)\n(activate Web\n)?利用者 -> DB : メッセージ\n/.test(drawn) || /ログイン[^\n]*\n[^\n]*\n?利用者 -> DB : メッセージ\nWeb -> DB : 会員を検索/.test(drawn),
);
if (!drawn.includes("利用者 -> DB : メッセージ")) console.log(drawn);

// Moving a message previews it between its own participants (no full-width line).
const kensaku = await centerOf(".preview-paper g.message", "会員を検索");
await page.mouse.move(kensaku.x, kensaku.y);
await page.mouse.down();
for (let i = 1; i <= 8; i++) await page.mouse.move(kensaku.x, kensaku.y + i * 6);
check("moving shows a provisional arrow, not a full-width line", !!(await page.$(".drop-arrow")) && !(await page.$(".drop-line")));
await shot("13-move-message");
await page.keyboard.press("Escape");
await page.mouse.up();

// ● handle on the arrow end: re-attach "会員を検索" (Web -> DB) to 利用者.
const k2y = await msgY("会員を検索");
await page.mouse.click(kensaku.x, k2y);
await new Promise((r) => setTimeout(r, 200));
const handlesShown = await page.$$eval(".grab-handle", (els) => els.length);
check("selected message shows ● handles on both ends", handlesShown === 2);
const toHandle = await page.evaluate(() => {
  const r = document.querySelector(".grab-handle[title*='送信先']").getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
const userX = await lifeX("利用者");
await drag(toHandle, { x: userX + 2, y: toHandle.y });
await waitRender();
check("dragging the ● handle re-attaches the message", (await text()).includes("Web -> 利用者 : 会員を検索"));
await shot("14-reattached");

// --- Queue / control participants are valid targets for the ● handle.
for (const label of ["キュー", "制御"]) {
  const idx = await page.$$eval(".palette-item .palette-label", (els, l) => els.findIndex((e) => e.textContent === l), label);
  await (await page.$$(".palette-item"))[idx].click();
  await waitRender();
}
await page.keyboard.press("Escape");
for (const target of ["キュー", "制御"]) {
  const ky = await msgY("会員を検索");
  const kc = await centerOf(".preview-paper g.message", "会員を検索");
  await page.mouse.click(kc.x, ky);
  await new Promise((r) => setTimeout(r, 200));
  const h = await page.evaluate(() => {
    const r = document.querySelector(".grab-handle[title*='送信先']").getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await drag(h, { x: (await lifeX(target)) + 2, y: h.y });
  await waitRender();
  check(`re-attach a message to a ${target} participant`, (await text()).includes(`Web -> ${target} : 会員を検索`));
}
await shot("15-queue-control");

// --- Marquee several messages, wrap them in a loop from the context menu.
const msgBox = (label) =>
  page.evaluate((l) => {
    const g = [...document.querySelectorAll(".preview-paper g.message")].find((e) => (e.textContent ?? "").includes(l));
    const r = g.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  }, label);
const yTop = (await msgBox("ログイン")).top - 4;
const yBottom = (await msgBox("メッセージ")).bottom + 4;
const paper3 = await centerOf(".preview-paper", "");
await page.mouse.click(paper3.left - 15, yTop);
await drag({ x: paper3.left - 15, y: yTop }, { x: paper3.left + paper3.w + 15, y: yBottom });
const selectedMsgs = await state(() => window.__trellis.useApp.getState().multi.filter((s) => s.type === "message").length);
check("marquee selects the two messages", selectedMsgs === 2, `${selectedMsgs}`);
const login = await centerOf(".preview-paper g.message", "ログイン");
await page.mouse.click(login.x, login.y, { button: "right" });
await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
const loopIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("loop")));
check("context menu offers wrapping the selection", loopIdx >= 0);
if (loopIdx >= 0) await (await page.$$(".context-menu .menu-item"))[loopIdx].click();
await waitRender();
const wrapped = await text();
const wrapOk = /loop 繰り返し\n  利用者 -> Web : ログイン[^\n]*\n  activate Web\n  利用者 -> DB : メッセージ\nend/.test(wrapped);
check("selected messages wrapped in loop", wrapOk);
if (!wrapOk) console.log(wrapped);
await shot("16-wrapped-loop");

// --- Notes go where they were requested, not to the bottom.
await page.keyboard.press("Escape");
const yNote = (await msgY("会員情報")) + 8;
await page.mouse.click(await lifeX("利用者"), yNote, { button: "right" });
await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
const noteIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("ここにノートを付ける")));
if (noteIdx >= 0) await (await page.$$(".context-menu .menu-item"))[noteIdx].click();
await waitRender();
await page.keyboard.press("Escape");
check("participant note inserted at the clicked height", (await text()).includes("DB --> Web : 会員情報\nnote right of 利用者 : メモ"));
const kai = await centerOf(".preview-paper g.message", "会員情報");
await page.mouse.click(kai.x, kai.y, { button: "right" });
await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
const mnIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("このメッセージにノート")));
if (mnIdx >= 0) await (await page.$$(".context-menu .menu-item"))[mnIdx].click();
await waitRender();
await page.keyboard.press("Escape");
check("message note attached right after the message", (await text()).includes("DB --> Web : 会員情報\nnote right : メモ"));
await shot("17-notes-placed");

// --- Select the loop frame and delete it: the frame goes, the messages stay.
await page.keyboard.press("Escape");
const loopTab = await page.evaluate(() => {
  const p = [...document.querySelectorAll(".preview-paper svg path")].find(
    (x) => x.nextElementSibling?.tagName === "rect" && x.nextElementSibling.getAttribute("fill") === "none",
  );
  const r = p.getBoundingClientRect();
  return { x: r.left + 12, y: r.top + r.height / 2 };
});
await page.mouse.click(loopTab.x, loopTab.y);
await new Promise((r) => setTimeout(r, 150));
check("clicking the loop tab selects the fragment", (await state(() => document.querySelector(".panel-subtitle")?.textContent ?? "")).includes("複合フラグメント"));
await shot("18-fragment-selected");
const beforeUnwrap = await text();
await page.keyboard.press("Delete");
await waitRender();
const afterUnwrap = await text();
check(
  "Delete removes only the loop frame",
  !afterUnwrap.includes("loop 繰り返し") &&
    afterUnwrap.includes("\n利用者 -> Web : ログイン(ID, パスワード)\nactivate Web\n利用者 -> DB : メッセージ\n") &&
    beforeUnwrap.split("\n").length - afterUnwrap.split("\n").length === 2,
);

// Switching tabs keeps each document.
await page.click(".tab:not(.active)");
await waitRender();
check("switch back to first tab", (await text()).includes("図書館システム"));
await page.keyboard.down("Control");
await page.keyboard.press("Tab");
await page.keyboard.up("Control");
await waitRender();
check("Ctrl+Tab cycles tabs", (await text()).includes("ログイン処理"));

// ------------------------------------------------------------- styles
// Back on the class diagram tab: toggle "手書き風" in the style panel.
await page.click(".tab:not(.active)");
await waitRender();
await page.click(".side-tabs button:nth-child(2)");
const sourceBefore = await text();
const hw = await page.$$eval(".style-panel .toggle", (els) => els.findIndex((e) => e.textContent?.includes("手書き風")));
await (await page.$$(".style-panel .toggle"))[hw].click();
await waitRender();
const rendered = await state(() => window.__trellis.useApp.getState().render);
check("style toggle renders without PlantUML warning", !/Please(&#160;|\s)use/.test(rendered.svg) && rendered.svg.length > 0);
check("style is applied but the file is not modified", rendered.renderedText.includes("!option handwritten true") && (await text()) === sourceBefore);
await shot("08-style-handwritten");
await page.click(".side-tabs button:nth-child(1)");
const cls = await entityCenter("雑誌");
await page.mouse.click(cls.x, cls.y);
await new Promise((r) => setTimeout(r, 150));
check("selection still maps correctly with injected style lines", (await state(() => document.querySelector(".panel-title")?.textContent)) === "雑誌");

// Remembered across reloads (stored per diagram type).
await page.reload({ waitUntil: "networkidle0" });
await waitRender();
check(
  "style remembered after reload",
  await state(() => window.__trellis.useApp.getState().render.renderedText.includes("!option handwritten true")),
);

// ------------------------------------------------------- empty diagram start
await page.click(".tab-new");
await page.waitForSelector(".template-card.blank");
await page.click(".template-card.blank");
await page.keyboard.down("Control");
await page.keyboard.press("4");
await page.keyboard.up("Control");
await page.waitForSelector(".start-screen", { timeout: 5000 }).catch(() => {});
check("empty diagram shows the start screen", !!(await page.$(".start-screen")));
check("no error shown for an empty diagram", !(await state(() => document.querySelector(".statusbar .status-item.error"))));
const paletteBefore = await page.$$eval(".palette-item .palette-label", (els) => els.map((e) => e.textContent));
check("palette offers class elements even before anything exists", paletteBefore.includes("クラス") && paletteBefore.includes("ノート"));
await shot("09-start-screen");
const choice = await page.$$eval(".start-choice", (els) => els.findIndex((e) => e.textContent?.startsWith("クラス図")));
await (await page.$$(".start-choice"))[choice].click();
await waitRender();
check("start screen inserts a class", (await text()).includes("class クラス1"));
check("start screen disappears", !(await page.$(".start-screen")));

// Note attached to the selected class, then edited on the canvas.
const k1 = await entityCenter("クラス1");
await page.mouse.click(k1.x, k1.y);
const noteBtn = await page.$$eval(".palette-item .palette-label", (els) => els.findIndex((e) => e.textContent === "ノート"));
await (await page.$$(".palette-item"))[noteBtn].click();
await waitRender();
check("note attached to selected class", (await text()).includes("note right of クラス1 : メモ"));
const noteEl = await centerOf(".preview-paper g.entity", "メモ");
await page.mouse.click(noteEl.x, noteEl.y, { count: 2 });
await page.waitForSelector("textarea.inline-editor", { timeout: 3000 }).catch(() => {});
check("double-click note opens multi-line editor", !!(await page.$("textarea.inline-editor")));
await page.keyboard.type("責務を書く");
await page.keyboard.down("Shift");
await page.keyboard.press("Enter");
await page.keyboard.up("Shift");
await page.keyboard.type("2行目");
await page.keyboard.press("Enter");
await waitRender();
check("note text edited (multi-line)", /note right of クラス1\n\s+責務を書く\n\s+2行目\nend note/.test(await text()));

// Context menu on a class → add attribute.
const k2 = await entityCenter("クラス1");
await page.mouse.click(k2.x, k2.y, { button: "right" });
await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
await shot("10-context-menu");
const attrIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("属性を追加")));
check("context menu offers class actions", attrIdx >= 0);
if (attrIdx >= 0) await (await page.$$(".context-menu .menu-item"))[attrIdx].click();
await waitRender();
check("context menu action applied", ((await text()).match(/\+属性 : 型/g) ?? []).length === 2);

// Context menu on empty canvas → add class.
const paper2 = await centerOf(".preview-paper", "");
await page.mouse.click(paper2.left - 30, paper2.top + 10, { button: "right" });
await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
const addIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("クラスを追加")));
check("empty-canvas menu offers adding a class", addIdx >= 0);
if (addIdx >= 0) await (await page.$$(".context-menu .menu-item"))[addIdx].click();
await waitRender();
check("class added from context menu", /class Class\b/.test(await text()));

// Palette search.
await page.type(".palette-search input", "継承");
const found = await page.$$eval(".palette-item .palette-label", (els) => els.map((e) => e.textContent));
check("palette search filters items", found.includes("継承 (汎化)") && !found.includes("クラス"));
await page.click(".palette-search .mini-btn");

// Other ways to start: a non-UML family, and switching the palette type first.
const startFresh = async () => {
  await page.click(".tab-new");
  await page.waitForSelector(".template-card.blank");
  await page.click(".template-card.blank");
  await page.waitForSelector(".start-choice", { timeout: 5000 });
};
await startFresh();
const mm = await page.$$eval(".start-choice", (els) => els.findIndex((e) => e.textContent?.startsWith("マインドマップ")));
await (await page.$$(".start-choice"))[mm].click();
await waitRender();
check("start a mind map (replaces @startuml block)", (await text()).trimStart().startsWith("@startmindmap") && (await state(() => window.__trellis.useApp.getState().render.svg.length)) > 0);

await startFresh();
await page.select(".palette-type", "sequence");
const actorIdx = await page.$$eval(".palette-item .palette-label", (els) => els.findIndex((e) => e.textContent === "アクター"));
await (await page.$$(".palette-item"))[actorIdx].click();
await waitRender();
check("palette type switch lets you add sequence parts to an empty diagram", (await text()).includes("actor アクター"));
await shot("11-sequence-from-palette");

// ------------------------------------------------------------------ packages
await page.click(".tab-new");
await page.waitForSelector(".template-card");
const patIdx = await page.$$eval(".template-card", (els) => els.findIndex((e) => e.querySelector(".template-label")?.textContent === "クラス図 (デザインパターン)"));
await (await page.$$(".template-card"))[patIdx].click({ count: 2 });
await waitRender();
const pkgLabel = () => centerOf(".preview-paper g.cluster text", "通知");
let pl = await pkgLabel();
await page.mouse.click(pl.x, pl.y);
await new Promise((r) => setTimeout(r, 100));
check("clicking a package label selects the package", (await state(() => window.__trellis.useApp.getState().selection?.type)) === "package");
const insidePkg = await state(() => {
  const r = document.querySelector(".preview-paper g.cluster").getBoundingClientRect();
  const ents = [...document.querySelectorAll(".preview-paper g.entity")].map((g) => g.getBoundingClientRect());
  // An empty spot inside the frame (not on a class).
  for (let y = r.top + 30; y < r.bottom - 4; y += 4) for (let x = r.left + 4; x < r.right - 4; x += 4) if (!ents.some((e) => x >= e.left && x <= e.right && y >= e.top && y <= e.bottom)) return { x, y };
  return null;
});
await page.keyboard.press("Escape");
if (insidePkg) await page.mouse.click(insidePkg.x, insidePkg.y);
await new Promise((r) => setTimeout(r, 100));
check("clicking empty space inside a package selects it", (await state(() => window.__trellis.useApp.getState().selection?.type)) === "package");

await page.mouse.click(pl.x, pl.y, { count: 2 });
await page.waitForSelector("input.inline-editor");
await page.keyboard.type("通知層");
await page.keyboard.press("Enter");
await waitRender();
check("double-click renames the package", /^package "?通知層"? \{$/m.test(await text()));

// Drag a class into the package, then back out.
pl = await centerOf(".preview-paper g.cluster text", "通知層");
await drag(await entityCenter("画面表示"), pl);
await waitRender();
check("dragging a class onto a package moves it inside", /package "?通知層"? \{[\s\S]*class 画面表示 \{[\s\S]*?\n\}/.test(await text()) && /^  class 画面表示 \{$/m.test(await text()));
const paperBox = await centerOf(".preview-paper", "");
await drag(await entityCenter("画面表示"), { x: paperBox.left + paperBox.w - 6, y: paperBox.top + paperBox.h - 6 });
await waitRender();
check("dragging it out of the package moves it to the top level", /^class 画面表示 \{$/m.test(await text()));

// Wrap two classes in a new package, then remove only the frame with Delete.
const sensor = await entityCenter("温度センサー");
await page.mouse.click(sensor.x, sensor.y);
await page.keyboard.down("Control");
const logger = await entityCenter("ログ記録");
await page.mouse.click(logger.x, logger.y);
await page.keyboard.up("Control");
await page.mouse.click(logger.x, logger.y, { button: "right" });
const wrapIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("新しいパッケージで囲む")));
check("multi-selection offers wrapping in a package", wrapIdx >= 0);
await (await page.$$(".context-menu .menu-item"))[wrapIdx].click();
await waitRender();
const pkgWrapped = await text();
check("selected classes wrapped in a new package", /package パッケージ \{\n  class 温度センサー \{[\s\S]*  class ログ記録 \{[\s\S]*?\n\}/.test(pkgWrapped));
check("the source still renders", !(await state(() => window.__trellis.useApp.getState().render.errorMessage)));
await shot("12-packages");
await page.mouse.move(5, 300);
await page.evaluate(() => document.querySelector(".preview-scroll").focus());
await page.keyboard.press("Delete");
await waitRender();
const unwrapped = await text();
check("Delete removes only the package frame", !unwrapped.includes("package パッケージ") && /^class 温度センサー \{$/m.test(unwrapped) && /^class ログ記録 \{$/m.test(unwrapped));

// ------------------------------------------------------- sequence groups (box)
await page.click(".tab-new");
await page.waitForSelector(".template-card");
const advIdx = await page.$$eval(".template-card", (els) => els.findIndex((e) => e.querySelector(".template-label")?.textContent === "シーケンス図 (応用)"));
await (await page.$$(".template-card"))[advIdx].click({ count: 2 });
await waitRender();
const noError = () => state(() => !window.__trellis.useApp.getState().render.errorMessage);
const groupTitle = (t) => centerOf(".preview-paper > svg > g > text", t);
let gt = await groupTitle("注文システム");
await page.mouse.click(gt.x, gt.y);
await new Promise((r) => setTimeout(r, 100));
check("clicking a group title selects the group", (await state(() => document.querySelector(".panel-subtitle")?.textContent ?? "")).includes("グループ"));
await page.mouse.click(gt.x, gt.y, { count: 2 });
await page.waitForSelector("input.inline-editor");
await page.keyboard.type("サーバ側");
await page.keyboard.press("Enter");
await waitRender();
check("double-click renames the group", /^box "サーバ側" #EEF4FF$/m.test(await text()) && (await noError()));

const headOf = (t) => centerOf(".preview-paper g.participant-head", t);
const inv = await headOf("在庫DB");
await drag(await headOf("画面"), { x: inv.x - 2, y: inv.y });
await waitRender();
check("dragging a participant into the group moves its declaration inside", /box "サーバ側" #EEF4FF\n(  .*\n)*  boundary 画面\n(  .*\n)*end box/.test(await text()) && (await noError()));
const paperS = await centerOf(".preview-paper", "");
await drag(await headOf("在庫DB"), { x: paperS.left + 4, y: (await headOf("顧客")).y });
await waitRender();
check("dragging it outside the group takes it out", /^database 在庫DB$/m.test(await text()) && (await noError()));

const cust = await headOf("顧客");
await page.mouse.click(cust.x, cust.y, { button: "right" });
const grpIdx = await page.$$eval(".context-menu .menu-item", (els) => els.findIndex((e) => e.textContent?.includes("新しいグループで囲む")));
await (await page.$$(".context-menu .menu-item"))[grpIdx].click();
await waitRender();
check("context menu wraps a participant in a new group", /^box "グループ"\n  actor 顧客\nend box$/m.test(await text()) && (await noError()));
await shot("14-sequence-groups");
await page.evaluate(() => document.querySelector(".preview-scroll").focus());
await page.keyboard.press("Delete");
await waitRender();
const ungrouped = await text();
check("Delete removes only the group frame", !/box "グループ"/.test(ungrouped) && /^actor 顧客$/m.test(ungrouped) && (await noError()));

// ------------------------------------------- system configuration (deployment)
await page.click(".tab-new");
await page.waitForSelector(".template-card");
const sysIdx = await page.$$eval(".template-card", (els) => els.findIndex((e) => e.querySelector(".template-label")?.textContent === "システム構成図"));
check("new diagram dialog offers the system configuration template", sysIdx >= 0);
await (await page.$$(".template-card"))[sysIdx].click({ count: 2 });
await waitRender();
check("system configuration opens in direct editing", (await state(() => window.__trellis.useApp.getState().mode)) === "visual" && (await state(() => document.querySelectorAll(".preview-paper g.entity").length)) === 7);
const web = await entityCenter("Webサーバ");
await page.mouse.click(web.x, web.y);
await new Promise((r) => setTimeout(r, 100));
const sysPanel = await state(() => ({ title: document.querySelector(".panel-title")?.textContent, labels: [...document.querySelectorAll(".inspector .field-label")].map((l) => l.textContent ?? "") }));
check("clicking an element selects it (with border settings)", sysPanel.title === "Webサーバ" && sysPanel.labels.some((l) => l.includes("枠線の種類")), JSON.stringify(sysPanel));

// Add a node from the palette, then drag it into the data center frame.
const nodeIdx = await page.$$eval(".palette-item", (els) => els.findIndex((e) => e.querySelector(".palette-label")?.textContent === "ノード"));
await (await page.$$(".palette-item"))[nodeIdx].click();
await waitRender();
check("palette adds a node", /^node ノード$/m.test(await text()) && (await noError()));
await drag(await entityCenter("ノード"), await centerOf(".preview-paper g.cluster text", "データセンター"));
await waitRender();
check("dragging an element onto a frame moves it inside", /rectangle "データセンター" as DC #DAE8FC;line:6C8EBF \{[\s\S]*\n {2}node ノード\n\}/.test(await text()) && (await noError()));

// Draw an arrow from a connection point.
await page.keyboard.press("Escape");
const dbServer = await entityCenter("DBサーバ");
const nodeBox = await entityCenter("ノード");
await page.mouse.move(nodeBox.x, nodeBox.y);
await new Promise((r) => setTimeout(r, 100));
const sysHandles = await page.$$eval(".grab-handle.connect", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
if (sysHandles.length && dbServer) await drag(sysHandles[0], dbServer);
await waitRender();
check("dragging a connection point draws an arrow", /^ノード -(right|left|up|down)-> DB$/m.test(await text()) && (await noError()));

// Select the frame and make its border dashed from the inspector.
const dev = await centerOf(".preview-paper g.cluster text", "データセンター");
await page.mouse.click(dev.x, dev.y);
await new Promise((r) => setTimeout(r, 100));
await page.click('.inspector .choice-grid[aria-label="枠線の種類"] .choice[data-value="dashed"]');
await waitRender();
check("frame border can be made dashed (background kept)", /^rectangle "データセンター" as DC #DAE8FC;line:6C8EBF;line\.dashed \{$/m.test(await text()) && (await noError()));
await shot("15-system-config");

// ------------------------------------------------------- intuitive editing
const paletteCenter = (label) =>
  page.$$eval(
    ".palette-item",
    (els, l) => {
      const el = els.find((x) => x.querySelector(".palette-label")?.textContent === l);
      if (!el) return null;
      el.scrollIntoView({ block: "nearest" });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    label,
  );
const toolState = () => state(() => window.__trellis.useApp.getState().tool);
const openSample = async (label) => {
  await page.click(".tab-new");
  await page.waitForSelector(".template-card");
  const idx = await page.$$eval(".template-card", (els, l) => els.findIndex((e) => e.querySelector(".template-label")?.textContent === l), label);
  await (await page.$$(".template-card"))[idx].click({ count: 2 });
  await waitRender();
};

// A relation tool picked with one click draws once, then selection is back.
await openSample("クラス図");
let pc = await paletteCenter("単方向関連");
await page.mouse.click(pc.x, pc.y);
await drag(await entityCenter("書籍"), await entityCenter("会員"));
await waitRender();
check("one click on a tool draws one relation", /^書籍 -(right|left|up|down)-> 会員$/m.test(await text()) && (await toolState()).kind === "select");
// The label editor opens right after drawing: type and press Enter.
const labelEditor = await page.waitForSelector("input.inline-editor", { timeout: 3000 }).catch(() => null);
check("the label editor opens right after drawing a line", !!labelEditor);
if (labelEditor) {
  await page.keyboard.type("所蔵");
  await page.keyboard.press("Enter");
  await waitRender();
}
check("typing the label right away writes it", /^書籍 -(right|left|up|down)-> 会員 : 所蔵$/m.test(await text()));
await page.click('.inspector .direction-pad .pad-btn[data-value="down"]');
await waitRender();
check("the direction can be changed from the panel", /^書籍 -down-> 会員 : 所蔵$/m.test(await text()) && (await noError()));
// Double-click keeps it for several drawings until Esc.
pc = await paletteCenter("依存");
await page.mouse.click(pc.x, pc.y, { count: 2 });
const lockShown = !!(await page.$(".palette-item.active .palette-lock"));
await drag(await entityCenter("雑誌"), await entityCenter("会員"));
await waitRender();
await drag(await entityCenter("資料"), await entityCenter("会員"));
await waitRender();
const sticky = await toolState();
check("double-click on a tool keeps it (lock shown) for several relations", lockShown && /^雑誌 \.\w+\.> 会員$/m.test(await text()) && /^資料 \.\w+\.> 会員$/m.test(await text()) && sticky.kind === "relation" && sticky.sticky === true);
// The first Esc closes the label editor of the last line, the next one ends the tool.
if (await page.$("input.inline-editor")) await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
check("Esc ends the locked tool", (await toolState()).kind === "select");

// Copy / paste / duplicate.
const focusCanvas = () => page.evaluate(() => document.querySelector(".preview-scroll").focus());
const ctrl = async (key) => {
  await page.keyboard.down("Control");
  await page.keyboard.press(key);
  await page.keyboard.up("Control");
};
let ec = await entityCenter("書籍");
await page.mouse.click(ec.x, ec.y);
await focusCanvas();
await ctrl("d");
await waitRender();
check(
  "Ctrl+D duplicates the class with its members (selected)",
  /^class 書籍2 \{\n {2}\+ISBN : String\n\}$/m.test(await text()) && (await state(() => window.__trellis.useApp.getState().selection?.id)) === "書籍2" && (await noError()),
);
ec = await entityCenter("会員");
await page.mouse.click(ec.x, ec.y);
await focusCanvas();
await ctrl("c");
await page.mouse.click(5, 300);
await focusCanvas();
await ctrl("v");
await waitRender();
check("Ctrl+C then Ctrl+V pastes a copy", /^class 会員2 \{$/m.test(await text()) && (await noError()));

// Arrow keys: the direction of a relation.
await page.evaluate(() => {
  const s = window.__trellis.useApp.getState();
  const line = window.__trellis.getText().split("\n").findIndex((l) => l.startsWith("会員 "));
  s.select({ type: "relation", line });
});
await focusCanvas();
await page.keyboard.press("ArrowLeft");
await waitRender();
check("an arrow key sets where the target of a relation goes", /^会員 "1" o-left- "0\.\.\*" 資料 : 借りる$/m.test(await text()) && (await noError()));

// Double-click on empty space adds a class there.
const emptySpot = await page.evaluate(() => {
  const paper = document.querySelector(".preview-paper svg").getBoundingClientRect();
  for (let y = paper.top + 40; y < paper.bottom - 10; y += 8)
    for (let x = paper.left + 10; x < paper.right - 10; x += 8) {
      const el = document.elementFromPoint(x, y);
      if (el?.closest(".preview-paper") && !el.closest("g.entity, g.link, g.cluster, text")) return { x, y };
    }
  return null;
});
const classesBefore = (await text()).match(/^class /gm)?.length ?? 0;
if (emptySpot) await page.mouse.click(emptySpot.x, emptySpot.y, { count: 2 });
await waitRender();
check("double-click on empty space adds a class", ((await text()).match(/^class /gm)?.length ?? 0) === classesBefore + 1 && /^class Class \{$/m.test(await text()));
await page.keyboard.press("Escape");

// Sequence: draw a message from a participant without picking a tool.
await openSample("シーケンス図");
const seqUser = await headOf("利用者");
const seqDb = await headOf("DB");
const seqLast = await centerOf(".preview-paper g.message", "エラー表示");
// Hovering the head shows no point; hovering the dashed lifeline shows one at the pointer's height.
await page.mouse.move(seqUser.x, seqUser.y);
await new Promise((r) => setTimeout(r, 120));
const onHead = (await page.$$(".grab-handle.connect")).length;
const lifeY = seqLast.y + 30;
await page.mouse.move(seqUser.x, lifeY);
await new Promise((r) => setTimeout(r, 120));
const seqHandles = await page.$$eval(".grab-handle.connect", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
check("the ● appears on the lifeline at the pointer's height (not on the head)", onHead === 0 && seqHandles.length === 1 && Math.abs(seqHandles[0].y - lifeY) < 3, `${onHead} ${JSON.stringify(seqHandles)} y=${lifeY}`);
if (seqHandles[0]) await drag(seqHandles[0], { x: seqDb.x, y: lifeY }, 16);
await waitRender();
const seqDrawn = await text();
check("dragging from a participant adds a message where it is dropped", /エラー表示\n(\s*end\n)?(deactivate Web\n)?\s*利用者 -> DB : メッセージ/.test(seqDrawn) && (await noError()), seqDrawn.split("\n").slice(-6).join(" | "));
await page.waitForSelector("input.inline-editor", { timeout: 3000 }).catch(() => null);
await page.keyboard.type("認証");
await page.keyboard.press("Enter");
await waitRender();
check("a drawn message gets its label typed right away", /^\s*利用者 -> DB : 認証$/m.test(await text()));

// Drag a participant from the palette between two others.
const webHead = await headOf("Webアプリ");
await drag(await paletteCenter("参加者"), { x: (seqUser.x + webHead.x) / 2, y: webHead.y }, 16);
await waitRender();
const placed = await text();
check(
  "dropping a participant from the palette inserts it at that position",
  placed.indexOf("actor 利用者") < placed.indexOf("participant 参加者") && placed.indexOf("participant 参加者") < placed.indexOf('participant "Webアプリ" as Web') && (await noError()),
);
check("the dropped participant is selected", (await state(() => window.__trellis.useApp.getState().selection?.id)) === "参加者");

// Drop a loop on a message: it wraps that message.
const queryMsg = await centerOf(".preview-paper g.message", "会員を検索");
await drag(await paletteCenter("繰り返し loop"), queryMsg, 16);
await waitRender();
const looped = await text();
check("dropping a loop on a message wraps it", /\nloop .+\n\s+Web -> DB : 会員を検索\n\s*end\n/.test(looped) && (await noError()), looped.replace(/\n/g, " | "));

// Several selected messages are moved together.
await page.keyboard.press("Escape");
const msgAt = (label) => centerOf(".preview-paper g.message", label);
let mc = await msgAt("トップ画面");
await page.mouse.click(mc.x, mc.y);
await page.keyboard.down("Control");
mc = await msgAt("エラー表示");
await page.mouse.click(mc.x, mc.y);
await page.keyboard.up("Control");
const topMsg = await msgAt("ログイン");
{
  // While dragging, the preview already shows both messages moving.
  const from = await msgAt("トップ画面");
  const to = { x: topMsg.x, y: topMsg.y - 20 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12);
  await new Promise((r) => setTimeout(r, 80));
  const mid = await state(() => ({ arrows: document.querySelectorAll(".rubber-band .drop-arrow").length, dimmed: document.querySelectorAll(".preview-paper g.message.tr-dragging").length }));
  check("the drag preview shows every selected message moving", mid.arrows === 2 && mid.dimmed === 2, JSON.stringify(mid));
  await page.mouse.up();
}
await waitRender();
const groupMoved = await text();
check(
  "dragging one of several selected messages moves them all",
  groupMoved.indexOf("トップ画面") < groupMoved.indexOf("ログイン(") && groupMoved.indexOf("エラー表示") < groupMoved.indexOf("ログイン(") && (await noError()),
  groupMoved.replace(/\n/g, " | "),
);

// The panel shows the line shapes to pick from (no PlantUML syntax), and the bottom participants can be hidden.
{
  await page.keyboard.press("Escape");
  const m = await msgAt("トップ画面");
  await page.mouse.click(m.x, m.y);
  await new Promise((r) => setTimeout(r, 100));
  const panel = await state(() => ({
    glyphs: document.querySelectorAll('.inspector .choice-grid[aria-label="矢印"] .choice svg').length,
    syntax: [...document.querySelectorAll(".inspector .choice-label, .inspector .panel-subtitle")].some((e) => /->|-->/.test(e.textContent ?? "")),
  }));
  check("the message arrows are picked by their drawn shape", panel.glyphs === 6 && !panel.syntax, JSON.stringify(panel));
  await page.click('.inspector .choice-grid[aria-label="矢印"] .choice[data-value="->>"]');
  await waitRender();
  await page.click('.inspector .choice-grid[aria-label="実行中の帯"] .choice[data-value="++"]');
  await waitRender();
  check("clicking a shape changes the arrow and the activation", /^\s*\S+ ->> \S+ \+\+ : トップ画面/m.test(await text()) && (await noError()));
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__trellis.useApp.getState().select(null));
  await new Promise((r) => setTimeout(r, 100));
  const footToggle = await page.$(".inspector .toggle");
  await footToggle.click();
  await waitRender();
  const hidden = await text();
  const tails = await state(() => document.querySelectorAll(".preview-paper g.participant-tail").length);
  check("the bottom participants can be hidden from the panel", /^hide footbox$/m.test(hidden) && tails === 0 && (await noError()), `tails=${tails}`);
  await (await page.$(".inspector .toggle")).click();
  await waitRender();
  check("and shown again", !/hide footbox/.test(await text()));
}

// Activation bars: grips on the top / bottom change where a bar starts or ends; a lifeline's menu can add or remove one.
await openSample("シーケンス図");
{
  await page.keyboard.press("Escape");
  const bar = await state(() => {
    const bars = [...document.querySelectorAll(".preview-paper g")].filter((g) => !g.getAttribute("class") && g.children.length === 2 && g.firstElementChild?.tagName.toLowerCase() === "title");
    const r = bars[bars.length - 1].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(bar.x, bar.y);
  await new Promise((r) => setTimeout(r, 150));
  const grips = await page.$$eval(".grab-handle.bar", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
  check("hovering an activation bar shows grips on its top and bottom", grips.length === 2 && grips[0].y < grips[1].y, JSON.stringify(grips));
  if (grips.length === 2) await drag(grips[1], { x: grips[1].x, y: await msgY("会員情報") });
  await waitRender();
  const shortened = await text();
  check("dragging the bottom grip ends the bar at that message", /DB --> Web : 会員情報\ndeactivate Web\nalt/.test(shortened) && !/end\ndeactivate Web/.test(shortened) && (await noError()), shortened.replace(/\n/g, " | "));
  // Bars are added from the lifeline's menu, not from a message's.
  const m = await msgAt("会員を検索");
  await page.mouse.click(m.x, m.y, { button: "right" });
  await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
  const msgItems = await page.$$eval(".context-menu .menu-item", (els) => els.map((e) => e.textContent ?? ""));
  check("a message's context menu has no activation bar choices", msgItems.length > 0 && !msgItems.some((x) => x.includes("帯") || x.includes("実行中")), msgItems.join(" | "));
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);
  // Right-click DB's lifeline just below 会員情報 (between messages).
  const lifeY = (await msgY("会員情報")) + 8;
  await page.mouse.click(await lifeX("DB"), lifeY, { button: "right" });
  await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
  const lifeItems = await page.$$eval(".context-menu .menu-item", (els) => els.map((e) => e.textContent ?? ""));
  const start = lifeItems.findIndex((x) => x.includes("ここから帯を開始"));
  check("a lifeline's context menu offers to start a bar here", start >= 0, lifeItems.join(" | "));
  if (start >= 0) await (await page.$$(".context-menu .menu-item"))[start].click();
  await waitRender();
  const started = await text();
  check("choosing it adds a bar on that participant", /DB --> Web : 会員情報\ndeactivate Web\nactivate DB\n/.test(started) && /\n\s*deactivate DB\n/.test(started) && (await noError()), started.replace(/\n/g, " | "));
  // Right-click Web's bar: remove it.
  const barY = ((await msgY("ログイン")) + (await msgY("会員を検索"))) / 2;
  await page.mouse.click(await lifeX("Webアプリ"), barY, { button: "right" });
  await page.waitForSelector(".context-menu", { timeout: 3000 }).catch(() => {});
  const barItems = await page.$$eval(".context-menu .menu-item", (els) => els.map((e) => e.textContent ?? ""));
  const rm = barItems.findIndex((x) => x.includes("この帯を削除"));
  check("a bar's context menu offers to remove it", rm >= 0, barItems.join(" | "));
  if (rm >= 0) await (await page.$$(".context-menu .menu-item"))[rm].click();
  await waitRender();
  const removed = await text();
  check("removing a bar deletes its activate / deactivate lines", !/(de)?activate Web/.test(removed) && /activate DB/.test(removed) && (await noError()), removed.replace(/\n/g, " | "));
}

// Configuration diagram: drop a database into a frame.
await openSample("システム構成図");
await drag(await paletteCenter("データベース"), await centerOf(".preview-paper g.cluster text", "データセンター"), 16);
await waitRender();
check("dropping an element from the palette onto a frame adds it inside", /rectangle "データセンター" as DC [^\n]*\{[\s\S]*\n {2}database データベース\n\}/.test(await text()) && (await noError()));

// Several selected elements are moved into a frame together.
await page.keyboard.press("Escape");
let gc = await entityCenter("メール配信サービス");
await page.mouse.click(gc.x, gc.y);
await page.keyboard.down("Control");
gc = await entityCenter("インターネット");
await page.mouse.click(gc.x, gc.y);
await page.keyboard.up("Control");
await drag(await entityCenter("メール配信サービス"), await centerOf(".preview-paper g.cluster text", "開発範囲"));
await waitRender();
const framed = await text();
check(
  "dragging one of several selected elements moves them all into the frame",
  /rectangle "開発範囲" as Scope [^\n]*\{\n(\s{4}.*\n)*\s{4}cloud "インターネット" as Internet\n(\s{4}.*\n)*\s{2}\}/.test(framed) &&
    /rectangle "開発範囲" as Scope [^\n]*\{\n(\s{4}.*\n)*\s{4}rectangle "メール配信サービス" as Mail[^\n]*\n(\s{4}.*\n)*\s{2}\}/.test(framed) &&
    (await noError()),
  framed.replace(/\n/g, " | "),
);

// The app starts in the mode used last time.
await page.keyboard.press("Escape");
await page.evaluate(() => document.querySelector(".preview-scroll").focus());
await page.keyboard.down("Control");
await page.keyboard.press("1");
await page.keyboard.up("Control");
await page.goto(URL.replace(/([?&])mode=[^&]*&?/, "$1"), { waitUntil: "networkidle0" });
check("starts in the mode used last time", (await state(() => window.__trellis.useApp.getState().mode)) === "preview");
check("the very first launch shows the tutorials", !!(await page.$(".tutorial-modal .tut-card")));
await page.keyboard.press("Escape");
await page.evaluate(() => window.__trellis.useApp.getState().setMode("visual"));

// ------------------------------------------------------------------ tutorials
await page.keyboard.press("F1");
await page.waitForSelector(".tut-entry");
await page.click(".tut-entry");
await page.waitForSelector(".tut-card");
const tutCards = await page.$$eval(".tut-card .tut-card-title", (els) => els.map((e) => e.textContent));
check("Help opens the tutorial list (one per diagram type)", tutCards.length === 4, tutCards.join(", "));
// Every step of every tutorial shows its picture.
const badMedia = [];
for (let c = 0; c < tutCards.length; c++) {
  await (await page.$$(".tut-card"))[c].click();
  await page.waitForSelector(".tut-step-head");
  const n = (await page.$$(".tut-step-head")).length;
  for (let i = 0; i < n; i++) {
    await (await page.$$(".tut-step-head"))[i].click();
    const ok = await page
      .waitForFunction(() => document.querySelector(".tut-media .template-render-svg svg") && !document.querySelector(".tut-media .template-render-msg"), { timeout: 8000 })
      .then(() => true, () => false);
    if (!ok) badMedia.push(`${tutCards[c]} #${i + 1}`);
  }
  await page.click(".tut-back");
  await page.waitForSelector(".tut-card");
}
check("every tutorial step shows its picture", badMedia.length === 0, badMedia.join(", "));

// Try the class tutorial: adding a class ticks the first step off.
await (await page.$$(".tut-card"))[1].click();
await page.waitForSelector(".tut-try");
await page.click(".tut-try");
await page.waitForSelector(".tut-coach");
await waitRender();
check("Try it opens the sample with the guide card", (await state(() => window.__trellis.useApp.getState().mode)) === "visual" && (await state(() => document.querySelector(".tut-coach-title")?.textContent ?? "")).includes("クラスを追加"));
pc = await paletteCenter("クラス");
await page.mouse.click(pc.x, pc.y);
await page.keyboard.press("Escape");
await page.waitForFunction(() => (window.__trellis.useApp.getState().settings.tutorialProgress.class ?? []).includes(0), { timeout: 5000 }).catch(() => null);
await page.waitForFunction(() => document.querySelector(".tut-coach-count")?.textContent?.startsWith("2"), { timeout: 5000 }).catch(() => null);
await shot("16-tutorial-coach");
check("doing the step on the diagram ticks it off and moves on", (await state(() => document.querySelector(".tut-coach-count")?.textContent ?? "")).startsWith("2 /"));
// Back to the list: progress is shown, and the tutorial can be started over.
await page.click(".tut-coach-head .icon-btn");
await page.waitForSelector(".tut-page");
check("the tutorial page shows the finished step", (await page.$$(".tut-step.done")).length === 1);
await shot("17-tutorial-page");
const resetIdx = await page.$$eval(".tut-link", (els) => els.findIndex((e) => e.textContent?.includes("最初からやり直す")));
await (await page.$$(".tut-link"))[resetIdx].click();
check("Start over clears the progress", (await page.$$(".tut-step.done")).length === 0);
await page.keyboard.press("Escape");

// ------------------------------------------------------------------ updates (dev preview: ?update=mock)
const updateUrl = `${URL}${URL.includes("?") ? "&" : "?"}update=mock`;
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("trellis.settings") ?? "{}");
  localStorage.setItem("trellis.settings", JSON.stringify({ ...s, checkUpdates: true, skippedVersion: "" }));
});
await page.goto(updateUrl, { waitUntil: "networkidle0" });
await page.waitForSelector(".update-dialog", { timeout: 8000 }).catch(() => null);
const upd = await state(() => ({
  to: document.querySelector(".update-to")?.textContent,
  headings: [...document.querySelectorAll(".update-notes h4")].map((h) => h.textContent),
  items: document.querySelectorAll(".update-notes li").length,
}));
check("startup shows the new version with its release notes", upd.to === "v9.9.9" && upd.headings.join() === "追加,修正" && upd.items === 3, JSON.stringify(upd));
await shot("13-update");
const updButtons = await page.$$(".update-actions .btn");
await updButtons[updButtons.length - 1].click();
await page.waitForFunction(() => document.querySelector(".update-progress")?.textContent?.includes("インストール"), { timeout: 5000 }).catch(() => null);
check("one click downloads (with progress) and installs", !!(await page.$(".update-bar-fill")) && (await state(() => document.querySelector(".update-progress")?.textContent ?? "")).includes("インストール"));
await page.goto(updateUrl, { waitUntil: "networkidle0" });
await page.waitForSelector(".update-dialog", { timeout: 8000 });
await page.click(".update-actions .btn.ghost");
await page.goto(updateUrl, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 4000));
check("a skipped version is not shown again on startup", !(await page.$(".update-dialog")));

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
