import { Download, ExternalLink, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { checkForUpdates, closeUpdateDialog, installUpdate, skipVersion, useUpdate } from "../lib/updater";
import { useLang, useT } from "../lib/i18n";
import { pickReleaseNotes } from "../lib/releaseNotes";
import { Modal } from "./Dialogs";

/** Startup / manual update prompt with the release notes. */
export function UpdateDialog() {
  const t = useT();
  const lang = useLang();
  const { open, status, info, downloaded, total, error, currentVersion, portable } = useUpdate();
  if (!open) return null;
  const busy = status === "downloading" || status === "installing";
  const percent = total ? Math.min(100, Math.round((downloaded / total) * 100)) : null;

  let body: ReactNode;
  if (status === "checking") body = <p className="update-status">{t("update.checking")}</p>;
  else if (status === "latest") body = <p className="update-status">{t("update.latest", { version: currentVersion ? ` (v${currentVersion})` : "" })}</p>;
  else if (status === "error" && !info) body = <p className="update-status error">{t("update.checkFailed", { error: error ?? "" })}</p>;
  else if (info) {
    body = (
      <>
        <div className="update-versions">
          <span className="update-from">v{info.currentVersion}</span>
          <span className="update-arrow">→</span>
          <span className="update-to">v{info.version}</span>
          {info.date && <span className="update-date">{info.date.slice(0, 10)}</span>}
        </div>
        <div className="update-notes-title">{t("update.notes")}</div>
        <div className="update-notes">{info.notes.trim() ? <ReleaseNotes text={pickReleaseNotes(info.notes, lang)} /> : <p>{t("update.noNotes")}</p>}</div>
        {busy && (
          <div className="update-progress">
            <div className="update-bar">
              <div className="update-bar-fill" style={{ width: `${percent ?? 100}%` }} />
            </div>
            <span>{status === "installing" ? t("update.installing") : percent !== null ? t("update.downloadingPercent", { percent }) : t("update.downloading")}</span>
          </div>
        )}
        {portable && <p className="update-status">{t("update.portableNote")}</p>}
        {status === "error" && <p className="update-status error">{t("update.failed", { error: error ?? "" })}</p>}
        <div className="update-actions">
          <button className="btn ghost" disabled={busy} onClick={() => skipVersion(info.version)} title={t("update.skipTitle")}>
            {t("update.skip")}
          </button>
          <span className="spacer" />
          <button className="btn" disabled={busy} onClick={closeUpdateDialog}>
            {t("update.later")}
          </button>
          <button className="btn primary" disabled={busy} onClick={() => installUpdate()}>
            {portable ? (
              <>
                <ExternalLink size={14} /> {t("update.openDownloadPage")}
              </>
            ) : (
              <>
                <Download size={14} /> {t("update.install")}
              </>
            )}
          </button>
        </div>
      </>
    );
  }

  return (
    <Modal title={info ? t("update.available") : t("update.title")} onClose={closeUpdateDialog}>
      <div className="update-dialog">
        {body}
        {!info && status !== "checking" && (
          <div className="update-actions">
            <span className="spacer" />
            <button className="btn" onClick={() => checkForUpdates({ manual: true })}>
              <RefreshCw size={14} /> {t("update.retry")}
            </button>
            <button className="btn primary" onClick={closeUpdateDialog}>
              {t("common.close")}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Minimal Markdown for CHANGELOG sections: `### 見出し`, `- 項目`, paragraphs, `code`, **bold**. */
export function ReleaseNotes({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`ul${out.length}`}>{list.map((t, i) => <li key={i}>{inline(t)}</li>)}</ul>);
    list = [];
  };
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const item = /^[-*]\s+(.*)$/.exec(line);
    if (item) {
      list.push(item[1]);
      continue;
    }
    flush();
    if (!line || /^-{3,}$/.test(line)) continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) out.push(<h4 key={`h${out.length}`}>{inline(heading[1])}</h4>);
    else out.push(<p key={`p${out.length}`}>{inline(line)}</p>);
  }
  flush();
  return <>{out}</>;
}

function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (/^`[^`]+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>;
    if (/^\*\*[^*]+\*\*$/.test(part)) return <b key={i}>{part.slice(2, -2)}</b>;
    return part;
  });
}
