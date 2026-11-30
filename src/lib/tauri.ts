import { invoke } from "@tauri-apps/api/core";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type LayoutEngine = "auto" | "smetana" | "graphviz";

export interface RenderResult {
  svg: string;
  errorLine: number | null;
  errorMessage: string | null;
  lineOffset: number;
  elapsedMs: number;
}

export interface EngineStatus {
  java: string | null;
  jar: string | null;
  graphviz: string | null;
  running: boolean;
}

function requireTauri() {
  if (!isTauri) throw new Error("Trellis デスクトップアプリ (Tauri) 上で実行してください。ブラウザ単体では描画エンジンを利用できません。");
}

export async function renderPlantUml(source: string, layout: LayoutEngine): Promise<RenderResult> {
  if (!isTauri && import.meta.env.DEV) {
    // `npm run dev` in a browser: rendered by the Vite dev-server plugin (scripts/dev-render-plugin.mjs).
    const res = await fetch("/__trellis/render", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Trellis": "1" },
      body: JSON.stringify({ source, layout }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }
  requireTauri();
  return invoke<RenderResult>("render", { source, layout });
}

export async function engineStatus(): Promise<EngineStatus> {
  requireTauri();
  return invoke<EngineStatus>("engine_status");
}

export async function configureEngine(javaPath: string): Promise<void> {
  if (!isTauri) return;
  await invoke("configure_engine", { javaPath });
}

export async function restartEngine(): Promise<void> {
  if (!isTauri) return;
  await invoke("restart_engine");
}

export type AppEdition = "installer" | "portable";

/** "portable" for the zip edition (no self-update). `?edition=portable` previews it in DEV. */
export async function appEdition(): Promise<AppEdition> {
  if (!isTauri) {
    return import.meta.env.DEV && new URLSearchParams(location.search).get("edition") === "portable" ? "portable" : "installer";
  }
  return invoke<AppEdition>("app_edition");
}

/** Opens the download page of the latest release in the browser. */
export async function openDownloadPage(): Promise<void> {
  if (!isTauri) {
    window.open("https://github.com/Rio-jp/Trellis/releases/latest", "_blank", "noopener");
    return;
  }
  await invoke("open_download_page");
}

export async function readTextFile(path: string): Promise<string> {
  requireTauri();
  return invoke<string>("read_text_file", { path });
}

export async function writeTextFile(path: string, contents: string): Promise<void> {
  requireTauri();
  await invoke("write_text_file", { path, contents });
}

export async function writeBase64File(path: string, data: string): Promise<void> {
  requireTauri();
  await invoke("write_base64_file", { path, data });
}

export async function takeLaunchFile(): Promise<string | null> {
  if (!isTauri) return null;
  return invoke<string | null>("take_launch_file");
}
