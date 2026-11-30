// Records the demo video shown at the top of the website, in English and Japanese.
// The same scenario runs in both languages; a visible cursor and captions are overlaid.
//
//   npm run dev            (in another terminal; needs Java for rendering)
//   node e2e/demo-video.mjs [outDir] [--lang en|ja]    (default: docs/video, both languages)
//
// Output: <outDir>/demo-<lang>.mp4 (H.264) and demo-<lang>-poster.jpg. Needs ffmpeg on PATH.
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.TRELLIS_URL ?? "http://localhost:1420/";
const args = process.argv.slice(2);
const langArg = args.includes("--lang") ? args[args.indexOf("--lang") + 1] : null;
const OUT = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--lang") ?? "docs/video";
const LANGS = langArg ? [langArg] : ["en", "ja"];
const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((p) => existsSync(p));
const VIEW = { width: 1440, height: 900 };

/** Everything the scenario reads or types, per language. */
const TEXT = {
  en: {
    classTool: "Class",
    newClass: "Loan",
    relationTarget: "Member",
    codeLine: "Loan : +dueDate : Date",
    syncTool: "Sync message",
    from: "User",
    to: "DB",
    messageLabel: "log access",
    captions: {
      intro: "Click the diagram and edit it directly",
      addClass: "Add a class from the palette",
      relation: "Drag between classes to draw a relationship",
      color: "Right-click for actions like colors and notes",
      code: "Every change is plain PlantUML — type code and the diagram follows",
      sequence: "Sequence diagrams too: drag to add a message",
      outro: "Saved as plain .puml — free and open source",
    },
  },
  ja: {
    classTool: "クラス",
    newClass: "貸出",
    relationTarget: "会員",
    codeLine: "貸出 : +返却期限 : Date",
    syncTool: "同期メッセージ",
    from: "利用者",
    to: "DB",
    messageLabel: "アクセスを記録",
    captions: {
      intro: "図をクリックして、そのまま編集",
      addClass: "パレットからクラスを追加",
      relation: "クラスの間をドラッグして関係を引く",
      color: "右クリックで色やノートをその場で",
      code: "操作はそのまま PlantUML のコードに。コードを書いても図が追従",
      sequence: "シーケンス図も、ドラッグでメッセージを追加",
      outro: "保存されるのはふつうの .puml — 無料・オープンソース",
    },
  },
};

/** Visible cursor, click ripple, and caption overlay (screen recordings don't include the OS cursor). */
const OVERLAY = () => {
  const install = () => {
    if (document.getElementById("demo-cursor")) return;
    const style = document.createElement("style");
    style.textContent = `
      #demo-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:none}
      #demo-cursor svg{display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
      .demo-ripple{position:fixed;z-index:2147483646;pointer-events:none;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;
        border:3px solid rgba(63,154,79,.9);animation:demo-ripple .5s ease-out forwards}
      @keyframes demo-ripple{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}
      #demo-caption{position:fixed;left:50%;bottom:44px;z-index:2147483645;transform:translateX(-50%) translateY(8px);opacity:0;
        padding:12px 22px;border-radius:12px;background:rgba(18,32,24,.88);color:#fff;font:600 20px "Segoe UI","Yu Gothic UI",sans-serif;
        letter-spacing:.01em;box-shadow:0 8px 30px rgba(0,0,0,.25);transition:opacity .25s,transform .25s;white-space:nowrap;pointer-events:none}
      #demo-caption.on{opacity:1;transform:translateX(-50%) translateY(0)}`;
    document.head.appendChild(style);
    const cursor = document.createElement("div");
    cursor.id = "demo-cursor";
    cursor.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5l15.5 9.2-6.9 1.4 3.9 7.3-2.8 1.5-3.9-7.4L4.8 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cursor);
    const caption = document.createElement("div");
    caption.id = "demo-caption";
    document.body.appendChild(caption);
    window.addEventListener("mousemove", (e) => (cursor.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 2}px)`), true);
    window.addEventListener(
      "mousedown",
      (e) => {
        const r = document.createElement("div");
        r.className = "demo-ripple";
        r.style.left = `${e.clientX}px`;
        r.style.top = `${e.clientY}px`;
        document.body.appendChild(r);
        setTimeout(() => r.remove(), 600);
      },
      true,
    );
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
  else install();
};

const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, defaultViewport: { ...VIEW, deviceScaleFactor: 1 } });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
page.on("dialog", (d) => d.accept());
await page.evaluateOnNewDocument(OVERLAY);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pointer = { x: VIEW.width / 2, y: VIEW.height / 2 };
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** Moves the mouse smoothly (so the cursor is easy to follow in the video). */
const moveTo = async (x, y, ms = 550) => {
  const steps = Math.max(8, Math.round(ms / 16));
  const from = pointer;
  for (let i = 1; i <= steps; i++) {
    const k = ease(i / steps);
    await page.mouse.move(from.x + (x - from.x) * k, from.y + (y - from.y) * k);
    await sleep(ms / steps);
  }
  pointer = { x, y };
};
const click = async (p, opts = {}) => {
  await moveTo(p.x, p.y);
  await sleep(150);
  await page.mouse.click(p.x, p.y, opts);
  await sleep(250);
};
const dragTo = async (from, to, ms = 900) => {
  await moveTo(from.x, from.y);
  await sleep(120);
  await page.mouse.down();
  await moveTo(to.x, to.y, ms);
  await sleep(150);
  await page.mouse.up();
};
const type = async (s) => {
  await page.keyboard.type(s, { delay: 85 });
  await sleep(200);
};
const caption = async (text) => {
  await page.evaluate((t) => {
    const c = document.getElementById("demo-caption");
    c.classList.remove("on");
    setTimeout(() => {
      c.textContent = t;
      c.classList.add("on");
    }, t ? 180 : 0);
  }, text);
  await sleep(300);
};
const waitRender = async () => {
  await page.waitForFunction(() => {
    const s = window.__trellis.useApp.getState();
    return !s.render.pending && s.render.svg.length > 0;
  }, { timeout: 20000 });
  await sleep(350);
};
const box = (selector, text, { exact = false } = {}) =>
  page.evaluate(
    (sel, t, ex) => {
      const el = [...document.querySelectorAll(sel)].find((e) => {
        const s = (e.textContent ?? "").replace(/\s+/g, " ").trim();
        return ex ? s === t : s.includes(t);
      });
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
    },
    selector,
    text,
    exact,
  );
const entity = (name) =>
  page.evaluate((n) => {
    const el = [...document.querySelectorAll(".preview-paper g.entity")].find((g) => (g.querySelector("text")?.textContent ?? "").trim() === n);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  }, name);
const paletteItem = (label) => box(".palette-item .palette-label", label, { exact: true });
const lifeX = (name) =>
  page.evaluate((n) => {
    const g = [...document.querySelectorAll(".preview-paper g.participant-head")].find((e) => (e.textContent ?? "").includes(n));
    const r = g.getBoundingClientRect();
    return r.left + r.width / 2;
  }, name);
const messageY = (index) =>
  page.evaluate((i) => {
    const g = [...document.querySelectorAll(".preview-paper g.message")][i];
    const r = g.querySelector("line").getBoundingClientRect();
    return r.top + r.height / 2;
  }, index);

mkdirSync(OUT, { recursive: true });

for (const lang of LANGS) {
  const T = TEXT[lang];
  const webm = join(OUT, `demo-${lang}.webm`);
  const mp4 = join(OUT, `demo-${lang}.mp4`);
  const poster = join(OUT, `demo-${lang}-poster.jpg`);
  pointer = { x: VIEW.width / 2, y: VIEW.height / 2 };

  // Prepare the page before recording starts, so the video opens on a ready screen.
  await page.goto(`${BASE}?mode=visual&lang=${lang}`, { waitUntil: "networkidle0" });
  await waitRender();
  await page.mouse.move(pointer.x, pointer.y);
  await sleep(400);

  const recorder = await page.screencast({ path: webm, fps: 30 });
  await sleep(400);

  // 1. Intro: select a class to show the inspector.
  await caption(T.captions.intro);
  const first = await entity(lang === "ja" ? "資料" : "Item");
  await click({ x: first.x, y: first.top + 22 });
  await sleep(1400);

  // 2. Add a class from the palette and name it.
  await caption(T.captions.addClass);
  await click(await paletteItem(T.classTool));
  await waitRender();
  await sleep(300);
  await type(T.newClass);
  await page.keyboard.press("Enter");
  await waitRender();
  await sleep(900);

  // 3. Draw a relationship from the new class's connection point to another class.
  await caption(T.captions.relation);
  const added = await entity(T.newClass);
  await moveTo(added.x, added.y);
  await sleep(500);
  const handles = await page.$$eval(".grab-handle.connect", (els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );
  const target = await entity(T.relationTarget);
  const nearest = handles.sort((a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y))[0];
  await dragTo(nearest, { x: target.x, y: target.y }, 1100);
  await waitRender();
  await sleep(1000);

  // 4. Right-click the new class and give it a color.
  await caption(T.captions.color);
  const again = await entity(T.newClass);
  await click({ x: again.x, y: again.y }, { button: "right" });
  await page.waitForSelector(".context-menu");
  await sleep(700);
  const swatch = await page.evaluate(() => {
    const s = [...document.querySelectorAll(".context-menu .swatch:not(.none)")][2];
    const r = s.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await click(swatch);
  await waitRender();
  await page.keyboard.press("Escape");
  await sleep(1100);

  // 5. Split view: the code reflects the changes; typing code updates the diagram.
  await caption(T.captions.code);
  await click(await box(".mode-switch .mode-btn", lang === "ja" ? "分割" : "Split", { exact: true }));
  await waitRender();
  await sleep(900);
  const editor = await box(".cm-content", "");
  await click({ x: editor.x, y: editor.top + 30 });
  await page.keyboard.down("Control");
  await page.keyboard.press("End");
  await page.keyboard.up("Control");
  // Insert a member line just before @enduml (the document ends with "@enduml" and an empty line).
  const endLine = await page.evaluate(() => window.__trellis.getText().split("\n").findIndex((l) => l.trim() === "@enduml"));
  const lineBox = await page.evaluate((i) => {
    const el = document.querySelectorAll(".cm-line")[i];
    const r = el.getBoundingClientRect();
    return { x: r.left + 4, y: r.top + r.height / 2 };
  }, endLine);
  await click(lineBox);
  // Open an empty line above @enduml first, so the half-typed line never merges with it.
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await type(T.codeLine);
  await page.keyboard.press("Escape"); // close the completion popup
  await waitRender();
  await sleep(1800);

  // 6. Sequence diagram: start one from the "New diagram" samples, then draw a message.
  await caption(T.captions.sequence);
  await page.keyboard.down("Control");
  await page.keyboard.press("n");
  await page.keyboard.up("Control");
  await page.waitForSelector(".template-card");
  await sleep(900);
  const card = await box(".template-card", lang === "ja" ? "シーケンス図オブジェクト間" : "Sequence diagramMessages");
  await click(card, { count: 2 });
  await waitRender();
  await sleep(900);
  await click(await paletteItem(T.syncTool));
  const y = ((await messageY(1)) + (await messageY(2))) / 2;
  await dragTo({ x: await lifeX(T.from), y }, { x: await lifeX(T.to), y: y + 2 }, 1100);
  await waitRender();
  await sleep(300);
  // The new message is selected: rename it in the label field on the right.
  const labelField = await page.evaluate((v) => {
    const el = [...document.querySelectorAll("input.input")].find((i) => i.value === v);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 90), y: r.top + r.height / 2 };
  }, lang === "ja" ? "メッセージ" : "Message");
  if (labelField) {
    await click(labelField);
    await page.keyboard.down("Control");
    await page.keyboard.press("a");
    await page.keyboard.up("Control");
    await type(T.messageLabel);
    await page.keyboard.press("Enter");
    await waitRender();
  }
  await sleep(1500);

  // 7. Outro.
  await caption(T.captions.outro);
  await moveTo(VIEW.width - 120, VIEW.height - 140, 700);
  await sleep(2200);
  await caption("");
  await sleep(300);
  await recorder.stop();

  // Web-friendly H.264 MP4 (plays in all browsers) and a poster frame.
  rmSync(mp4, { force: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "2.5", "-i", mp4, "-frames:v", "1", "-q:v", "3", poster]);
  rmSync(webm, { force: true }); // the raw recording is only an intermediate file
  console.log(`saved ${mp4}, ${poster}`);
}

await browser.close();
