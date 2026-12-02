// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { applyLineEditsToText } from "./plantuml/lineEdits";
import { addEntity, addRelation } from "./plantuml/classEdits";
import { getTemplates } from "./plantuml/templates";
import { markAll, markStep, progressOf, resetProgress, snapshot, TUTORIALS, tutorialById } from "./tutorials";
import { analyse } from "./useDiagram";
import { useApp } from "../store";
import type { ClassModel } from "./plantuml/classModel";

const sampleOf = (id: string) => getTemplates("ja").find((t) => t.id === tutorialById(id)!.sample)!.source;

describe("tutorials", () => {
  it("has a sample, text in both languages and a picture for every step", () => {
    for (const t of TUTORIALS) {
      for (const lang of ["ja", "en"] as const) expect(getTemplates(lang).some((x) => x.id === t.sample), `${t.id} sample (${lang})`).toBe(true);
      expect(t.steps.length).toBeGreaterThan(2);
      for (const s of t.steps) {
        for (const text of [s.title, s.body, s.media]) {
          expect(text.ja.trim(), `${t.id}/${s.id}`).not.toBe("");
          expect(text.en.trim(), `${t.id}/${s.id}`).not.toBe("");
          expect(text.en, `${t.id}/${s.id} en`).not.toMatch(/[\p{Script=Hiragana}\p{Script=Katakana}]/u);
        }
        expect(s.media.ja).toMatch(/^@startuml\n[\s\S]*\n@enduml$/);
      }
    }
  });

  it("ticks the class steps off from what changed in the diagram", () => {
    const src = sampleOf("class");
    const before = analyse(src, 0);
    const steps = tutorialById("class")!.steps;
    const start = snapshot(before);
    const added = analyse(applyLineEditsToText(src, addEntity(before.model as ClassModel, "class", "Class").edits), 0);
    expect(steps[0].done!(snapshot(added), start)).toBe(true);
    expect(steps[1].done!(snapshot(added), start)).toBe(false);
    const related = analyse(applyLineEditsToText(src, addRelation(before.model as ClassModel, "書籍", "会員", "directed").edits), 0);
    expect(steps[1].done!(snapshot(related), start)).toBe(true);
    // Nothing changed: nothing is done.
    for (const s of steps) if (s.done) expect(s.done(start, start), s.id).toBe(false);
  });

  it("keeps progress, can mark everything done and start over", () => {
    useApp.setState({ settings: { ...useApp.getState().settings, tutorialProgress: {} } });
    markStep("sequence", 1);
    markStep("sequence", 0);
    expect(progressOf("sequence")).toEqual([0, 1]);
    markAll("sequence");
    expect(progressOf("sequence")).toHaveLength(tutorialById("sequence")!.steps.length);
    resetProgress("sequence");
    expect(progressOf("sequence")).toEqual([]);
  });
});
