import { ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, Code2, GripVertical, Plus, Trash2, X } from "lucide-react";
import { revealLine } from "../lib/editorBridge";
import {
  addMember,
  arrowColor,
  arrowDirection,
  setArrowDirection,
  type Direction,
  deleteMember,
  deployBaseName,
  entityKindsFor,
  memberKind,
  moveMemberTo,
  parseColorSpec,
  patchColorSpec,
  relationLabel,
  relationType,
  relationTypesFor,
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
  packageAt,
  packageKindsFor,
  packageEntities,
  packageTree,
  renamePackage,
  unwrapPackage,
  updatePackage,
  wrapInPackage,
} from "../lib/plantuml/packageEdits";
import type { Selection } from "../lib/plantuml/lineEdits";
import { plainLabel } from "../lib/plantuml/names";
import { addParticipantToBox, boxAt, boxMembers, moveToBox, unwrapBox, updateBox, wrapInBox } from "../lib/plantuml/boxEdits";
import { DIAGRAM_LABELS, VISUAL_TYPES } from "../lib/plantuml/detect";
import { localized, t } from "../lib/i18n";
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
import { ColorField, CommitInput, Field, Select, Toggle } from "./ui";
import { ActivationGlyph, BorderGlyph, MessageGlyph, RelationGlyph, ShapeGlyph } from "./glyphs";
import { ChoiceGrid, DirectionPad, FieldGroup, Section } from "./pickers";
import { STYLE_OPTIONS, readStyle, writeStyle } from "../lib/plantuml/style";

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
            title={t("insp.showInCode")}
            onClick={() => {
              useApp.getState().setMode("split");
              setTimeout(() => revealLine(line), 0);
            }}
          >
            <Code2 size={16} />
          </button>
        )}
        <button className="icon-btn danger" title={t("insp.deleteTitle")} onClick={() => deleteSelection(props.info, selection)}>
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
  const kinds = entityKindsFor(model.type);
  const isObject = model.type === "object";
  const isDeploy = model.type === "deployment";
  const memberCount = e.members.length + e.extMembers.length;
  const related = model.relations.filter((r) => r.from === e.id || r.to === e.id);
  const kindLabel = kinds.find((k) => k.kind === e.kind)?.label ?? e.kind;

  return (
    <>
      <PanelHeader title={plainLabel(e.display)} subtitle={kindLabel + (e.implicit ? t("insp.undeclared") : "")} info={info} />
      <div className="panel-body">
        <Section title={t("insp.section.basics")}>
          <Field label={t("insp.name")}>
            <CommitInput value={e.id} {...focus} onCommit={(v) => commit(renameEntity(model, info.lines, e, v, { idOnly: true }))} />
          </Field>
          {(e.decl.aliased || isDeploy) && (
            <Field label={t("insp.displayName")} hint={isDeploy ? t("insp.displayNameHint") : undefined}>
              <CommitInput value={e.display} onCommit={(v) => commit(updateEntity(model, e, { display: v }))} />
            </Field>
          )}
          <FieldGroup label={t("insp.kind")}>
            <ChoiceGrid
              label={t("insp.kind")}
              value={e.keyword.toLowerCase().replace(/\s+/g, " ")}
              options={kinds.map((k) => ({ value: k.keyword, label: k.label, glyph: <ShapeGlyph kind={k.kind} /> }))}
              onChange={(v) => commit(updateEntity(model, e, { keyword: v }))}
            />
          </FieldGroup>
          <Field label={t("insp.stereotype")} hint={t("insp.stereotypeHint")}>
            <CommitInput value={e.decl.stereotype} placeholder={t("insp.stereotypeExample")} onCommit={(v) => commit(updateEntity(model, e, { stereotype: v }))} />
          </Field>
        </Section>
        <Section title={t("insp.section.look")}>
          <ColorSpecFields spec={e.decl.color} border={e.kind !== "object" && e.kind !== "map"} onChange={(color) => commit(updateEntity(model, e, { color }))} />
        </Section>
        <Section title={t("insp.section.layout")}>
          <PackageField model={model} info={info} sels={[{ type: "entity", id: e.id }]} current={entityPackage(model, e)} />
        </Section>

        {!isDeploy && (
        <div className="subsection">
          <div className="subsection-title">
            {isObject ? t("insp.fields") : t("insp.members")}
            <span className="count">{memberCount}</span>
            <span className="subsection-hint">{t("insp.dragToReorder")}</span>
          </div>
          <MemberList entity={e} members={e.members} info={info} activeMember={activeMember} />
          {e.extMembers.length > 0 && <MemberList entity={e} members={e.extMembers} info={info} activeMember={activeMember} />}
          <div className="button-row">
            {isObject ? (
              <button className="btn" onClick={() => commit(addMember(model, e, e.kind === "map" ? t("src.mapEntry") : t("src.objectField")))}>
                <Plus size={14} /> {t("insp.field")}
              </button>
            ) : e.kind === "enum" ? (
              <button className="btn" onClick={() => commit(addMember(model, e, "VALUE"))}>
                <Plus size={14} /> {t("insp.value")}
              </button>
            ) : (
              <>
                <button className="btn" onClick={() => commit(addMember(model, e, t("src.attribute")))}>
                  <Plus size={14} /> {t("insp.attribute")}
                </button>
                <button className="btn" onClick={() => commit(addMember(model, e, t("src.operation")))}>
                  <Plus size={14} /> {t("insp.operation")}
                </button>
                <button className="btn ghost" onClick={() => commit(addMember(model, e, "--"))} title={t("insp.separator")}>
                  ―
                </button>
              </>
            )}
          </div>
          {!isObject && <div className="hint">{t("insp.visibilityHint")}</div>}
        </div>
        )}

        {related.length > 0 && (
          <div className="subsection">
            <div className="subsection-title">
              {t("insp.relations")}<span className="count">{related.length}</span>
            </div>
            {related.map((r) => (
              <button key={r.line} className="link-row" onClick={() => useApp.getState().select({ type: "relation", line: r.line })}>
                <span className="link-type">{relationLabel(model.type, relationType(r.arrow))}</span>
                <span className="link-ends">
                  {r.from} <RelationGlyph type={relationType(r.arrow)} w={34} /> {r.to}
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
  const types = relationTypesFor(model.type).includes(type) ? relationTypesFor(model.type) : [...relationTypesFor(model.type), type];
  return (
    <>
      <PanelHeader title={relationLabel(model.type, type)} subtitle={`${rel.from} → ${rel.to}`} info={info} />
      <div className="panel-body">
        <div className="relation-preview" style={{ color: arrowColor(rel.arrow) || undefined }}>
          <span className="rel-end">{rel.from}</span>
          <RelationGlyph type={type} w={64} />
          <span className="rel-end">{rel.to}</span>
        </div>
        <Section title={t("insp.section.line")}>
          <FieldGroup label={t("insp.kind")}>
            <ChoiceGrid
              label={t("insp.kind")}
              value={type}
              options={types.map((x) => ({ value: x, label: relationLabel(model.type, x), glyph: <RelationGlyph type={x} w={40} /> }))}
              onChange={(v) => commit(setRelationType(rel, v as RelationType))}
            />
          </FieldGroup>
          <Field label={t("insp.lineColor")}>
            <ColorField value={arrowColor(rel.arrow)} onChange={(v) => commit(updateRelation(rel, { arrow: setArrowColor(rel.arrow, v) }))} />
          </Field>
        </Section>
        <Section title={t("insp.section.text")}>
          <Field label={t("insp.label")}>
            <CommitInput value={rel.label} placeholder={t("insp.relationLabelExample")} onCommit={(v) => commit(updateRelation(rel, { label: v.trim() }))} />
          </Field>
          {model.type !== "deployment" && (
            <div className="field-pair">
              <Field label={t("insp.multiplicity", { name: rel.from })}>
                <CommitInput value={rel.fromCard} placeholder="1, 0..*" onCommit={(v) => commit(updateRelation(rel, { fromCard: v.trim() }))} />
              </Field>
              <Field label={t("insp.multiplicity", { name: rel.to })}>
                <CommitInput value={rel.toCard} placeholder="1, 0..*" onCommit={(v) => commit(updateRelation(rel, { toCard: v.trim() }))} />
              </Field>
            </div>
          )}
        </Section>
        <Section title={t("insp.section.layout")}>
          <FieldGroup label={t("insp.direction")} hint={t("insp.directionPadHint", { to: rel.to })}>
            <DirectionPad value={arrowDirection(rel.arrow)} onChange={(d: Direction) => commit(updateRelation(rel, { arrow: setArrowDirection(rel.arrow, d) }))} />
          </FieldGroup>
          <Field label={t("insp.ends")}>
            <div className="field-pair">
              <Select
                value={rel.from}
                options={model.entities.map((e) => ({ value: e.id, label: plainLabel(e.display) }))}
                onChange={(v) => commit(updateRelation(rel, { from: v }))}
              />
              <Select
                value={rel.to}
                options={model.entities.map((e) => ({ value: e.id, label: plainLabel(e.display) }))}
                onChange={(v) => commit(updateRelation(rel, { to: v }))}
              />
            </div>
          </Field>
          <div className="button-row">
            <button className="btn" onClick={() => commit(reverseRelation(rel))}>
              <ArrowLeftRight size={14} /> {t("insp.reverse")}
            </button>
          </div>
        </Section>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- package

const packageKindLabel = (model: ClassModel, p: Package) => packageKindsFor(model.type).find((k) => k.keyword === p.keyword.toLowerCase())?.label ?? p.keyword;

const LINE_STYLES = ["", "dashed", "dotted", "bold"] as const;

/**
 * Background color, plus border color and style (`#back;line:red;line.dashed`). Other parts of the spec are kept.
 * `border={false}`: PlantUML rejects any border spec on objects and maps.
 */
function ColorSpecFields(props: { spec: string; border?: boolean; onChange: (spec: string) => void }) {
  const c = parseColorSpec(props.spec);
  return (
    <>
      <Field label={t("insp.background")}>
        <ColorField value={c.back} onChange={(v) => props.onChange(patchColorSpec(props.spec, { back: v }))} />
      </Field>
      {props.border !== false && (
        <>
          <Field label={t("insp.borderColor")}>
            <ColorField value={c.line} onChange={(v) => props.onChange(patchColorSpec(props.spec, { line: v }))} />
          </Field>
          <FieldGroup label={t("insp.borderStyle")}>
            <ChoiceGrid
              label={t("insp.borderStyle")}
              cols={4}
              value={c.lineStyle}
              options={LINE_STYLES.map((v) => ({ value: v, label: t(`insp.borderStyle.${v || "solid"}`), glyph: <BorderGlyph style={v} /> }))}
              onChange={(v) => props.onChange(patchColorSpec(props.spec, { lineStyle: v as (typeof LINE_STYLES)[number] }))}
            />
          </FieldGroup>
        </>
      )}
    </>
  );
}

/** "Which package is this in?" picker plus "wrap in a new package". `current` undefined = mixed. */
function PackageField(props: { model: ClassModel; info: DiagramInfo; sels: Selection[]; current: Package | null | undefined; exclude?: Package }) {
  const { model, info, sels, current, exclude } = props;
  const options = [
    ...(current === undefined ? [{ value: "-", label: t("insp.chooseTarget") }] : []),
    { value: "", label: t("insp.noPackage") },
    ...packageTree(model)
      .filter(({ p }) => !exclude || !isWithin(p, exclude))
      .map(({ p, depth }) => ({ value: String(p.line), label: `${"　".repeat(depth)}${plainLabel(p.display)}` })),
  ];
  return (
    <Field label={t(model.type === "deployment" ? "insp.frame" : "insp.package")} hint={t("insp.packageHint")}>
      {model.packages.length > 0 && (
        <Select
          value={current === undefined ? "-" : current ? String(current.line) : ""}
          options={options}
          onChange={(v) => v !== "-" && commit(moveToPackage(model, info.lines, sels, v ? packageAt(model, Number(v)) ?? null : null))}
        />
      )}
      <div className="button-row">
        <button className="btn" onClick={() => commitAndFocus(wrapInPackage(model, info.lines, sels))}>
          <Plus size={14} /> {t(model.type === "deployment" ? "insp.wrapInNewFrame" : "insp.wrapInNewPackage")}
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
  const isDeploy = model.type === "deployment";
  const subtitleKey = isDeploy ? "insp.packageSubtitleDeploy" : isObject ? "insp.packageSubtitleObject" : "insp.packageSubtitleClass";
  return (
    <>
      <PanelHeader title={plainLabel(pkg.display)} subtitle={t(subtitleKey, { kind: packageKindLabel(model, pkg), count: total })} info={info} />
      <div className="panel-body">
        <Section title={t("insp.section.basics")}>
          <Field label={pkg.decl.aliased ? t("insp.displayName") : t("insp.name")}>
            <CommitInput value={pkg.display} {...focus} onCommit={(v) => commit(renamePackage(model, pkg, v))} />
          </Field>
          <FieldGroup label={t("insp.kind")}>
            <ChoiceGrid
              label={t("insp.kind")}
              value={pkg.keyword.toLowerCase()}
              options={packageKindsFor(model.type).map((k) => ({ value: k.keyword, label: k.label, glyph: <ShapeGlyph kind={k.keyword} /> }))}
              onChange={(v) => commit(updatePackage(pkg, { keyword: v }))}
            />
          </FieldGroup>
          <Field label={t("insp.stereotype")} hint={t("insp.stereotypeHint")}>
            <CommitInput value={pkg.decl.stereotype} placeholder={t("insp.layerExample")} onCommit={(v) => commit(updatePackage(pkg, { stereotype: v }))} />
          </Field>
        </Section>
        <Section title={t("insp.section.look")}>
          <ColorSpecFields spec={pkg.decl.color} onChange={(color) => commit(updatePackage(pkg, { color }))} />
        </Section>
        <Section title={t("insp.section.layout")}>
          <PackageField model={model} info={info} sels={[{ type: "package", line: pkg.line }]} current={packageAt(model, pkg.parent ?? -1) ?? null} exclude={pkg} />
        </Section>

        <div className="subsection">
          <div className="subsection-title">
            {t("insp.contents")}<span className="count">{classes.length + subs.length}</span>
            <span className="subsection-hint">{t(isDeploy ? "insp.dragElementsInOut" : "insp.dragClassesInOut")}</span>
          </div>
          <div className="chip-row">
            {subs.map((x) => (
              <button key={`p${x.line}`} className="chip" title={t("insp.selectPackage")} onClick={() => useApp.getState().select({ type: "package", line: x.line })}>
                ▭ {plainLabel(x.display)}
              </button>
            ))}
            {classes.map((e) => (
              <button key={e.id} className="chip" title={t(isDeploy ? "insp.selectElement" : "insp.selectClass")} onClick={() => useApp.getState().select({ type: "entity", id: e.id })}>
                {plainLabel(e.display)}
              </button>
            ))}
          </div>
          <div className="button-row">
            {isDeploy ? (
              (["rectangle", "node", "component", "file"] as const).map((k) => (
                <button key={k} className="btn" onClick={() => commitAndFocus(addEntityToPackage(model, pkg, k, deployBaseName(k)))}>
                  <Plus size={14} /> {t(`deployKind.${k}`)}
                </button>
              ))
            ) : isObject ? (
              <button className="btn" onClick={() => commitAndFocus(addEntityToPackage(model, pkg, "object", "obj"))}>
                <Plus size={14} /> {t("insp.object")}
              </button>
            ) : (
              <>
                <button className="btn" onClick={() => commitAndFocus(addEntityToPackage(model, pkg, "class", "Class"))}>
                  <Plus size={14} /> {t("insp.class")}
                </button>
                <button className="btn" onClick={() => commitAndFocus(addEntityToPackage(model, pkg, "interface", "Interface"))}>
                  <Plus size={14} /> {t("insp.interface")}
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
              <X size={14} /> {t("insp.unwrapPackage")}
            </button>
            <button
              className="btn"
              onClick={() => {
                commit(deletePackageWithContents(model, pkg));
                useApp.getState().select(null);
              }}
            >
              <Trash2 size={14} /> {t("insp.deleteWithContents")}
            </button>
          </div>
          <div className="hint">{t("insp.packageDeleteHint")}</div>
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
    ...(current === undefined ? [{ value: "-", label: t("insp.chooseTarget") }] : []),
    { value: "", label: t("insp.none") },
    ...model.boxes.map((b) => ({ value: String(b.line), label: b.title || t("insp.unnamed") })),
  ];
  return (
    <Field label={t("insp.group")} hint={t("insp.groupHint")}>
      {single && model.boxes.length > 0 && (
        <Select
          value={current ? String(current.line) : ""}
          options={options}
          onChange={(v) => commit(moveToBox(model, single, v ? boxAt(model, Number(v)) ?? null : null))}
        />
      )}
      <div className="button-row">
        <button className="btn" onClick={() => commitAndFocus(wrapInBox(model, ids))}>
          <Plus size={14} /> {t("insp.wrapInNewGroup")}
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
      <PanelHeader title={box.title || t("insp.unnamed")} subtitle={t("insp.boxSubtitle", { count: members.length })} info={info} />
      <div className="panel-body">
        <Field label={t("insp.name")} hint={t("insp.boxNameHint")}>
          <CommitInput value={box.title} {...focus} placeholder={t("insp.boxNameExample")} onCommit={(v) => commit(updateBox(box, { title: v.trim() }))} />
        </Field>
        <Field label={t("insp.background")}>
          <ColorField value={box.color} onChange={(v) => commit(updateBox(box, { color: v }))} />
        </Field>
        <div className="subsection">
          <div className="subsection-title">
            {t("insp.participants")}<span className="count">{members.length}</span>
            <span className="subsection-hint">{t("insp.dragParticipantsInOut")}</span>
          </div>
          <div className="chip-row">
            {members.map((p) => (
              <button key={p.id} className="chip" title={t("insp.selectParticipant")} onClick={() => useApp.getState().select({ type: "participant", id: p.id })}>
                {p.display}
              </button>
            ))}
          </div>
          <div className="button-row">
            <button className="btn" onClick={() => commitAndFocus(addParticipantToBox(model, box))}>
              <Plus size={14} /> {t("insp.participant")}
            </button>
            <button className="btn" onClick={() => commitAndFocus(addParticipantToBox(model, box, "actor", t("src.actor")))}>
              <Plus size={14} /> {t("insp.actor")}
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
            <X size={14} /> {t("insp.unwrapBox")}
          </button>
          <div className="hint">{t("insp.boxDeleteHint")}</div>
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
        <Section title={t("insp.section.basics")}>
          <Field label={t("insp.nameId")}>
            <CommitInput value={p.id} {...focus} onCommit={(v) => commit(renameParticipant(model, info.lines, p, v, { idOnly: true }))} />
          </Field>
          <Field label={t("insp.displayName")}>
            <CommitInput value={p.display} onCommit={(v) => commit(updateParticipant(model, p, { display: v }))} />
          </Field>
          <FieldGroup label={t("insp.kind")}>
            <ChoiceGrid
              label={t("insp.kind")}
              value={p.kind}
              options={PARTICIPANT_KINDS.map((k) => ({ value: k, label: PARTICIPANT_LABELS[k], glyph: <ShapeGlyph kind={k} /> }))}
              onChange={(v) => commit(updateParticipant(model, p, { kind: v }))}
            />
          </FieldGroup>
          <Field label={t("insp.stereotype")} hint={t("insp.stereotypeHint")}>
            <CommitInput value={p.decl.stereotype} onCommit={(v) => commit(updateParticipant(model, p, { stereotype: v }))} />
          </Field>
        </Section>
        <Section title={t("insp.section.look")}>
          <Field label={t("insp.color")}>
            <ColorField value={p.decl.color} onChange={(v) => commit(updateParticipant(model, p, { color: v }))} />
          </Field>
          <FootboxToggle info={info} />
        </Section>
        <Section title={t("insp.section.layout")}>
        <BoxField model={model} ids={[p.id]} current={boxOf(model, p)} single={p} />
        <FieldGroup label={t("insp.order")} hint={t("insp.keysHint", { keys: "← →" })}>
          <div className="button-row">
            <button className="btn" title={t("insp.keyTitle", { key: "←" })} disabled={idx <= 0} onClick={() => commit(moveParticipant(model, p, -1))}>
              <ArrowLeft size={14} /> {t("insp.left")} <kbd className="kbd">←</kbd>
            </button>
            <button className="btn" title={t("insp.keyTitle", { key: "→" })} disabled={idx >= model.participants.length - 1} onClick={() => commit(moveParticipant(model, p, 1))}>
              {t("insp.right")} <ArrowRight size={14} /> <kbd className="kbd">→</kbd>
            </button>
          </div>
        </FieldGroup>
        </Section>
        {others.length > 0 && (
          <FieldGroup label={t("insp.sendMessage")}>
            <div className="chip-row">
              {others.map((q) => (
                <button key={q.id} className="chip" onClick={() => commit(addMessage(model, p.id, q.id))}>
                  → {q.display}
                </button>
              ))}
              <button className="chip" onClick={() => commit(addMessage(model, p.id, p.id))}>
                {t("insp.self")}
              </button>
            </div>
          </FieldGroup>
        )}
      </div>
    </>
  );
}

function MessagePanel({ model, msg, info }: { model: SequenceModel; msg: Message; info: DiagramInfo }) {
  const idx = model.messages.indexOf(msg);
  const options = model.participants.map((p) => ({ value: p.id, label: p.display }));
  // PlantUML: `[` only works as a sender (from the left edge), `]` only as a receiver.
  const externalFrom = [{ value: "[", label: t("insp.externalFrom") }];
  const externalTo = [{ value: "]", label: t("insp.externalTo") }];
  const arrowOptions = MESSAGE_STYLES.map((s) => ({ value: s.arrow, label: s.label, title: t(`messageStyle.${s.style}.desc`), glyph: <MessageGlyph arrow={s.arrow} /> }));
  const name = (id: string) => (id === "[" || id === "]" ? t("insp.outside") : model.participants.find((p) => p.id === id)?.display ?? id);
  // PlantUML rejects a destroyed participant that is still used further down (messages, activate ...).
  const usedLater =
    model.messages.some((x) => x.line > msg.line && (x.from === msg.to || x.to === msg.to)) ||
    info.lines.slice(msg.line + 1).some((l) => /^\s*(activate|deactivate|destroy)\s+(\S+)/i.exec(l)?.[2]?.replace(/"/g, "") === msg.to);
  if (msg.kind === "return") {
    return (
      <>
        <PanelHeader title="return" subtitle={t("insp.returnSubtitle")} info={info} />
        <div className="panel-body">
          <Field label={t("insp.label")}>
            <CommitInput value={msg.label} onCommit={(v) => commit(updateMessage(msg, { label: v.trim() }))} />
          </Field>
        </div>
      </>
    );
  }
  return (
    <>
      <PanelHeader title={msg.label || t("insp.noLabel")} subtitle={msg.from === msg.to ? t("insp.selfMessage", { name: name(msg.from) }) : `${name(msg.from)} → ${name(msg.to)}`} info={info} />
      <div className="panel-body">
        <div className="relation-preview">
          <span className="rel-end">{name(msg.from)}</span>
          <MessageGlyph arrow={msg.arrow} w={64} />
          <span className="rel-end">{name(msg.to)}</span>
        </div>
        <Section title={t("insp.section.basics")}>
          <Field label={t("insp.label")}>
            <CommitInput value={msg.label} placeholder={t("insp.messageName")} onCommit={(v) => commit(updateMessage(msg, { label: v.trim() }))} />
          </Field>
          <div className="field-pair">
            <Field label={t("insp.sender")}>
              <Select value={msg.from} options={[...options, ...externalFrom]} onChange={(v) => commit(updateMessage(msg, { from: v }))} />
            </Field>
            <Field label={t("insp.receiver")}>
              <Select value={msg.to} options={[...options, ...externalTo]} onChange={(v) => commit(updateMessage(msg, { to: v }))} />
            </Field>
          </div>
        </Section>
        <Section title={t("insp.section.line")}>
          <FieldGroup label={t("insp.arrow")}>
            <ChoiceGrid label={t("insp.arrow")} value={msg.arrow} options={arrowOptions} onChange={(v) => commit(updateMessage(msg, { arrow: v }))} />
          </FieldGroup>
          <FieldGroup label={t("insp.activation")} hint={t("insp.activationHint")}>
            <ChoiceGrid
              label={t("insp.activation")}
              value={msg.activation}
              options={[
                { value: "", label: t("insp.activationNone") },
                { value: "++", label: t("insp.activationOn") },
                { value: "--", label: t("insp.activationOff") },
                { value: "**", label: t("insp.activationCreate") },
                { value: "!!", label: t("insp.activationDestroy"), disabled: usedLater, title: usedLater ? t("insp.destroyUsedLater", { name: name(msg.to) }) : undefined },
              ].map((o) => ({ ...o, glyph: <ActivationGlyph value={o.value} /> }))}
              onChange={(v) => commit(updateMessage(msg, { activation: v }))}
            />
          </FieldGroup>
        </Section>
        <Section title={t("insp.section.layout")}>
        <FieldGroup label={t("insp.sequenceOrder")} hint={t("insp.keysHint", { keys: "↑ ↓" })}>
          <div className="button-row">
            <button className="btn" title={t("insp.keyTitle", { key: "↑" })} disabled={idx <= 0} onClick={() => commit(moveMessage(model, info.lines, msg, -1))}>
              <ArrowUp size={14} /> {t("insp.up")} <kbd className="kbd">↑</kbd>
            </button>
            <button className="btn" title={t("insp.keyTitle", { key: "↓" })} disabled={idx >= model.messages.length - 1} onClick={() => commit(moveMessage(model, info.lines, msg, 1))}>
              <ArrowDown size={14} /> {t("insp.down")} <kbd className="kbd">↓</kbd>
            </button>
            <button className="btn" onClick={() => commit(updateMessage(msg, { from: msg.to, to: msg.from }))}>
              <ArrowLeftRight size={14} /> {t("insp.flip")}
            </button>
          </div>
        </FieldGroup>
        <FieldGroup label={t("insp.wrapInCombinedFragment")}>
          <div className="chip-row">
            {(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) => (
              <button key={k} className="chip" title={FRAGMENT_LABELS[k]} onClick={() => commit(wrapInFragment(info.lines, msg.line, msg.line, k, k === "loop" ? t("src.loopCondition") : k === "group" ? t("src.group") : t("src.condition")))}>
                {FRAGMENT_LABELS[k]}
              </button>
            ))}
          </div>
        </FieldGroup>
        </Section>
      </div>
    </>
  );
}

/**
 * `hide footbox`: participants drawn only at the top. Written into this diagram; when the style
 * settings hide them for every sequence diagram, says so and offers to open those settings.
 */
function FootboxToggle({ info }: { info: DiagramInfo }) {
  const opt = STYLE_OPTIONS.find((o) => o.key === "footbox")!;
  const pref = useApp((s) => s.settings.styles[info.type]?.footbox === "true");
  const inFile = readStyle(info.lines, info.block, opt).line !== null;
  const hidden = inFile || pref;
  return (
    <div className="field">
      <Toggle label={t("insp.footbox")} checked={!hidden} onChange={(show) => commit({ edits: writeStyle(info.lines, info.block, opt, show ? "" : "true") })} />
      {pref && !inFile && (
        <div className="hint">
          {t("insp.footboxByStyle")}{" "}
          <button className="link-btn" onClick={() => !useApp.getState().stylePanelOpen && useApp.getState().toggleStylePanel()}>
            {t("insp.openStyle")}
          </button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ other

function LinePanel({ line, info }: { line: number; info: DiagramInfo }) {
  return (
    <>
      <PanelHeader title={t("insp.lineN", { line: line + 1 })} subtitle={t("insp.editSource")} info={info} />
      <div className="panel-body">
        <Field label={t("insp.content")}>
          <CommitInput value={info.lines[line]} mono multiline onCommit={(v) => commit({ edits: [{ kind: "replace", line, text: v.replace(/\n/g, " ") }], select: { type: "line", line } })} />
        </Field>
        <div className="hint">{t("insp.lineHint")}</div>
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
        <div className="overview-type">{t("insp.emptyTitle")}</div>
        <ul className="tips">
          <li>{t("insp.emptyTip1")}</li>
          <li>{t("insp.emptyTip2")}</li>
          <li>{t("insp.emptyTip3")}</li>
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
            <Stat text={t("insp.statElements", { count: m.entities.length })} />
          </span>
          <span>
            <Stat text={t("insp.statRelations", { count: m.relations.length })} />
          </span>
        </div>
      )}
      {m?.type === "sequence" && (
        <div className="stats">
          <span>
            <Stat text={t("insp.statParticipants", { count: m.participants.length })} />
          </span>
          <span>
            <Stat text={t("insp.statMessages", { count: m.messages.length })} />
          </span>
        </div>
      )}
      {m?.type === "sequence" && (
        <Section title={t("insp.section.diagram")}>
          <FootboxToggle info={info} />
        </Section>
      )}
      <ul className="tips">
        {supported ? (
          <>
            <li>{t("insp.tipVisual1")}</li>
            <li>{t("insp.tipVisual2")}</li>
            <li>{t("insp.tipVisual3")}</li>
            <li>{t("insp.tipVisual4")}</li>
            <li>{t("insp.tipVisual5")}</li>
          </>
        ) : (
          <>
            <li>{t("insp.tipText1")}</li>
            <li>{t("insp.tipText2")}</li>
          </>
        )}
        <li>{t("insp.tipZoom")}</li>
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
              <span className="drag-handle" title={t("insp.dragToReorder")}>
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
                <button className="mini-btn danger" title={t("insp.delete")} onClick={() => commit(deleteMember(e, mem))}>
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

const SEL_LABELS: Readonly<Record<string, string>> = localized({
  package: "selType.package",
  entity: "selType.entity",
  relation: "selType.relation",
  participant: "selType.participant",
  message: "selType.message",
  member: "selType.member",
  line: "selType.line",
});

/** "12 elements" with the number in bold (the number is wherever the message puts it). */
function Stat({ text }: { text: string }) {
  const m = /^(\D*)(\d+)(.*)$/.exec(text);
  if (!m) return <>{text}</>;
  return (
    <>
      {m[1]}
      <b>{m[2]}</b>
      {m[3]}
    </>
  );
}

function MultiPanel({ info }: { info: DiagramInfo }) {
  const multi = useApp((s) => s.multi);
  const m = info.model;
  const counts = new Map<string, number>();
  for (const s of multi) counts.set(s.type, (counts.get(s.type) ?? 0) + 1);
  const hasShapes = multi.some((s) => s.type === "entity" || s.type === "participant");
  const nameOf = (s: (typeof multi)[number]): string => {
    if (s.type === "entity" || s.type === "participant") return s.id;
    if (s.type === "package" && m && m.type !== "sequence") return packageAt(m, s.line)?.display ?? "";
    if (s.type === "package" && m?.type === "sequence") return boxAt(m, s.line)?.title || t("src.group");
    if (s.type === "relation" && m && m.type !== "sequence") {
      const r = m.relations.find((x) => x.line === s.line);
      return r ? `${r.from} ${r.arrow} ${r.to}` : "";
    }
    if (s.type === "message" && m?.type === "sequence") {
      const x = m.messages.find((y) => y.line === s.line);
      return x ? `${x.from} → ${x.to} : ${x.label}` : "";
    }
    return t("insp.lineN", { line: s.line + 1 });
  };
  return (
    <>
      <div className="panel-header">
        <div>
          <div className="panel-title">{t("insp.selectedCount", { count: multi.length })}</div>
          <div className="panel-subtitle">{[...counts].map(([t, n]) => `${SEL_LABELS[t] ?? t} ${n}`).join(" / ")}</div>
        </div>
        <div className="panel-actions">
          <button className="icon-btn danger" title={t("insp.deleteAll")} onClick={() => deleteSelection(info, null)}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="panel-body">
        <Field label={hasShapes ? t("insp.colorMixed") : t("insp.lineColor")}>
          <ColorField value="" onChange={(v) => commit(colorMany(m, multi, v))} />
        </Field>
        {m?.type === "sequence" && multi.some((s) => s.type === "message") && (
          <Field label={t("insp.wrapInFragment")} hint={t("insp.messageCount", { count: multi.filter((s) => s.type === "message").length })}>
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
          <Field label={t("insp.stereotype")} hint={t("insp.setAll")}>
            <CommitInput value="" placeholder={t("insp.entityExample")} onCommit={(v) => commit(stereotypeMany(m, multi, v.trim()))} />
          </Field>
        )}
        <div className="subsection">
          <div className="subsection-title">{t("insp.selectedItems")}</div>
          <div className="chip-row">
            {multi.map((s) => (
              <button key={selKey(s)} className="chip" title={t("insp.selectOnly")} onClick={() => useApp.getState().select(s)}>
                {nameOf(s)}
              </button>
            ))}
          </div>
        </div>
        <div className="hint">{t("insp.multiHint")}</div>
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
    ? t("insp.noteOnMessage", { position: NOTE_POSITION_LABELS[note.position] })
    : attached
      ? t("insp.noteOnTarget", { target: note.target, position: NOTE_POSITION_LABELS[note.position] })
      : NOTE_POSITION_LABELS[note.position];
  const targetOptions = [
    ...(sequence && note.position !== "over" ? [{ value: "", label: t("insp.previousMessage") }] : []),
    ...targets.map((t) => ({ value: t, label: t })),
  ];
  return (
    <>
      <PanelHeader title={t("insp.note")} subtitle={subtitle} info={info} />
      <div className="panel-body">
        <Field label={t("insp.content")} hint={t("insp.ctrlEnter")}>
          <CommitInput value={note.text} multiline {...focus} onCommit={(v) => commit(updateNote(note, { text: v.trim() || t("src.note") }, opts))} />
        </Field>
        <Field label={t("insp.position")}>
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
          <Field label={t("insp.attachTo")}>
            <Select value={note.target} options={targetOptions} onChange={(v) => commit(updateNote(note, { target: v }, opts))} />
          </Field>
        )}
        <Field label={t("insp.background")}>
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
      <PanelHeader title={`${f.keyword} ${f.label}`.trim()} subtitle={t("insp.fragmentSubtitle", { count: inside })} info={info} />
      <div className="panel-body">
        <Field label={t("insp.kind")}>
          <Select
            value={f.keyword}
            options={(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) => ({ value: k, label: FRAGMENT_LABELS[k] }))}
            onChange={(v) => commit(updateFragment(f, { keyword: v }))}
          />
        </Field>
        <Field label={t("insp.labelCondition")}>
          <CommitInput value={f.label} placeholder={t("insp.conditionExample")} onCommit={(v) => commit(updateFragment(f, { label: v.trim() }))} />
        </Field>
        {(f.keyword === "alt" || f.keyword === "par") && (
          <Field label={t("insp.branches")} hint={t("insp.branchCount", { count: f.elses.length + 1 })}>
            <div className="button-row">
              <button className="btn" onClick={() => commit(addElse(f))}>
                <Plus size={14} /> {t("insp.addElse")}
              </button>
            </div>
          </Field>
        )}
        <div className="subsection">
          <button className="btn" onClick={() => {
            commit(unwrapFragment(info.lines, f));
            useApp.getState().select(null);
          }}>
            <X size={14} /> {t("insp.unwrapFragment")}
          </button>
          <div className="hint">{t("insp.fragmentDeleteHint")}</div>
        </div>
      </div>
    </>
  );
}
