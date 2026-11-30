import { FileDown, RotateCcw, X } from "lucide-react";
import { DIAGRAM_LABELS } from "../lib/plantuml/detect";
import { useT } from "../lib/i18n";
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
  const t = useT();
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
          {t("stylePanel.scopeTitle").split("{type}").map((part, i) => (
            <span key={i}>
              {i > 0 && <b>{typeLabel}</b>}
              {part}
            </span>
          ))}
        </div>
        <span>{t("stylePanel.scopeHint", { type: typeLabel })}</span>
      </div>

      {[...groups].map(([group, opts]) => (
        <div className="subsection" key={group}>
          <div className="subsection-title">{group}</div>
          {opts.map((opt) => {
            const file = readStyle(info.lines, info.block, opt);
            const inFile = file.line !== null;
            const value = inFile || opt.perFile ? file.value : prefs[opt.key] ?? "";
            const badge = !opt.perFile && inFile && (
              <span className="scope-badge" title={t("stylePanel.inFileTitle")}>
                {t("stylePanel.inFile")}
                <button className="scope-clear" title={t("stylePanel.clearFile")} onClick={() => clearFile(opt)}>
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
                    <CommitInput value={value} placeholder={t("stylePanel.standard")} onCommit={(v) => set(opt, v.replace(/[^\d.]/g, ""))} />
                  </Field>
                );
              default:
                return (
                  <Field key={opt.key} label={opt.label} hint={opt.perFile ? t("stylePanel.thisDiagram") : badge || undefined}>
                    <CommitInput value={value} onCommit={(v) => set(opt, v)} />
                  </Field>
                );
            }
          })}
        </div>
      ))}

      <div className="subsection">
        <div className="button-row">
          <button className="btn" disabled={!hasPrefs} onClick={embed} title={t("stylePanel.embedTitle")}>
            <FileDown size={14} /> {t("stylePanel.embed")}
          </button>
          <button className="btn ghost" disabled={!hasPrefs} onClick={() => resetPrefs(info.type)}>
            <RotateCcw size={14} /> {t("stylePanel.reset")}
          </button>
        </div>
        <div className="hint">
          {t("stylePanel.hint")}
        </div>
      </div>
    </div>
  );
}
