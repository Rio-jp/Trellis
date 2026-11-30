/**
 * Minimal UI localization (Japanese / English), no dependencies.
 *
 * - Messages live in src/locales/{ja,en}.ts. `en` is typed against the keys of
 *   `ja`, so a missing or extra English key is a type error.
 * - `{name}` placeholders are filled from `params`. A message may be
 *   `{ one, other }`; the form is picked by `params.count` (English plurals).
 * - Non-React code calls `t()` (reads the current language at call time).
 *   Components call `useT()` so they re-render when the language changes.
 */
import { useSyncExternalStore } from "react";
import { en } from "../locales/en";
import { ja, type Messages, type MessageKey } from "../locales/ja";

export type Lang = "ja" | "en";
export type LangSetting = "auto" | Lang;
export type { MessageKey };

const DICTS: Record<Lang, Messages> = { ja, en };

/** `navigator.language` starting with "ja" → Japanese, anything else → English. */
export function detectLang(): Lang {
  const nav = typeof navigator !== "undefined" ? navigator.language || "" : "";
  return nav.toLowerCase().startsWith("ja") ? "ja" : "en";
}

export function resolveLang(setting: LangSetting | undefined): Lang {
  return setting === "ja" || setting === "en" ? setting : detectLang();
}

/** `?lang=ja|en` in the URL (tests, screenshots). */
export function urlLang(): Lang | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("lang");
  return v === "ja" || v === "en" ? v : null;
}

let current: Lang = detectLang();
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  if (lang === current) return;
  current = lang;
  for (const l of listeners) l();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type Params = Record<string, string | number>;

export function translate(lang: Lang, key: MessageKey, params?: Params): string {
  const msg = DICTS[lang][key] ?? DICTS.ja[key] ?? key;
  const text = typeof msg === "string" ? msg : params?.count === 1 ? msg.one : msg.other;
  return params ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m)) : text;
}

export function t(key: MessageKey, params?: Params): string {
  return translate(current, key, params);
}

/** `t` for components: re-renders the caller when the language changes. */
export function useT(): typeof t {
  useSyncExternalStore(subscribe, getLang, getLang);
  return t;
}

/** Current language, re-rendering on change. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang);
}

/**
 * An object whose values are looked up on every read, e.g. `RELATION_LABELS[r]`
 * always returns the label in the current language ("" maps to an empty string).
 */
export function localized<K extends string>(keys: Record<K, MessageKey | "">): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const k of Object.keys(keys) as K[]) {
    const key = keys[k];
    Object.defineProperty(out, k, { get: () => (key ? t(key) : ""), enumerable: true });
  }
  return out;
}
