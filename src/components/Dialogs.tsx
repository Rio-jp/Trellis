import { RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { applyEdit, getText } from "../lib/editorBridge";
import { newDocument } from "../lib/fileOps";
import { findBlocks } from "../lib/plantuml/blocks";
import { sanitizeSvg } from "../lib/plantuml/svgMap";
import { TEMPLATE_CATEGORIES, TEMPLATES, templateCategory, type Template } from "../lib/plantuml/templates";
import { clearRenderCache, forceRerender, renderBlock } from "../lib/renderService";
import { configureEngine, engineStatus, isTauri, restartEngine, type EngineStatus } from "../lib/tauri";
import { useApp } from "../store";
import { appVersion, checkForUpdates } from "../lib/updater";
import { CommitInput, Field, Kbd, Select, Toggle } from "./ui";

export function Modal(props: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className={`modal ${props.wide ? "wide" : ""}`} role="dialog" aria-label={props.title}>
        <div className="modal-header">
          <h2>{props.title}</h2>
          <button className="icon-btn" onClick={props.onClose} title="閉じる">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{props.children}</div>
      </div>
    </div>
  );
}

export function Dialogs() {
  const dialog = useApp((s) => s.dialog);
  const close = () => useApp.getState().setDialog(null);
  if (dialog === "new") return <NewDialog onClose={close} />;
  if (dialog === "settings") return <SettingsDialog onClose={close} />;
  if (dialog === "help") return <HelpDialog onClose={close} />;
  return null;
}

function TemplatePreview({ source }: { source: string }) {
  const layout = useApp((s) => s.settings.layout);
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  useEffect(() => {
    let alive = true;
    setState("loading");
    renderBlock(source, layout)
      .then((res) => {
        if (!alive || !ref.current) return;
        const svg = res.svg ? sanitizeSvg(res.svg) : null;
        ref.current.replaceChildren();
        if (!svg) return setState("error");
        svg.style.maxWidth = "100%";
        svg.style.height = "auto";
        ref.current.appendChild(svg);
        setState("ok");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [source, layout]);
  return (
    <div className="template-render">
      <div ref={ref} className="template-render-svg" />
      {state === "loading" && <span className="template-render-msg">描画中…</span>}
      {state === "error" && <span className="template-render-msg">プレビューを表示できません</span>}
    </div>
  );
}

function NewDialog({ onClose }: { onClose: () => void }) {
  const blank = TEMPLATES.find((t) => t.id === "blank")!;
  const [selected, setSelected] = useState<Template>(TEMPLATES.find((t) => t.id !== "blank")!);
  const [showCode, setShowCode] = useState(false);

  const createNew = (t: Template = selected) => {
    newDocument(t.source);
    const app = useApp.getState();
    // A blank diagram keeps the current mode (the start screen works everywhere except code mode).
    if (t.id === "blank") {
      if (app.mode === "code") app.setMode("visual");
    } else {
      app.setMode(["class", "object", "sequence"].includes(t.type) ? "visual" : "split");
    }
    onClose();
  };

  const appendToCurrent = () => {
    // Appended as an undoable edit, as a new diagram block at the end of the file.
    const lines = getText().split("\n");
    applyEdit({ edits: [{ kind: "insert", before: lines.length, lines: ["", ...selected.source.trimEnd().split("\n")] }] });
    useApp.getState().setActiveBlock(findBlocks(getText()).length - 1);
    useApp.getState().requestFit();
    onClose();
  };

  return (
    <Modal title="新しい図" onClose={onClose} wide>
      <div className="template-layout">
        <div className="template-list">
          <button className="template-card blank" onClick={() => createNew(blank)}>
            <span className="template-label">＋ 空の図</span>
            <span className="template-desc">何もない状態から始める</span>
          </button>
          {TEMPLATE_CATEGORIES.map((cat) => (
            <section key={cat} className="template-section">
              <h3>{cat}</h3>
              <div className="template-grid">
                {TEMPLATES.filter((t) => t.id !== "blank" && templateCategory(t) === cat).map((t) => (
                  <button
                    key={t.id}
                    className={`template-card ${selected.id === t.id ? "active" : ""}`}
                    onClick={() => setSelected(t)}
                    onDoubleClick={() => createNew(t)}
                  >
                    <span className="template-label">{t.label}</span>
                    <span className="template-desc">{t.description}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="template-preview">
          <div className="template-preview-head">
            <b>{selected.label}</b>
            <button className="btn ghost" onClick={() => setShowCode(!showCode)}>
              {showCode ? "図を表示" : "コードを表示"}
            </button>
          </div>
          {showCode ? <pre>{selected.source}</pre> : <TemplatePreview source={selected.source} />}
          <div className="button-row end">
            <button className="btn ghost" onClick={appendToCurrent} title="現在のファイルの末尾に新しい図として追加">
              このファイルに追加
            </button>
            <button className="btn primary" onClick={() => createNew()}>
              新しいタブで作成
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const refresh = () => {
    if (!isTauri) {
      setStatusError("ブラウザ実行中のため確認できません");
      return;
    }
    engineStatus().then(setStatus, (e) => setStatusError(String(e)));
  };
  useEffect(refresh, []);

  return (
    <Modal title="設定" onClose={onClose}>
      <div className="settings">
        <div className="subsection-title">表示</div>
        <Field label="テーマ">
          <Select
            value={settings.uiTheme}
            options={[
              { value: "system", label: "システムに合わせる" },
              { value: "light", label: "ライト" },
              { value: "dark", label: "ダーク" },
            ]}
            onChange={(v) => update({ uiTheme: v as typeof settings.uiTheme })}
          />
        </Field>
        <div className="field-pair">
          <Field label="エディタの文字サイズ">
            <CommitInput value={String(settings.fontSize)} onCommit={(v) => update({ fontSize: Math.min(32, Math.max(9, Number(v) || 14)) })} />
          </Field>
          <Field label="描画前の待ち時間 (ms)" hint="0 = リアルタイム">
            <CommitInput value={String(settings.debounceMs)} onCommit={(v) => update({ debounceMs: Math.min(3000, Math.max(0, Number(v) || 0)) })} />
          </Field>
        </div>
        <Toggle label="エディタで折り返す" checked={settings.wordWrap} onChange={(v) => update({ wordWrap: v })} />

        <div className="subsection-title">描画エンジン</div>
        <Field label="レイアウトエンジン" hint="クラス図などの配置計算">
          <Select
            value={settings.layout}
            options={[
              { value: "smetana", label: "内蔵 Smetana (最速・オフライン)" },
              { value: "auto", label: "自動 (Graphviz があれば使用)" },
              { value: "graphviz", label: "Graphviz (要インストール・描画ごとに外部プロセス起動)" },
            ]}
            onChange={(v) => {
              update({ layout: v as typeof settings.layout });
              clearRenderCache();
            }}
          />
        </Field>
        <Field label="Java の場所" hint="空欄なら自動検出">
          <CommitInput
            value={settings.javaPath}
            placeholder="C:\\Program Files\\Java\\bin\\java.exe"
            mono
            onCommit={async (v) => {
              update({ javaPath: v.trim() });
              await configureEngine(v.trim());
              forceRerender();
              refresh();
            }}
          />
        </Field>
        <div className="engine-status">
          {statusError && <div className="error-text">{statusError}</div>}
          {status && (
            <dl>
              <dt>Java</dt>
              <dd className={status.java ? "" : "error-text"}>{status.java ?? "見つかりません — Java 11 以降が必要です"}</dd>
              <dt>PlantUML</dt>
              <dd className={status.jar ? "" : "error-text"}>{status.jar ?? "plantuml.jar が見つかりません"}</dd>
              <dt>Graphviz</dt>
              <dd>{status.graphviz ?? "なし (内蔵 Smetana を使用)"}</dd>
              <dt>状態</dt>
              <dd>{status.running ? "起動中" : "停止中"}</dd>
            </dl>
          )}
          <button
            className="btn"
            onClick={async () => {
              await restartEngine();
              forceRerender();
              setTimeout(refresh, 300);
            }}
          >
            <RefreshCw size={14} /> エンジンを再起動
          </button>
        </div>

        <div className="subsection-title">更新</div>
        <Toggle label="起動時に新しいバージョンを確認する" checked={settings.checkUpdates} onChange={(v) => update({ checkUpdates: v, skippedVersion: "" })} />
        <div className="button-row">
          <button className="btn" onClick={() => checkForUpdates({ manual: true })}>
            <RefreshCw size={14} /> 今すぐ確認
          </button>
        </div>
      </div>
    </Modal>
  );
}

const SHORTCUTS: Array<[string, string]> = [
  ["Ctrl+1 / 2 / 3 / 4", "プレビュー / 分割 / コード / 直接編集"],
  ["Ctrl+N", "新規"],
  ["Ctrl+O", "開く"],
  ["Ctrl+S / Ctrl+Shift+S", "保存 / 名前を付けて保存"],
  ["Ctrl+E", "PNG 書き出し"],
  ["Ctrl+Shift+C", "画像をクリップボードにコピー"],
  ["Ctrl+Z / Ctrl+Y", "元に戻す / やり直す (全モード共通)"],
  ["Ctrl+ホイール, Ctrl+ + / -", "拡大・縮小"],
  ["Ctrl+0 / Ctrl+Shift+F", "100% / 全体表示"],
  ["空白をドラッグ・中ボタン・Space+ドラッグ", "表示位置の移動"],
  ["Delete", "選択した要素を削除 (直接編集)"],
  ["F2 / ダブルクリック", "名前・ラベルをその場で編集"],
  ["Esc", "ツール解除 / 選択解除"],
  ["Ctrl+Space", "コード補完"],
  ["Ctrl+F", "検索"],
];

function HelpDialog({ onClose }: { onClose: () => void }) {
  const [version, setVersion] = useState("");
  useEffect(() => {
    appVersion().then(setVersion, () => {});
  }, []);
  return (
    <Modal title="Trellis の使い方" onClose={onClose}>
      <div className="help">
        <div className="help-version">
          <span>バージョン {version || "-"}</span>
          <button className="btn" onClick={() => checkForUpdates({ manual: true })}>
            <RefreshCw size={14} /> 更新を確認
          </button>
        </div>
        <p>
          <b>Trellis</b> は PlantUML の図を GUI で組み立てるエディタです。すべての編集は PlantUML のソースとして保存されるので、
          他のツールとそのまま共有できます。
        </p>
        <h3>4 つのモード</h3>
        <ul>
          <li>
            <b>プレビュー</b> — 図だけを大きく表示
          </li>
          <li>
            <b>分割</b> — 左にコード、右にプレビュー。図をクリックすると該当行へジャンプ
          </li>
          <li>
            <b>コード</b> — コードに集中。補完・スニペット挿入あり
          </li>
          <li>
            <b>直接編集</b> — 図を見ながらクリック・ドラッグで編集 (クラス図・オブジェクト図・シーケンス図)。その他の図も文字をクリックして編集可能
          </li>
        </ul>
        <h3>ショートカット</h3>
        <table className="shortcuts">
          <tbody>
            {SHORTCUTS.map(([k, v]) => (
              <tr key={k}>
                <td>
                  {k.split(" / ").map((part, i) => (
                    <span key={i}>
                      {i > 0 && " / "}
                      <Kbd>{part}</Kbd>
                    </span>
                  ))}
                </td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
