import { Download, ExternalLink, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { checkForUpdates, closeUpdateDialog, installUpdate, skipVersion, useUpdate } from "../lib/updater";
import { Modal } from "./Dialogs";

/** Startup / manual update prompt with the release notes. */
export function UpdateDialog() {
  const { open, status, info, downloaded, total, error, currentVersion, portable } = useUpdate();
  if (!open) return null;
  const busy = status === "downloading" || status === "installing";
  const percent = total ? Math.min(100, Math.round((downloaded / total) * 100)) : null;

  let body: ReactNode;
  if (status === "checking") body = <p className="update-status">更新を確認しています…</p>;
  else if (status === "latest") body = <p className="update-status">最新のバージョンです{currentVersion ? ` (v${currentVersion})` : ""}。</p>;
  else if (status === "error" && !info) body = <p className="update-status error">更新を確認できませんでした: {error}</p>;
  else if (info) {
    body = (
      <>
        <div className="update-versions">
          <span className="update-from">v{info.currentVersion}</span>
          <span className="update-arrow">→</span>
          <span className="update-to">v{info.version}</span>
          {info.date && <span className="update-date">{info.date.slice(0, 10)}</span>}
        </div>
        <div className="update-notes-title">更新内容</div>
        <div className="update-notes">{info.notes.trim() ? <ReleaseNotes text={info.notes} /> : <p>(更新内容の記載はありません)</p>}</div>
        {busy && (
          <div className="update-progress">
            <div className="update-bar">
              <div className="update-bar-fill" style={{ width: `${percent ?? 100}%` }} />
            </div>
            <span>{status === "installing" ? "インストールしています… 完了後に自動で再起動します" : percent !== null ? `ダウンロード中… ${percent}%` : "ダウンロード中…"}</span>
          </div>
        )}
        {portable && (
          <p className="update-status">
            ポータブル版は自動では更新できません。新しい zip をダウンロードし、data フォルダを残してファイルを置き換えてください。
          </p>
        )}
        {status === "error" && <p className="update-status error">更新に失敗しました: {error}</p>}
        <div className="update-actions">
          <button className="btn ghost" disabled={busy} onClick={() => skipVersion(info.version)} title="このバージョンでは起動時に通知しません">
            このバージョンをスキップ
          </button>
          <span className="spacer" />
          <button className="btn" disabled={busy} onClick={closeUpdateDialog}>
            後で
          </button>
          <button className="btn primary" disabled={busy} onClick={() => installUpdate()}>
            {portable ? (
              <>
                <ExternalLink size={14} /> ダウンロードページを開く
              </>
            ) : (
              <>
                <Download size={14} /> 今すぐ更新して再起動
              </>
            )}
          </button>
        </div>
      </>
    );
  }

  return (
    <Modal title={info ? "新しいバージョンがあります" : "更新の確認"} onClose={closeUpdateDialog}>
      <div className="update-dialog">
        {body}
        {!info && status !== "checking" && (
          <div className="update-actions">
            <span className="spacer" />
            <button className="btn" onClick={() => checkForUpdates({ manual: true })}>
              <RefreshCw size={14} /> もう一度確認
            </button>
            <button className="btn primary" onClick={closeUpdateDialog}>
              閉じる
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
