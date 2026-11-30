/**
 * Self-update: on startup the app asks the public releases repository for
 * latest.json (tauri.conf.json > plugins.updater). A newer version is shown with
 * its release notes (the CHANGELOG section) and installed with one click.
 */
import { getVersion } from "@tauri-apps/api/app";
import { ask } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { useApp } from "../store";
import { anyDirty, saveSession } from "./documents";
import { t } from "./i18n";
import { appEdition, isTauri, openDownloadPage } from "./tauri";

export interface UpdateInfo {
  version: string;
  currentVersion: string;
  /** Markdown body of the CHANGELOG section. */
  notes: string;
  date: string | null;
}

type Status = "idle" | "checking" | "latest" | "available" | "downloading" | "installing" | "error";

interface UpdateState {
  status: Status;
  info: UpdateInfo | null;
  /** Whether the update dialog is shown. */
  open: boolean;
  downloaded: number;
  total: number | null;
  error: string | null;
  currentVersion: string;
  /** The portable edition cannot install updates; it opens the download page instead. */
  portable: boolean;
}

export const useUpdate = create<UpdateState>(() => ({
  status: "idle",
  info: null,
  open: false,
  downloaded: 0,
  total: null,
  error: null,
  currentVersion: "",
  portable: false,
}));

let pending: Update | null = null;

/** Development preview of the dialog: open the app with `?update=mock`. */
const mock = import.meta.env.DEV && typeof location !== "undefined" && new URLSearchParams(location.search).get("update") === "mock";

export async function appVersion(): Promise<string> {
  if (!isTauri) return import.meta.env.DEV ? "dev" : "";
  const v = await getVersion();
  useUpdate.setState({ currentVersion: v });
  return v;
}

/**
 * Checks for a newer version. `manual` comes from the user (menu / button):
 * it also reports "already the latest" and ignores the skipped version.
 */
export async function checkForUpdates(opts: { manual?: boolean } = {}): Promise<void> {
  const { settings } = useApp.getState();
  if (!opts.manual && !settings.checkUpdates) return;
  if (!isTauri && !mock) {
    if (opts.manual) useUpdate.setState({ status: "error", error: t("update.browser"), open: true });
    return;
  }
  useUpdate.setState({ status: "checking", error: null, ...(opts.manual ? { open: true } : {}) });
  try {
    useUpdate.setState({ portable: (await appEdition()) === "portable" });
    let info: UpdateInfo | null = null;
    if (mock) {
      info = { version: "9.9.9", currentVersion: "dev", notes: MOCK_NOTES, date: new Date().toISOString() };
    } else {
      pending = await check();
      if (pending) info = { version: pending.version, currentVersion: pending.currentVersion, notes: pending.body ?? "", date: pending.date ?? null };
      useUpdate.setState({ currentVersion: pending?.currentVersion ?? (await appVersion()) });
    }
    if (!info) {
      useUpdate.setState({ status: "latest", info: null, open: !!opts.manual });
      return;
    }
    const skipped = !opts.manual && settings.skippedVersion === info.version;
    useUpdate.setState({ status: "available", info, open: !skipped });
  } catch (e) {
    // A failed startup check (offline, …) stays silent.
    useUpdate.setState({ status: "error", error: String(e), open: !!opts.manual });
  }
}

/** Downloads and installs the update, then restarts the app. */
export async function installUpdate(): Promise<void> {
  if (useUpdate.getState().portable) {
    await openDownloadPage();
    useUpdate.setState({ open: false });
    return;
  }
  if (anyDirty()) {
    const msg = t("update.confirmDiscard");
    const ok = isTauri ? await ask(msg, { title: t("update.confirmTitle"), kind: "warning", okLabel: t("update.discardAndUpdate"), cancelLabel: t("common.cancel") }) : window.confirm(msg);
    if (!ok) return;
  }
  saveSession();
  useUpdate.setState({ status: "downloading", downloaded: 0, total: null, error: null });
  try {
    if (mock) {
      for (let i = 1; i <= 10; i++) {
        await new Promise((r) => setTimeout(r, 120));
        useUpdate.setState({ downloaded: i * 1_000_000, total: 10_000_000 });
      }
      useUpdate.setState({ status: "installing" });
      return;
    }
    if (!pending) throw new Error(t("update.noPending"));
    await pending.downloadAndInstall((ev) => {
      if (ev.event === "Started") useUpdate.setState({ total: ev.data.contentLength ?? null });
      else if (ev.event === "Progress") useUpdate.setState((s) => ({ downloaded: s.downloaded + ev.data.chunkLength }));
      else if (ev.event === "Finished") useUpdate.setState({ status: "installing" });
    });
    // Windows closes the app for the installer; elsewhere restart into the new version.
    await relaunch();
  } catch (e) {
    useUpdate.setState({ status: "error", error: String(e) });
  }
}

export function skipVersion(version: string) {
  useApp.getState().updateSettings({ skippedVersion: version });
  useUpdate.setState({ open: false });
}

export function closeUpdateDialog() {
  const s = useUpdate.getState();
  if (s.status === "downloading" || s.status === "installing") return;
  useUpdate.setState({ open: false });
}

const MOCK_NOTES = `### 追加

- クラス図のパッケージを図の上で作成・名前変更・ドラッグで出し入れ
- 起動時に新しいバージョンを確認し、ワンクリックで更新

### 修正

- 「ここから関係を引く」で選んだクラスから線が始まるように修正

### English

### Added

- Create, rename, and drag classes in and out of packages on the diagram
- Checks for a new version at startup and updates in one click

### Fixed

- "Draw a relation from here" now starts the line at the selected class`;
