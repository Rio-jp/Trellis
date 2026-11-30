import { afterEach, describe, expect, it } from "vitest";
import { en } from "../locales/en";
import { ja } from "../locales/ja";
import { getLang, localized, resolveLang, setLang, t, translate } from "./i18n";
import { findBlocks } from "./plantuml/blocks";
import { detectDiagramType } from "./plantuml/detect";
import { getTemplates } from "./plantuml/templates";

const forms = (m: string | { one: string; other: string }) => (typeof m === "string" ? [m] : [m.one, m.other]);
const placeholders = (s: string) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));

describe("messages", () => {
  afterEach(() => setLang("ja"));

  it("ja and en have the same, non-empty keys", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ja).sort());
    expect(Object.keys(ja).length).toBeGreaterThan(100);
    for (const [key, m] of Object.entries(ja)) for (const f of forms(m)) expect(f.trim(), `ja ${key}`).not.toBe("");
    for (const [key, m] of Object.entries(en)) for (const f of forms(m)) expect(f.trim(), `en ${key}`).not.toBe("");
  });

  it("English only uses placeholders that the Japanese message also has", () => {
    for (const key of Object.keys(ja) as Array<keyof typeof ja>) {
      const jaVars = new Set(forms(ja[key]).flatMap((f) => [...placeholders(f)]));
      for (const f of forms(en[key])) for (const v of placeholders(f)) expect(jaVars.has(v), `${key}: {${v}}`).toBe(true);
    }
  });

  it("English messages contain no Japanese text (except the bilingual language label)", () => {
    const jp = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
    for (const [key, m] of Object.entries(en)) {
      if (key === "settings.language") continue;
      for (const f of forms(m)) expect(jp.test(f), `en ${key}: ${f}`).toBe(false);
    }
  });

  it("interpolates and picks English plural forms", () => {
    expect(translate("en", "insp.statElements", { count: 1 })).toBe("1 element");
    expect(translate("en", "insp.statElements", { count: 5 })).toBe("5 elements");
    expect(translate("ja", "insp.statElements", { count: 5 })).toBe("5 要素");
    expect(translate("en", "file.saved", { name: "a.puml" })).toBe("Saved a.puml");
  });

  it("switches language at runtime, including lazily localized labels", () => {
    const labels = localized({ a: "diagram.class", b: "" });
    expect(labels.a).toBe("クラス図");
    setLang("en");
    expect(getLang()).toBe("en");
    expect(t("diagram.class")).toBe("Class diagram");
    expect(labels.a).toBe("Class diagram");
    expect(labels.b).toBe("");
  });

  it("resolves the language setting", () => {
    expect(resolveLang("ja")).toBe("ja");
    expect(resolveLang("en")).toBe("en");
    expect(["ja", "en"]).toContain(resolveLang("auto"));
  });
});

describe("templates", () => {
  const jaList = getTemplates("ja");
  const enList = getTemplates("en");

  it("every sample has an English version with the same id, type and order", () => {
    expect(enList.map((x) => [x.id, x.type])).toEqual(jaList.map((x) => [x.id, x.type]));
  });

  it("English samples are detected as the same diagram type as the Japanese ones", () => {
    for (const jaT of jaList) {
      const enT = enList.find((x) => x.id === jaT.id)!;
      const jaBlocks = findBlocks(jaT.source);
      const enBlocks = findBlocks(enT.source);
      expect(enBlocks.length, jaT.id).toBe(jaBlocks.length);
      expect(enBlocks.map((b) => b.kind), jaT.id).toEqual(jaBlocks.map((b) => b.kind));
      expect(detectDiagramType(enBlocks[0]), jaT.id).toBe(detectDiagramType(jaBlocks[0]));
      expect(enT.label.trim(), jaT.id).not.toBe("");
      expect(enT.description.trim(), jaT.id).not.toBe("");
    }
  });

  it("English samples contain no Japanese text", () => {
    const jp = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
    for (const x of enList) expect(jp.test(`${x.label} ${x.description} ${x.source}`), x.id).toBe(false);
  });
});
