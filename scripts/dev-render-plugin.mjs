// Vite dev-server plugin: renders PlantUML through the bundled jar so the UI can be
// developed and end-to-end tested in a normal browser (without Tauri).
// Mirrors src-tauri/src/plantuml.rs (pipe mode, delimiter, Smetana pragma). Dev only.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const DELIM = "TRELLIS_END_OF_DIAGRAM_7F3A";

export function devRenderPlugin(root) {
  const jar = resolve(root, "src-tauri", "resources", "plantuml.jar");
  let proc = null;
  let buf = "";
  const waiting = [];

  function ensure() {
    if (proc && proc.exitCode === null) return proc;
    if (!existsSync(jar)) throw new Error("plantuml.jar is missing. Run `npm run fetch:plantuml`.");
    proc = spawn("java", ["-Djava.awt.headless=true", "-DPLANTUML_SECURITY_PROFILE=SANDBOX", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-jar", jar, "-pipe", "-tsvg", "-charset", "UTF-8", "-pipenostderr", "-pipedelimitor", DELIM]);
    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf(DELIM)) >= 0) {
        const out = buf.slice(0, i);
        buf = buf.slice(i + DELIM.length).replace(/^\r?\n/, "");
        waiting.shift()?.(out);
      }
    });
    proc.on("exit", () => {
      proc = null;
      while (waiting.length) waiting.shift()("ERROR\n0\nPlantUML process exited");
    });
    return proc;
  }

  function prepare(source, smetana) {
    const lines = source.replace(/\r\n/g, "\n").split("\n");
    const start = lines.findIndex((l) => l.trimStart().startsWith("@start"));
    if (start < 0) return { text: `@startuml\n${smetana ? "!pragma layout smetana\n" : ""}${source}\n@enduml\n`, offset: smetana ? 2 : 1 };
    const kind = /^@start(\w+)/.exec(lines[start].trim())?.[1]?.toLowerCase() ?? "uml";
    let offset = 0;
    if (smetana && kind === "uml" && !source.includes("!pragma layout")) {
      lines.splice(start + 1, 0, "!pragma layout smetana");
      offset = 1;
    }
    let text = lines.join("\n");
    if (!lines.some((l) => l.trimStart().startsWith("@end"))) text += `\n@end${kind}`;
    return { text: text.endsWith("\n") ? text : text + "\n", offset };
  }

  let chain = Promise.resolve();
  function render(source, layout) {
    const run = () =>
      new Promise((done) => {
        const started = Date.now();
        const { text, offset } = prepare(source, layout !== "graphviz");
        waiting.push((raw) => {
          const s = [raw.indexOf("<?xml"), raw.indexOf("<svg")].filter((i) => i >= 0);
          const svgStart = s.length ? Math.min(...s) : -1;
          const head = svgStart >= 0 ? raw.slice(0, svgStart) : raw;
          const m = /ERROR\s*\n\s*(-?\d+)\s*\n([^\n]*)/.exec(head);
          done({
            svg: svgStart >= 0 ? raw.slice(svgStart).trim() : "",
            errorLine: m ? Number(m[1]) : null,
            errorMessage: m ? m[2] : null,
            lineOffset: offset,
            elapsedMs: Date.now() - started,
          });
        });
        ensure().stdin.write(text);
      });
    const p = chain.then(run);
    chain = p.catch(() => {});
    return p;
  }

  return {
    name: "trellis-dev-render",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__trellis/render", (req, res) => {
        // Only the app itself may render: other web pages open in the browser must not be
        // able to drive the local PlantUML process. A custom header cannot be sent
        // cross-origin without a CORS preflight, which this server never approves.
        const origin = req.headers.origin;
        const sameOrigin = !origin || origin === `http://${req.headers.host}`;
        if (req.method !== "POST" || req.headers["x-trellis"] !== "1" || !sameOrigin) {
          res.statusCode = 403;
          res.end("forbidden");
          return;
        }
        let body = "";
        req.setEncoding("utf8");
        req.on("data", (c) => (body += c));
        req.on("end", async () => {
          try {
            const { source, layout } = JSON.parse(body);
            const result = await render(source, layout);
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(result));
          } catch (e) {
            res.statusCode = 500;
            res.end(String(e?.message ?? e));
          }
        });
      });
      server.httpServer?.on("close", () => proc?.kill());
    },
  };
}
