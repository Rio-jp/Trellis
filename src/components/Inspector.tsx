import { ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, Code2, GripVertical, Plus, Trash2, X } from "lucide-react";
import { revealLine } from "../lib/editorBridge";
import {
  addMember,
  arrowColor,
  CLASS_KINDS,
  deleteMember,
  memberKind,
  moveMemberTo,
  OBJECT_KINDS,
  RELATION_LABELS,
  relationType,
  renameEntity,
  reverseRelation,
  setArrowColor,
  setRelationType,
  updateEntity,
  updateMember,
  updateRelation,
  type RelationType,
} from "../lib/plantuml/classEdits";
import type { ClassModel, Entity, Package, Relation } from "../lib/plantuml/classModel";
import {
  addEntityToPackage,
  deletePackageWithContents,
  entityPackage,
  isWithin,
  moveToPackage,
  PACKAGE_KINDS,
  packageAt,
  packageEntities,
  packageTree,
  renamePackage,
  unwrapPackage,
  updatePackage,
  wrapInPackage,
} from "../lib/plantuml/packageEdits";
import type { Selection } from "../lib/plantuml/lineEdits";
import { addParticipantToBox, boxAt, boxMembers, moveToBox, unwrapBox, updateBox, wrapInBox } from "../lib/plantuml/boxEdits";
import { DIAGRAM_LABELS, VISUAL_TYPES } from "../lib/plantuml/detect";
import {
  addMessage,
  addElse,
  FRAGMENT_DEFAULT_LABEL,
  FRAGMENT_LABELS,
  MESSAGE_STYLES,
  unwrapFragment,
  updateFragment,
  wrapMessages,
  moveMessage,
  moveParticipant,
  renameParticipant,
  updateMessage,
  updateParticipant,
  wrapInFragment,
  type FragmentKind,
} from "../lib/plantuml/sequenceEdits";
import { boxOf, PARTICIPANT_KINDS, PARTICIPANT_LABELS, type Fragment, type Message, type Participant, type SeqBox, type SequenceModel } from "../lib/plantuml/sequenceModel";
import type { DiagramInfo } from "../lib/useDiagram";
import { NOTE_POSITION_LABELS, updateNote, type Note, type NotePosition } from "../lib/plantuml/notes";
import { colorMany, stereotypeMany } from "../lib/plantuml/batch";
import { commitAndFocus, isEmptyDiagram } from "../lib/actions";
import type { Member } from "../lib/plantuml/classModel";
import { selKey, useApp } from "../store";
import { commit, deleteSelection, selectionLine } from "./DiagramView";
import { useSortable } from "./sortable";
import { ColorField, CommitInput, Field, Select } from "./ui";

/** Focus the name field only right after the element was added. */
function usePendingFocus(key: string) {
  const pending = useApp((s) => s.pendingFocus === key);
  const consume = useApp((s) => s.consumeFocus);
  return { autoFocus: pending, onAutoFocused: consume };
}

export function Inspector({ info }: { info: DiagramInfo }) {
  const selection = useApp((s) => s.selection);
  const multiCount = useApp((s) => s.multi.length);
  const m = info.model;

  let body: React.ReactNode = null;
  if (multiCount > 1) {
    body = <MultiPanel info={info} />;
  } else if ((selection?.type === "entity" || selection?.type === "member") && m && m.type !== "sequence") {
    const e = m.entities.find((x) => x.id === selection.id);
    if (e) body = <EntityPanel model={m} entity={e} info={info} activeMember={selection.type === "member" ? selection.line : null} />;
  } else if (selection?.type === "relation" && m && m.type !== "sequence") {
    const r = m.relations.find((x) => x.line === selection.line);
    if (r) body = <RelationPanel model={m} rel={r} info={info} />;
  } else if (selection?.type === "participant" && m?.type === "sequence") {
    const p = m.participants.find((x) => x.id === selection.id);
    if (p) body = <ParticipantPanel model={m} p={p} info={info} />;
  } else if (selection?.type === "message" && m?.type === "sequence") {
    const msg = m.messages.find((x) => x.line === selection.line);
    if (msg) body = <MessagePanel model={m} msg={msg} info={info} />;
  } else if (selection?.type === "fragment" && m?.type === "sequence") {
    const f = m.fragments.find((x) => x.line === selection.line);
    if (f) body = <FragmentPanel fragment={f} info={info} />;
  } else if (selection?.type === "package" && m?.type === "sequence") {
    const b = boxAt(m, selection.line);
    if (b) body = <BoxPanel model={m} box={b} info={info} />;
  } else if (selection?.type === "package" && m && m.type !== "sequence") {
    const p = packageAt(m, selection.line);
    if (p) body = <PackagePanel model={m} pkg={p} info={info} />;
  } else if (selection?.type === "note" && m) {
    const n = m.notes.find((x) => x.line === selection.line);
    if (n) body = <NotePanel note={n} info={info} />;
  } else if (selection?.type === "line" && info.lines[selection.line] !== undefined) {
    body = <LinePanel line={selection.line} info={info} />;
  }

  if (!body) body = <Overview info={info} />;
  return <div className="inspector">{body}</div>;
}

function PanelHeader(props: { title: string; subtitle?: string; info: DiagramInfo }) {
  const selection = useApp((s) => s.selection);
  const line = selectionLine(props.info, selection);
  return (
    <div className="panel-header">
      <div>
        <div className="panel-title">{props.title}</div>
        {props.subtitle && <div className="panel-subtitle">{props.subtitle}</div>}
      </div>
      <div className="panel-actions">
        {line !== null && (
          <button
            className="icon-btn"
            title="コードで表示"
            onClick={() => {
              useApp.getState().setMode("split");
              setTimeout(() => revealLine(line), 0);
            }}
          >
            <Code2 size={16} />
          </button>
        )}
        <button className="icon-btn danger" title="削除 (Delete)" onClick={() => deleteSelection(props.info, selection)}>
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ class

function EntityPanel(props: { model: ClassModel; entity: Entity; info: DiagramInfo; activeMember: number | null }) {
  const { model, entity: e, info, activeMember } = props;
  const focus = usePendingFocus(`entity:${e.id}`);
  const kinds = model.type === "class" ? CLASS_KINDS : OBJECT_KINDS;
  const isObject = model.type === "object";
  const memberCount = e.members.length + e.extMembers.length;
  const related = model.relations.filter((r) => r.from === e.id || r.to === e.id);
  const kindLabel = kinds.find((k) => k.kind === e.kind)?.label ?? e.kind;

  return (
    <>
      <PanelHeader title={e.display} subtitle={kindLabel + (e.implicit ? " (未宣言)" : "")} info={info} />
      <div className="panel-body">
        <Field label="名前">
          <CommitInput value={e.id} {...focus} onCommit={(v) => commit(renameEntity(model, info.lines, e, v, { idOnly: true }))} />
        </Field>
        {e.decl.aliased && (
          <Field label="表示名">
            <CommitInput value={e.display} onCommit={(v) => commit(updateEntity(model, e, { display: v }))} />
          </Field>
        )}
        <Field label="種類">
          <Select value={e.keyword.toLowerCase().replace(/\s+/g, " ")} options={kinds.map((k) => ({ value: k.keyword, label: k.label }))} onChange={(v) => commit(updateEntity(model, e, { keyword: v }))} />
        </Field>
        <Field label="ステレオタイプ" hint="<<…>>">
          <CommitInput value={e.decl.stereotype} placeholder="例: Entity, Service" onCommit={(v) => commit(updateEntity(model, e, { stereotype: v }))} />
        </Field>
        <Field label="背景色">
          <ColorField value={e.decl.color} onChange={(v) => commit(updateEntity(model, e, { color: v }))} />
        </Field>
        <PackageField model={model} info={info} sels={[{ type: "entity", id: e.id }]} current={entityPackage(model, e)} />

        <div className="subsection">
          <div className="subsection-title">
            {isObject ? "フィールド" : "メンバー"}
            <span className="count">{memberCount}</span>
            <span className="subsection-hint">ドラッグで並べ替え</span>
          </div>
          <MemberList entity={e} members={e.members} info={info} activeMember={activeMember} />
          {e.extMembers.length > 0 && <MemberList entity={e} members={e.extMembers} info={info} activeMember={activeMember} />}
          <div className="button-row">
            {isObject ? (
              <button className="btn" onClick={() => commit(addMember(model, e, e.kind === "map" ? "キー => 値" : "属性 = 値"))}>
                <Plus size={14} /> フィールド
              </button>
            ) : e.kind === "enum" ? (
              <button className="btn" onClick={() => commit(addMember(model, e, "VALUE"))}>
                <Plus size={14} /> 値
              </button>
            ) : (
              <>
                <button className="btn" onClick={() => commit(addMember(model, e, "+属性 : 型"))}>
                  <Plus size={14} /> 属性
                </button>
                <button className="btn" onClick={() => commit(addMember(model, e, "+操作() : void"))}>
                  <Plus size={14} /> 操作
                </button>
                <button className="btn ghost" onClick={() => commit(addMember(model, e, "--"))} title="区切り線">
                  ―
                </button>
              </>
            )}
          </div>
          {!isObject && <div className="hint">可視性: + public / - private / # protected / ~ package。{"{static}"} {"{abstract}"} も使えます。</div>}
        </div>

        {related.length > 0 && (
          <div className="subsection">
            <div className="subsection-title">
              関係<span className="count">{related.length}</span>
            </div>
            {related.map((r) => (
              <button key={r.line} className="link-row" onClick={() => useApp.getState().select({ type: "relation", line: r.line })}>
                <span className="link-type">{RELATION_LABELS[relationType(r.arrow)]}</span>
                <span>
                  {r.from} <code>{r.arrow}</code> {r.to}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function RelationPanel({ model, rel, info }: { model: ClassModel; rel: Relation; info: DiagramInfo }) {
  const type = relationType(rel.arrow);
  const types = Object.keys(RELATION_LABELS) as RelationType[];
  return (
    <>
      <PanelHeader title={RELATION_LABELS[type]} subtitle={`${rel.from} → ${rel.to}`} info={info} />
      <div className="panel-body">
        <div className="relation-preview">
          <span className="rel-end">{rel.from}</span>
          <code>{rel.arrow}</code>
          <span className="rel-end">{rel.to}</span>
        </div>
        <Field label="種類">
          <Select value={type} options={types.map((t) => ({ value: t, label: RELATION_LABELS[t] }))} onChange={(v) => commit(setRelationType(rel, v as RelationType))} />
        </Field>
        <Field label="ラベル">
          <CommitInput value={rel.label} placeholder="例: 所有する" onCommit={(v) => commit(updateRelation(rel, { label: v.trim() }))} />
        </Field>
        <div className="field-pair">
          <Field label={`多重度 (${rel.from}側)`}>
            <CommitInput value={rel.fromCard} placeholder="1, 0..*" onCommit={(v) => commit(updateRelation(rel, { fromCard: v.trim() }))} />
          </Field>
          <Field label={`多重度 (${rel.to}側)`}>
            <CommitInput value={rel.toCard} placeholder="1, 0..*" onCommit={(v) => commit(updateRelation(rel, { toCard: v.trim() }))} />
          </Field>
        </div>
        <Field label="線の色">
          <ColorField value={arrowColor(rel.arrow)} onChange={(v) => commit(updateRelation(rel, { arrow: setArrowColor(rel.arrow, v) }))} />
        </Field>
        <Field label="接続先">
          <div className="field-pair">
            <Select
              value={rel.from}
              options={model.entities.map((e) => ({ value: e.id, label: e.display }))}
              onChange={(v) => commit(updateRelation(rel, { from: v }))}
            />
            <Select
              value={rel.to}
              options={model.entities.map((e) => ({ value: e.id, label: e.display }))}
              onChange={(v) => commit(updateRelation(rel, { to: v }))}
            />
          </div>
        </Field>
        <button className="btn" onClick={() => commit(reverseRelation(rel))}>
          <ArrowLeftRight size={14} /> 向きを反転
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- package

const packageKindLabel = (p: Package) => PACKAGE_KINDS.find((k) => k.keyword === p.keyword.toLowerCase())?.label ?? p.keyword;

/** "Which package is this in?" picker plus "wrap in a new package". `current` undefined = mixed. */
function PackageField(props: { model: ClassModel; info: DiagramInfo; sels: Selection[]; current: Package | null | undefined; exclude?: Package }) {
  const { model, info, sels, current, exclude } = props;
  const options = [
    ...(current === undefined ? [{ value: "-", label: "(移動先を選ぶ)" }] : []),
    { value: "", label: "(なし・最上位)" },
    ...packageTree(model)
      .filter(({ p }) => !exclude || !isWithin(p, exclude))
      .map(({ p, depth }) => ({ value: String(p.line), label: `${"　".repeat(depth)}${p.display}` })),
  ];
  return (
    <Field label="パッケージ" hint="ドラッグでも出し入れできます">
      {model.packages.length > 0 && (
        <Select
          value={current === undefined ? "-" : current ? String(current.line) : ""}
          options={options}
          onChange={(v) => v !== "-" && commit(moveToPackage(model, info.lines, sels, v ? packageAt(model, Number(v)) ?? null : null))}
        />
      )}
      <div className="button-row">
        <button className="btn" onClick={() => commitAndFocus(wrapInPackage(model, info.lines, sels))}>
          <Plus size={14} /> 新しいパッケージで囲む
        </button>
      </div>
    </Field>
  );
}

function PackagePanel({ model, pkg, info }: { model: ClassModel; pkg: Package; info: DiagramInfo }) {
  const focus = usePendingFocus(`package:${pkg.line}`);
  const classes = packageEntities(model, pkg);
  const subs = model.packages.filter((x) => x.parent === pkg.line);
  const total = packageEntities(model, pkg, true).length;
  const isObject = model.type === "object";
  return (
    <>
      <PanelHeader title={pkg.display} subtitle={`${packageKindLabel(pkg)}・${isObject ? "オブジェクト" : "クラス"} ${total} 個`} info={info} />
      <div className="panel-body">
        <Field label={pkg.decl.aliased ? "表示名" : "名前"}>
          <CommitInput value={pkg.display} {...focus} onCommit={(v) => commit(renamePackage(model, pkg, v))} />
        </Field>
        <Field label="種類">
          <Select value={pkg.keyword.toLowerCase()} options={PACKAGE_KINDS.map((k) => ({ value: k.keyword, label: k.label }))} onChange={(v) => commit(updatePackage(pkg, { keyword: v }))} />
        </Field>
        <Field label="ステレオタイプ" hint="<<…>>">
          <CommitInput value={pkg.decl.stereotype} placeholder="例: Layer" onCommit={(v) => commit(updatePackage(pkg, { stereotype: v }))} />
        </Field>
        <Field label="背景色">
          <ColorField value={pkg.decl.color} onChange={(v) => commit(updatePackage(pkg, { color: v }))} />
        </Field>
        <PackageField model={model} info={info} sels={[{ type: "package", line: pkg.line }]} current={packageAt(model, pkg.parent ?? -1) ?? null} exclude={pkg} />

        <div className="subsection">
          <div className="subsection-title">
            中身<span className="count">{classes.length + subs.length}</span>
            <span className="subsection-hint">クラスをドラッグして出し入れ</span>
          </div>
          <div className="chip-row">
            {subs.map((x) => (
              <button key={`p${x.line}`} className="chip" title="このパッケージを選択" onClick={() => useApp.getState().select({ type: "package", line: x.line })}>
                ▭ {x.display}
              </button>
            ))}
            {classes.map((e) => (
              <button key={e.id} className="chip" title="このクラスを選択" onClick={() => useApp.getState().select({ type: "entity", id: e.id })}>
                {e.display}
              </button>
            ))}
          </div>
          <div className="button-row">
            {isObject ? (
              <button className="btn" onClick={() => commitAndFocus(addEntityToPackage(model, pkg, "object", "obj"))}>
                <Plus size={14} /> オブジェクト
              </button>
            ) : (
              <>
                <button className="btn" onClick={() => commitAndFocus(addEntityToPackage(model, pkg, "class", "Class"))}>
                  <Plus size={14} /> クラス
                </button>
                <button className="btn" onClick={() => commitAndFocus(addEntityToPackage(model, pkg, "interface", "Interface"))}>
                  <Plus size={14} /> インタフェース
                </button>
              </>
            )}
          </div>
        </div>

        <div className="subsection">
          <div className="button-row">
            <button
              className="btn"
              onClick={() => {
                commit(unwrapPackage(info.lines, pkg));
                useApp.getState().select(null);
              }}
            >
              <X size={14} /> 枠を外す (中身は残す)
            </button>
            <button
              className="btn"
              onClick={() => {
                commit(deletePackageWithContents(model, pkg));
                useApp.getState().select(null);
              }}
            >
              <Trash2 size={14} /> 中身ごと削除
            </button>
          </div>
          <div className="hint">Delete キーでは枠だけを外します。中のクラスや関係は消えません。</div>
        </div>
      </div>
    </>
  );
}

// --------------------------------------------------------------- sequence

/** Group (box) of participants: picker to move one in/out, plus "wrap in a new group". */
function BoxField(props: { model: SequenceModel; ids: string[]; current: SeqBox | null | undefined; single?: Participant }) {
  const { model, ids, current, single } = props;
  const options = [
    ...(current === undefined ? [{ value: "-", label: "(移動先を選ぶ)" }] : []),
    { value: "", label: "(なし)" },
    ...model.boxes.map((b) => ({ value: String(b.line), label: b.title || "(名前なし)" })),
  ];
  return (
    <Field label="グループ" hint="パッケージ・層などのまとまり (box)">
      {single && model.boxes.length > 0 && (
        <Select
          value={current ? String(current.line) : ""}
          options={options}
          onChange={(v) => commit(moveToBox(model, single, v ? boxAt(model, Number(v)) ?? null : null))}
        />
      )}
      <div className="button-row">
        <button className="btn" onClick={() => commitAndFocus(wrapInBox(model, ids))}>
          <Plus size={14} /> 新しいグループで囲む
        </button>
      </div>
    </Field>
  );
}

function BoxPanel({ model, box, info }: { model: SequenceModel; box: SeqBox; info: DiagramInfo }) {
  const focus = usePendingFocus(`package:${box.line}`);
  const members = boxMembers(model, box);
  return (
    <>
      <PanelHeader title={box.title || "(名前なし)"} subtitle={`グループ (box)・参加者 ${members.length} 人`} info={info} />
      <div className="panel-body">
        <Field label="名前" hint="例: パッケージ名・層の名前">
          <CommitInput value={box.title} {...focus} placeholder="例: 業務層" onCommit={(v) => commit(updateBox(box, { title: v.trim() }))} />
        </Field>
        <Field label="背景色">
          <ColorField value={box.color} onChange={(v) => commit(updateBox(box, { color: v }))} />
        </Field>
        <div className="subsection">
          <div className="subsection-title">
            参加者<span className="count">{members.length}</span>
            <span className="subsection-hint">参加者をドラッグして出し入れ</span>
          </div>
          <div className="chip-row">
            {members.map((p) => (
              <button key={p.id} className="chip" title="この参加者を選択" onClick={() => useApp.getState().select({ type: "participant", id: p.id })}>
                {p.display}
              </button>
            ))}
          </div>
          <div className="button-row">
            <button className="btn" onClick={() => commitAndFocus(addParticipantToBox(model, box))}>
              <Plus size={14} /> 参加者
            </button>
            <button className="btn" onClick={() => commitAndFocus(addParticipantToBox(model, box, "actor", "アクター"))}>
              <Plus size={14} /> アクター
            </button>
          </div>
        </div>
        <div className="subsection">
          <button
            className="btn"
            onClick={() => {
              commit(unwrapBox(info.lines, box));
              useApp.getState().select(null);
            }}
          >
            <X size={14} /> 枠を外す (参加者は残す)
          </button>
          <div className="hint">Delete キーでも枠だけを外せます。参加者やメッセージは消えません。</div>
        </div>
      </div>
    </>
  );
}

function ParticipantPanel({ model, p, info }: { model: SequenceModel; p: Participant; info: DiagramInfo }) {
  const focus = usePendingFocus(`participant:${p.id}`);
  const others = model.participants.filter((q) => q.id !== p.id);
  const idx = model.participants.indexOf(p);
  return (
    <>
      <PanelHeader title={p.display} subtitle={PARTICIPANT_LABELS[p.kind] ?? p.kind} info={info} />
      <div className="panel-body">
        <Field label="名前 (ID)">
          <CommitInput value={p.id} {...focus} onCommit={(v) => commit(renameParticipant(model, info.lines, p, v, { idOnly: true }))} />
        </Field>
        <Field label="表示名">
          <CommitInput value={p.display} onCommit={(v) => commit(updateParticipant(model, p, { display: v }))} />
        </Field>
        <Field label="種類">
          <Select value={p.kind} options={PARTICIPANT_KINDS.map((k) => ({ value: k, label: PARTICIPANT_LABELS[k] }))} onChange={(v) => commit(updateParticipant(model, p, { kind: v }))} />
        </Field>
        <Field label="ステレオタイプ">
          <CommitInput value={p.decl.stereotype} onCommit={(v) => commit(updateParticipant(model, p, { stereotype: v }))} />
        </Field>
        <Field label="色">
          <ColorField value={p.decl.color} onChange={(v) => commit(updateParticipant(model, p, { color: v }))} />
        </Field>
        <BoxField model={model} ids={[p.id]} current={boxOf(model, p)} single={p} />
        <Field label="並び順">
          <div className="button-row">
            <button className="btn" disabled={idx <= 0} onClick={() => commit(moveParticipant(model, p, -1))}>
              <ArrowLeft size={14} /> 左へ
            </button>
            <button className="btn" disabled={idx >= model.participants.length - 1} onClick={() => commit(moveParticipant(model, p, 1))}>
              右へ <ArrowRight size={14} />
            </button>
          </div>
        </Field>
        {others.length > 0 && (
          <Field label="メッセージを送る">
            <div className="chip-row">
              {others.map((q) => (
                <button key={q.id} className="chip" onClick={() => commit(addMessage(model, p.id, q.id))}>
                  → {q.display}
                </button>
              ))}
              <button className="chip" onClick={() => commit(addMessage(model, p.id, p.id))}>
                ↻ 自分
              </button>
            </div>
          </Field>
        )}
      </div>
    </>
  );
}

function MessagePanel({ model, msg, info }: { model: SequenceModel; msg: Message; info: DiagramInfo }) {
  const idx = model.messages.indexOf(msg);
  const options = model.participants.map((p) => ({ value: p.id, label: p.display }));
  // PlantUML: `[` only works as a sender (from the left edge), `]` only as a receiver.
  const externalFrom = [{ value: "[", label: "外部 (左端から)" }];
  const externalTo = [{ value: "]", label: "外部 (右端へ)" }];
  const arrowOptions = MESSAGE_STYLES.map((s) => ({ value: s.arrow, label: s.label }));
  if (msg.kind === "return") {
    return (
      <>
        <PanelHeader title="return" subtitle="直前の呼び出しへの応答" info={info} />
        <div className="panel-body">
          <Field label="ラベル">
            <CommitInput value={msg.label} onCommit={(v) => commit(updateMessage(msg, { label: v.trim() }))} />
          </Field>
        </div>
      </>
    );
  }
  return (
    <>
      <PanelHeader title={msg.label || "(ラベルなし)"} subtitle={`${msg.from} ${msg.arrow} ${msg.to}`} info={info} />
      <div className="panel-body">
        <Field label="ラベル">
          <CommitInput value={msg.label} placeholder="メッセージ名" onCommit={(v) => commit(updateMessage(msg, { label: v.trim() }))} />
        </Field>
        <div className="field-pair">
          <Field label="送信元">
            <Select value={msg.from} options={[...options, ...externalFrom]} onChange={(v) => commit(updateMessage(msg, { from: v }))} />
          </Field>
          <Field label="送信先">
            <Select value={msg.to} options={[...options, ...externalTo]} onChange={(v) => commit(updateMessage(msg, { to: v }))} />
          </Field>
        </div>
        <Field label="矢印">
          <Select value={msg.arrow} options={arrowOptions} onChange={(v) => commit(updateMessage(msg, { arrow: v }))} />
        </Field>
        <Field label="活性化">
          <Select
            value={msg.activation}
            options={[
              { value: "", label: "なし" },
              { value: "++", label: "++ 送信先を活性化" },
              { value: "--", label: "-- 送信元を非活性化" },
              { value: "**", label: "** 送信先を生成" },
              { value: "!!", label: "!! 送信先を破棄" },
            ]}
            onChange={(v) => commit(updateMessage(msg, { activation: v }))}
          />
        </Field>
        <Field label="順序">
          <div className="button-row">
            <button className="btn" disabled={idx <= 0} onClick={() => commit(moveMessage(model, info.lines, msg, -1))}>
              <ArrowUp size={14} /> 上へ
            </button>
            <button className="btn" disabled={idx >= model.messages.length - 1} onClick={() => commit(moveMessage(model, info.lines, msg, 1))}>
              <ArrowDown size={14} /> 下へ
            </button>
            <button className="btn" onClick={() => commit(updateMessage(msg, { from: msg.to, to: msg.from }))}>
              <ArrowLeftRight size={14} /> 反転
            </button>
          </div>
        </Field>
        <Field label="複合フラグメントで囲む">
          <div className="chip-row">
            {(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) => (
              <button key={k} className="chip" title={FRAGMENT_LABELS[k]} onClick={() => commit(wrapInFragment(info.lines, msg.line, msg.line, k, k === "loop" ? "繰り返し" : k === "group" ? "グループ" : "条件"))}>
                {k}
              </button>
            ))}
          </div>
        </Field>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ other

function LinePanel({ line, info }: { line: number; info: DiagramInfo }) {
  return (
    <>
      <PanelHeader title={`${line + 1} 行目`} subtitle="ソースを直接編集" info={info} />
      <div className="panel-body">
        <Field label="内容">
          <CommitInput value={info.lines[line]} mono multiline onCommit={(v) => commit({ edits: [{ kind: "replace", line, text: v.replace(/\n/g, " ") }], select: { type: "line", line } })} />
        </Field>
        <div className="hint">Ctrl+Enter で確定。図の中の文字をダブルクリックしても編集できます。</div>
      </div>
    </>
  );
}

function Overview({ info }: { info: DiagramInfo }) {
  const m = info.model;
  const supported = VISUAL_TYPES.includes(info.type);
  if (isEmptyDiagram(info)) {
    return (
      <div className="panel-body overview">
        <div className="overview-type">まだ何もありません</div>
        <ul className="tips">
          <li>中央の「何を作りますか？」から図の種類を選ぶと、ひな形が入ります</li>
          <li>左のパレットから部品をクリックして追加することもできます</li>
          <li>キャンバスを右クリックすると、その場で追加できる部品が出ます</li>
        </ul>
      </div>
    );
  }
  return (
    <div className="panel-body overview">
      <div className="overview-type">{DIAGRAM_LABELS[info.type]}</div>
      {m && m.type !== "sequence" && (
        <div className="stats">
          <span>
            <b>{m.entities.length}</b> 要素
          </span>
          <span>
            <b>{m.relations.length}</b> 関係
          </span>
        </div>
      )}
      {m?.type === "sequence" && (
        <div className="stats">
          <span>
            <b>{m.participants.length}</b> 参加者
          </span>
          <span>
            <b>{m.messages.length}</b> メッセージ
          </span>
        </div>
      )}
      <ul className="tips">
        {supported ? (
          <>
            <li>図の要素をクリックして選択、ダブルクリックで名前を編集、右クリックでメニュー</li>
            <li>左のパレットから要素を追加</li>
            <li>関係・メッセージはツールを選んで要素間をドラッグ</li>
            <li>Delete で削除、Ctrl+Z で元に戻す</li>
          </>
        ) : (
          <>
            <li>この図は文字をクリックすると、対応するソース行を編集できます</li>
            <li>左のパレットから要素の雛形を追加できます</li>
          </>
        )}
        <li>ホイール+Ctrl で拡大縮小、空白をドラッグで移動</li>
      </ul>
    </div>
  );
}

function MemberList(props: { entity: Entity; members: Member[]; info: DiagramInfo; activeMember: number | null }) {
  const { entity: e, members, info } = props;
  const sort = useSortable({ axis: "y", onMove: (from, to) => commit(moveMemberTo(info.lines, e, members[from], to)) });
  return (
    <div
      className="member-list"
      ref={(el) => {
        sort.container.current = el;
      }}
    >
      {members.map((mem, i) => {
        const kind = memberKind(mem.text);
        const item = sort.itemProps(i);
        return (
          <div key={`${mem.line}:${i}`} className="member-slot">
            {sort.markerBefore(i) && <div className="sort-marker" />}
            <div {...item} className={`member-row ${kind} ${props.activeMember === mem.line ? "active" : ""} ${item.className}`}>
              <span className="drag-handle" title="ドラッグで並べ替え">
                <GripVertical size={13} />
              </span>
              <span className="member-kind" title={kind}>
                {kind === "method" ? "ƒ" : kind === "separator" ? "—" : "•"}
              </span>
              <CommitInput
                value={mem.text}
                mono
                onCommit={(v) => (v.trim() ? commit(updateMember(info.lines, e, mem, v.trim())) : commit(deleteMember(e, mem)))}
              />
              <div className="row-actions">
                <button className="mini-btn danger" title="削除" onClick={() => commit(deleteMember(e, mem))}>
                  <X size={13} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
      {sort.markerAtEnd(members.length) && <div className="sort-marker" />}
    </div>
  );
}

// ------------------------------------------------------------------ multi

const SEL_LABELS: Record<string, string> = { package: "パッケージ", entity: "要素", relation: "関係", participant: "参加者", message: "メッセージ", member: "メンバー", line: "行" };

function MultiPanel({ info }: { info: DiagramInfo }) {
  const multi = useApp((s) => s.multi);
  const m = info.model;
  const counts = new Map<string, number>();
  for (const s of multi) counts.set(s.type, (counts.get(s.type) ?? 0) + 1);
  const hasShapes = multi.some((s) => s.type === "entity" || s.type === "participant");
  const nameOf = (s: (typeof multi)[number]): string => {
    if (s.type === "entity" || s.type === "participant") return s.id;
    if (s.type === "package" && m && m.type !== "sequence") return packageAt(m, s.line)?.display ?? "";
    if (s.type === "package" && m?.type === "sequence") return boxAt(m, s.line)?.title || "グループ";
    if (s.type === "relation" && m && m.type !== "sequence") {
      const r = m.relations.find((x) => x.line === s.line);
      return r ? `${r.from} ${r.arrow} ${r.to}` : "";
    }
    if (s.type === "message" && m?.type === "sequence") {
      const x = m.messages.find((y) => y.line === s.line);
      return x ? `${x.from} → ${x.to} : ${x.label}` : "";
    }
    return `${s.line + 1} 行目`;
  };
  return (
    <>
      <div className="panel-header">
        <div>
          <div className="panel-title">{multi.length} 個を選択中</div>
          <div className="panel-subtitle">{[...counts].map(([t, n]) => `${SEL_LABELS[t] ?? t} ${n}`).join(" / ")}</div>
        </div>
        <div className="panel-actions">
          <button className="icon-btn danger" title="まとめて削除 (Delete)" onClick={() => deleteSelection(info, null)}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="panel-body">
        <Field label={hasShapes ? "色 (要素は背景色・線は線の色)" : "線の色"}>
          <ColorField value="" onChange={(v) => commit(colorMany(m, multi, v))} />
        </Field>
        {m?.type === "sequence" && multi.some((s) => s.type === "message") && (
          <Field label="フラグメントで囲む" hint={`メッセージ ${multi.filter((s) => s.type === "message").length} 件`}>
            <div className="chip-row">
              {(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) => (
                <button
                  key={k}
                  className="chip"
                  title={FRAGMENT_LABELS[k]}
                  onClick={() =>
                    commit(
                      wrapMessages(
                        m,
                        info.lines,
                        multi.filter((s) => s.type === "message").map((s) => (s as { line: number }).line),
                        k,
                        FRAGMENT_DEFAULT_LABEL[k],
                      ),
                    )
                  }
                >
                  {k}
                </button>
              ))}
            </div>
          </Field>
        )}
        {m?.type === "sequence" && multi.some((s) => s.type === "participant") && (
          <BoxField model={m} ids={multi.filter((s) => s.type === "participant").map((s) => (s as { id: string }).id)} current={undefined} />
        )}
        {m && m.type !== "sequence" && multi.some((s) => s.type === "entity" || s.type === "package") && (
          <PackageField model={m} info={info} sels={multi.filter((s) => s.type === "entity" || s.type === "package")} current={undefined} />
        )}
        {hasShapes && (
          <Field label="ステレオタイプ" hint="まとめて設定">
            <CommitInput value="" placeholder="例: Entity" onCommit={(v) => commit(stereotypeMany(m, multi, v.trim()))} />
          </Field>
        )}
        <div className="subsection">
          <div className="subsection-title">選択中の項目</div>
          <div className="chip-row">
            {multi.map((s) => (
              <button key={selKey(s)} className="chip" title="この項目だけを選択" onClick={() => useApp.getState().select(s)}>
                {nameOf(s)}
              </button>
            ))}
          </div>
        </div>
        <div className="hint">Ctrl+クリックで追加・解除、空白をドラッグで範囲選択、Ctrl+A ですべて選択できます。</div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------- note

function NotePanel({ note, info }: { note: Note; info: DiagramInfo }) {
  const focus = usePendingFocus(`note:${note.line}`);
  const m = info.model;
  const sequence = m?.type === "sequence";
  const opts = { sequence };
  const targets = m ? (m.type === "sequence" ? m.participants.map((p) => p.id) : m.entities.map((e) => e.id)) : [];
  const positions: NotePosition[] = sequence ? ["left", "right", "over", "across"] : ["left", "right", "top", "bottom", "floating", "link"];
  const onMessage = sequence && !note.target && (note.position === "left" || note.position === "right");
  const attached = note.position !== "floating" && note.position !== "across" && note.position !== "link";
  const subtitle = onMessage
    ? `直前のメッセージの${NOTE_POSITION_LABELS[note.position]}`
    : attached
      ? `${note.target} の${NOTE_POSITION_LABELS[note.position]}`
      : NOTE_POSITION_LABELS[note.position];
  const targetOptions = [
    ...(sequence && note.position !== "over" ? [{ value: "", label: "(直前のメッセージ)" }] : []),
    ...targets.map((t) => ({ value: t, label: t })),
  ];
  return (
    <>
      <PanelHeader title="ノート" subtitle={subtitle} info={info} />
      <div className="panel-body">
        <Field label="内容" hint="Ctrl+Enter で確定">
          <CommitInput value={note.text} multiline {...focus} onCommit={(v) => commit(updateNote(note, { text: v.trim() || "メモ" }, opts))} />
        </Field>
        <Field label="位置">
          <Select
            value={note.position}
            options={positions.map((p) => ({ value: p, label: NOTE_POSITION_LABELS[p] }))}
            onChange={(v) => {
              const position = v as NotePosition;
              const needsTarget = position === "top" || position === "bottom" || position === "over" || (!sequence && (position === "left" || position === "right"));
              const keepsTarget = position !== "floating" && position !== "across" && position !== "link";
              const target = keepsTarget ? note.target || (needsTarget ? targets[0] ?? "" : "") : "";
              commit(updateNote(note, { position, target }, opts));
            }}
          />
        </Field>
        {attached && (
          <Field label="付ける相手">
            <Select value={note.target} options={targetOptions} onChange={(v) => commit(updateNote(note, { target: v }, opts))} />
          </Field>
        )}
        <Field label="背景色">
          <ColorField value={note.color} onChange={(v) => commit(updateNote(note, { color: v }, opts))} />
        </Field>
      </div>
    </>
  );
}

// --------------------------------------------------------------- fragment

function FragmentPanel({ fragment: f, info }: { fragment: Fragment; info: DiagramInfo }) {
  const m = info.model as SequenceModel;
  const inside = m.messages.filter((x) => x.line > f.line && x.line < f.endLine).length;
  return (
    <>
      <PanelHeader title={`${f.keyword} ${f.label}`.trim()} subtitle={`複合フラグメント・メッセージ ${inside} 件`} info={info} />
      <div className="panel-body">
        <Field label="種類">
          <Select
            value={f.keyword}
            options={(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) => ({ value: k, label: FRAGMENT_LABELS[k] }))}
            onChange={(v) => commit(updateFragment(f, { keyword: v }))}
          />
        </Field>
        <Field label="ラベル (条件)">
          <CommitInput value={f.label} placeholder="例: 在庫あり" onCommit={(v) => commit(updateFragment(f, { label: v.trim() }))} />
        </Field>
        {(f.keyword === "alt" || f.keyword === "par") && (
          <Field label="分岐 (else)" hint={`${f.elses.length + 1} 分岐`}>
            <div className="button-row">
              <button className="btn" onClick={() => commit(addElse(f))}>
                <Plus size={14} /> else を追加
              </button>
            </div>
          </Field>
        )}
        <div className="subsection">
          <button className="btn" onClick={() => {
            commit(unwrapFragment(info.lines, f));
            useApp.getState().select(null);
          }}>
            <X size={14} /> 枠を外す (中のメッセージは残す)
          </button>
          <div className="hint">Delete キーでも枠だけを外せます。中のメッセージや入れ子のフラグメントは消えません。</div>
        </div>
      </div>
    </>
  );
}
