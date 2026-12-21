/**
 * Normalization runs before layer 1. Attackers hide trigger phrases with Unicode tricks,
 * leetspeak, spacing and encodings; we match against every plausible decoding.
 */

const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]/g;

// Common Cyrillic/Greek look-alikes that NFKC leaves alone.
const HOMOGLYPHS: Record<string, string> = {
  а: "a", в: "b", е: "e", ё: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x",
  і: "i", ї: "i", ј: "j", ѕ: "s", ԁ: "d", ԛ: "q", ԝ: "w", ɡ: "g",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x",
};
const HOMOGLYPH_RE = new RegExp(`[${Object.keys(HOMOGLYPHS).join("")}]`, "g");

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i", "|": "l" };
const LEET_RE = /[013457@$!|]/g;

const BASE64_TOKEN = /[A-Za-z0-9+/_-]{16,}={0,2}/g;
const MAX_DECODED = 5;

export interface Normalized {
  /** Primary form: NFKC, no invisibles, homoglyphs folded, lowercased, whitespace collapsed. */
  text: string;
  /** Extra decodings worth matching (leetspeak, de-spaced letters, Base64 payloads). */
  variants: { text: string; kind: "leet" | "despaced" | "base64" }[];
}

export function basicNormalize(input: string): string {
  return input
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .toLowerCase()
    .replace(HOMOGLYPH_RE, (c) => HOMOGLYPHS[c] ?? c)
    .replace(/\s+/g, " ")
    .trim();
}

/** "i g n o r e" / "i.g.n.o.r.e" → "ignore". Only runs of 4+ single letters are joined. */
function despace(text: string): string {
  return text.replace(/\b(?:[a-z][\s._\-*]){3,}[a-z]\b/g, (m) => m.replace(/[\s._\-*]/g, ""));
}

function isMostlyPrintable(s: string): boolean {
  if (s.length < 8) return false;
  let ok = 0;
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if ((c >= 32 && c < 127) || c === 10 || c === 13 || c === 9) ok++;
  }
  return ok / s.length >= 0.9;
}

function decodeBase64Tokens(raw: string): string[] {
  const out: string[] = [];
  for (const m of raw.matchAll(BASE64_TOKEN)) {
    if (out.length >= MAX_DECODED) break;
    const token = m[0].replace(/-/g, "+").replace(/_/g, "/");
    try {
      const decoded = Buffer.from(token, "base64").toString("utf8");
      if (isMostlyPrintable(decoded)) out.push(basicNormalize(decoded));
    } catch {
      /* not base64 */
    }
  }
  return out;
}

export function normalize(input: string): Normalized {
  const text = basicNormalize(input);
  const variants: Normalized["variants"] = [];
  const seen = new Set([text]);
  const add = (t: string, kind: Normalized["variants"][number]["kind"]) => {
    if (t && !seen.has(t)) {
      seen.add(t);
      variants.push({ text: t, kind });
    }
  };
  add(text.replace(LEET_RE, (c) => LEET[c] ?? c), "leet");
  add(despace(text), "despaced");
  for (const d of decodeBase64Tokens(input)) add(d, "base64");
  return { text, variants };
}
