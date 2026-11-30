import { FileDown, RotateCcw, X } from "lucide-react";
import { DIAGRAM_LABELS } from "../lib/plantuml/detect";
import type { LineEdit } from "../lib/plantuml/lineEdits";
import { optionsFor, readStyle, writeStyle, type StyleOption } from "../lib/plantuml/style";
import type { DiagramInfo } from "../lib/useDiagram";
import { useApp } from "../store";
import { commit } from "./DiagramView";
import { ColorField, CommitInput, Field, Select, Toggle } from "./ui";

/**
 * Look & feel. Changes are remembered per diagram type and applied to every
 * diagram of that type when rendering. A setting written in the file itself
 * takes precedence and is marked "このファイル".
 */
export function StylePanel({ info }: { info: DiagramInfo }) {
  const prefs = useApp((s) => s.settings.styles[info.type]) ?? {};
  const setPref = useApp((s) => s.setStylePref);
  const resetPrefs = useApp((s) => s.resetStylePrefs);
  const options = optionsFor(info.type, info.block.kind);
  const groups = new Map<string, StyleOption[]>();
  for (const o of options) groups.set(o.group, [...(groups.get(o.group) ?? []), o]);
  const typeLabel = DIAGRAM_LABELS[info.type];

  const set = (opt: StyleOption, value: string) => {
    const inFile = readStyle(info.lines, info.block, opt).line !== null;
    if (opt.perFile || inFile) commit({ edits: writeStyle(info.lines, info.block, opt, value) });
    else setPref(info.type, opt.key, value);
  };
  const clearFile = (opt: StyleOption) => commit({ edits: writeStyle(info.lines, info.block, opt, "") });

  /** Writes the remembered defaults into this file (e.g. to share it with others). */
  const embed = () => {
    const edits: LineEdit[] = [];
    for (const opt of options) {
      const v = prefs[opt.key];
      if (!v || opt.perFile || readStyle(info.lines, info.block, opt).line !== null) continue;
      edits.push(...writeStyle(info.lines, info.block, opt, v));
    }
    commit({ edits });
  };
  const hasPrefs = options.some((o) => !o.perFile && prefs[o.key]);

  return (
    <div className="style-panel panel-body">
      <div className="style-scope">
        <div>
          <b>{typeLabel}</b> の既定スタイル
        </div>
        <span>すべての{typeLabel}に適用され、次回以降も記憶されます。</span>
      </div>

      {[...groups].map(([group, opts]) => (
        <div className="subsection" key={group}>
          <div className="subsection-title">{group}</div>
          {opts.map((opt) => {
            const file = readStyle(info.lines, info.block, opt);
            const inFile = file.line !== null;
            const value = inFile || opt.perFile ? file.value : prefs[opt.key] ?? "";
            const badge = !opt.perFile && inFile && (
              <span className="scope-badge" title="このファイル内の設定が既定より優先されています">
                このファイル
                <button className="scope-clear" title="ファイルの設定を外して既定に戻す" onClick={() => clearFile(opt)}>
                  <X size={11} />
                </button>
              </span>
            );
            switch (opt.kind) {
              case "toggle":
                return (
                  <div key={opt.key} className="style-row">
                    <Toggle label={opt.label} checked={value === "true"} onChange={(v) => set(opt, v ? "true" : "")} />
                    {badge}
                  </div>
                );
              case "select":
                return (
                  <Field key={opt.key} label={opt.label} hint={badge || undefined}>
                    <Select value={value} options={opt.choices ?? []} onChange={(v) => set(opt, v)} />
                  </Field>
                );
              case "color":
                return (
                  <Field key={opt.key} label={opt.label} hint={badge || undefined}>
                    <ColorField value={value} onChange={(v) => set(opt, v)} />
                  </Field>
                );
              case "number":
                return (
                  <Field key={opt.key} label={opt.label} hint={badge || undefined}>
                    <CommitInput value={value} placeholder="標準" onCommit={(v) => set(opt, v.replace(/[^\d.]/g, ""))} />
                  </Field>
                );
              default:
                return (
                  <Field key={opt.key} label={opt.label} hint={opt.perFile ? "この図だけ" : badge || undefined}>
                    <CommitInput value={value} onCommit={(v) => set(opt, v)} />
                  </Field>
                );
            }
          })}
        </div>
      ))}

      <div className="subsection">
        <div className="button-row">
          <button className="btn" disabled={!hasPrefs} onClick={embed} title="記憶しているスタイルを skinparam などの行としてこのファイルに書き込みます">
            <FileDown size={14} /> このファイルに書き込む
          </button>
          <button className="btn ghost" disabled={!hasPrefs} onClick={() => resetPrefs(info.type)}>
            <RotateCcw size={14} /> 既定をリセット
          </button>
        </div>
        <div className="hint">
          既定スタイルは Trellis で表示・書き出す画像に適用されます。.puml ファイル自体には書き込まれないので、他のツールで同じ見た目にしたいときは「このファイルに書き込む」を使ってください。
        </div>
      </div>
    </div>
  );
}
