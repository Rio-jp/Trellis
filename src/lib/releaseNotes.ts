/**
 * Update notes in latest.json hold both languages (scripts/version.mjs `notes --format update`):
 * the Japanese notes, a line "### English", then the English notes. Notes without the marker
 * (older releases) are shown as they are.
 */
export const UPDATE_NOTES_MARKER = "### English";

export function pickReleaseNotes(body: string, lang: "ja" | "en"): string {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((l) => l.trim() === UPDATE_NOTES_MARKER);
  if (at < 0) return body.trim();
  const ja = lines.slice(0, at).join("\n").trim();
  const en = lines.slice(at + 1).join("\n").trim();
  return (lang === "ja" ? ja || en : en || ja).trim();
}
