/**
 * Tutorials, VS Code walkthrough style:
 *  - a list with one card (and progress bar) per tutorial,
 *  - a tutorial page: steps on the left (ticked when done), the step's picture on the right,
 *  - "Try it" opens the sample diagram with a small guide card that ticks steps off
 *    while the user works. Finished tutorials can be done again at any time.
 */
import { Check, ChevronLeft, CircleCheckBig, GraduationCap, List, Play, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "../lib/i18n";
import { newDocument } from "../lib/fileOps";
import { getTemplates } from "../lib/plantuml/templates";
import { markAll, markStep, resetProgress, snapshot, tr, tutorialById, TUTORIALS, type Snapshot, type Tutorial } from "../lib/tutorials";
import type { DiagramInfo } from "../lib/useDiagram";
import { useApp } from "../store";
import { Modal, TemplatePreview } from "./Dialogs";
import { ShapeGlyph } from "./glyphs";

/** Opens the sample in a new tab (direct editing) and shows the guide card at `step`. */
export function startTutorial(t: Tutorial, step: number) {
  const app = useApp.getState();
  const tpl = getTemplates().find((x) => x.id === t.sample);
  if (tpl) newDocument(tpl.source);
  app.setMode("visual");
  app.setCoach({ id: t.id, step });
  app.setDialog(null);
  app.requestFit();
}

function firstOpen(t: Tutorial, done: number[]): number {
  const i = t.steps.findIndex((_, k) => !done.includes(k));
  return i < 0 ? 0 : i;
}

function ProgressBar({ value, total }: { value: number; total: number }) {
  return (
    <div className="tut-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
      <div style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
    </div>
  );
}

export function TutorialsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  useLang();
  const page = useApp((s) => s.tutorialPage);
  const progress = useApp((s) => s.settings.tutorialProgress);
  const tut = page ? tutorialById(page) : undefined;
  return (
    <Modal title={t("tutorial.title")} onClose={onClose} wide className="tutorial-modal" bodyClassName="tutorial-body">
      {tut ? <TutorialPage tut={tut} done={progress[tut.id] ?? []} /> : <TutorialList progress={progress} />}
    </Modal>
  );
}

function TutorialList({ progress }: { progress: Record<string, number[]> }) {
  const t = useT();
  return (
    <div className="tut-list">
      <p className="tut-lead">{t("tutorial.lead")}</p>
      {TUTORIALS.map((x) => {
        const done = (progress[x.id] ?? []).length;
        const all = done >= x.steps.length;
        return (
          <button key={x.id} type="button" className="tut-card" onClick={() => useApp.setState({ tutorialPage: x.id })}>
            <span className="tut-card-icon">
              <ShapeGlyph kind={x.icon} />
            </span>
            <span className="tut-card-text">
              <span className="tut-card-title">
                {tr(x.title)}
                {all && <span className="tut-badge">{t("tutorial.done")}</span>}
              </span>
              <span className="tut-card-desc">{tr(x.description)}</span>
            </span>
            <ProgressBar value={done} total={x.steps.length} />
          </button>
        );
      })}
    </div>
  );
}

function TutorialPage({ tut, done }: { tut: Tutorial; done: number[] }) {
  const t = useT();
  const [open, setOpen] = useState(() => firstOpen(tut, done));
  const step = tut.steps[open];
  const all = done.length >= tut.steps.length;
  return (
    <div className="tut-page">
      <div className="tut-left">
        <button type="button" className="tut-back" onClick={() => useApp.setState({ tutorialPage: null })}>
          <ChevronLeft size={15} /> {t("tutorial.back")}
        </button>
        <h2 className="tut-title">{tr(tut.title)}</h2>
        <p className="tut-desc">{tr(tut.description)}</p>
        <button
          type="button"
          className="btn primary tut-try"
          onClick={() => {
            if (all) resetProgress(tut.id);
            startTutorial(tut, all ? 0 : firstOpen(tut, done));
          }}
        >
          {all ? <RotateCcw size={14} /> : <Play size={14} />} {all ? t("tutorial.tryAgain") : t("tutorial.try")}
        </button>
        <ol className="tut-steps">
          {tut.steps.map((s, i) => (
            <li key={s.id} className={`tut-step ${i === open ? "open" : ""} ${done.includes(i) ? "done" : ""}`}>
              <button type="button" className="tut-step-head" onClick={() => setOpen(i)}>
                <span className="tut-check">{done.includes(i) && <Check size={11} strokeWidth={3} />}</span>
                {tr(s.title)}
              </button>
              {i === open && (
                <div className="tut-step-body">
                  <p>{tr(s.body)}</p>
                  {s.keys && (
                    <div className="tut-keys">
                      {s.keys.map((k) => (
                        <kbd key={tr(k)} className="kbd">
                          {tr(k)}
                        </kbd>
                      ))}
                    </div>
                  )}
                  <button type="button" className="btn" onClick={() => startTutorial(tut, i)}>
                    <Play size={13} /> {t("tutorial.fromHere")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="tut-links">
          {!all && (
            <button type="button" className="tut-link" onClick={() => markAll(tut.id)}>
              <CircleCheckBig size={14} /> {t("tutorial.markDone")}
            </button>
          )}
          {done.length > 0 && (
            <button type="button" className="tut-link" onClick={() => resetProgress(tut.id)}>
              <RotateCcw size={14} /> {t("tutorial.reset")}
            </button>
          )}
        </div>
      </div>
      <div className="tut-right">
        <div className="tut-media">{step && <TemplatePreview source={tr(step.media)} />}</div>
        {step && <p className="tut-media-caption">{tr(step.title)}</p>}
      </div>
    </div>
  );
}

const POLL_MS = 400;
const ADVANCE_MS = 1100;

/** The guide card shown on the diagram while a tutorial is being done. */
export function TutorialCoach({ info }: { info: DiagramInfo }) {
  const t = useT();
  useLang();
  const coach = useApp((s) => s.coach);
  const progress = useApp((s) => s.settings.tutorialProgress);
  const infoRef = useRef(info);
  infoRef.current = info;
  const start = useRef<Snapshot | null>(null);
  const [success, setSuccess] = useState(false);
  const tut = coach ? tutorialById(coach.id) : undefined;
  const step = tut && coach ? tut.steps[coach.step] : undefined;
  const finished = !!tut && !!coach && coach.step >= tut.steps.length;

  const go = (next: number) => {
    if (!coach) return;
    start.current = null;
    setSuccess(false);
    useApp.getState().setCoach({ ...coach, step: next });
  };

  // Watch the diagram: tick the step off when it has been done, then move on.
  useEffect(() => {
    if (!tut || !coach || !step?.done || success) return;
    start.current = snapshot(infoRef.current);
    const timer = setInterval(() => {
      const now = snapshot(infoRef.current);
      if (start.current && step.done!(now, start.current)) {
        clearInterval(timer);
        markStep(tut.id, coach.step);
        setSuccess(true);
        setTimeout(() => go(coach.step + 1), ADVANCE_MS);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tut?.id, coach?.step, success]);

  if (!tut || !coach) return null;
  const close = () => useApp.getState().setCoach(null);
  const toList = () => {
    close();
    useApp.getState().openTutorials(tut.id);
  };
  const doneCount = (progress[tut.id] ?? []).length;

  return (
    <div className="tut-coach" role="dialog" aria-label={tr(tut.title)}>
      <div className="tut-coach-head">
        <GraduationCap size={15} />
        <span className="tut-coach-name">{tr(tut.title)}</span>
        {!finished && <span className="tut-coach-count">{t("tutorial.stepOf", { n: coach.step + 1, total: tut.steps.length })}</span>}
        <button type="button" className="icon-btn" title={t("tutorial.list")} onClick={toList}>
          <List size={15} />
        </button>
        <button type="button" className="icon-btn" title={t("common.close")} onClick={close}>
          <X size={15} />
        </button>
      </div>
      <ProgressBar value={doneCount} total={tut.steps.length} />
      {finished ? (
        <div className="tut-coach-body">
          <div className="tut-coach-title">
            <CircleCheckBig size={16} /> {t("tutorial.finished", { title: tr(tut.title) })}
          </div>
          <div className="tut-coach-actions">
            <button type="button" className="btn" onClick={() => {
              close();
              useApp.getState().openTutorials(null);
            }}>
              {t("tutorial.others")}
            </button>
            <button type="button" className="btn primary" onClick={close}>
              {t("common.close")}
            </button>
          </div>
        </div>
      ) : (
        step && (
          <div className="tut-coach-body">
            <div className={`tut-coach-title ${success ? "ok" : ""}`}>
              {success && <Check size={16} strokeWidth={3} />}
              {success ? t("tutorial.great") : tr(step.title)}
            </div>
            {!success && <p>{tr(step.body)}</p>}
            {!success && step.keys && (
              <div className="tut-keys">
                {step.keys.map((k) => (
                  <kbd key={tr(k)} className="kbd">
                    {tr(k)}
                  </kbd>
                ))}
              </div>
            )}
            {!success && <div className="tut-coach-hint">{step.done ? t("tutorial.auto") : t("tutorial.manual")}</div>}
            {!success && (
              <div className="tut-coach-actions">
                <button type="button" className="btn ghost" disabled={coach.step === 0} onClick={() => go(coach.step - 1)}>
                  {t("tutorial.prev")}
                </button>
                <button
                  type="button"
                  className={`btn ${step.done ? "" : "primary"}`}
                  onClick={() => {
                    if (!step.done) markStep(tut.id, coach.step);
                    go(coach.step + 1);
                  }}
                >
                  {step.done ? t("tutorial.skip") : t("tutorial.next")}
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
