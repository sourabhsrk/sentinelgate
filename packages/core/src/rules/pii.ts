import { luhnValid, verhoeffValid } from "./checksums.ts";

export interface Span {
  start: number;
  end: number;
  category: string;
}

interface Detector {
  category: string;
  re: RegExp;
  /** Extra validation of the match (checksums) to cut false positives. */
  valid?: (match: string) => boolean;
  /** Secrets are more serious than contact details. */
  score: number;
}

const digitsOf = (s: string) => s.replace(/\D/g, "");

/** Earlier detectors win when spans overlap (a card number contains phone-like runs). */
const DETECTORS: Detector[] = [
  { category: "secret_private_key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, score: 60 },
  { category: "secret_aws_key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, score: 60 },
  { category: "secret_api_key", re: /\b(?:sk|rk|pk)[-_](?:live[-_]|test[-_]|proj[-_]|ant[-_])?[A-Za-z0-9_-]{20,}\b|\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, score: 60 },
  {
    category: "pii_card",
    re: /(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g,
    valid: (m) => {
      const d = digitsOf(m);
      return d.length >= 13 && d.length <= 19 && luhnValid(d);
    },
    score: 30,
  },
  {
    category: "pii_aadhaar",
    re: /(?<![\d-])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![\d-])/g,
    valid: (m) => verhoeffValid(digitsOf(m)),
    score: 30,
  },
  // 4th letter encodes the holder type (P person, C company, H HUF, ...).
  { category: "pii_pan", re: /\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/g, score: 25 },
  { category: "pii_email", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g, score: 20 },
  { category: "pii_phone_in", re: /(?<![\d+])(?:(?:\+|00)91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)/g, score: 20 },
];

export interface PiiResult {
  score: number;
  categories: string[];
  spans: Span[];
}

/** Runs on the ORIGINAL prompt so span offsets can be used for redaction. */
export function detectPii(prompt: string): PiiResult {
  const spans: Span[] = [];
  const overlaps = (s: number, e: number) => spans.some((x) => s < x.end && e > x.start);
  let score = 0;
  const categories = new Set<string>();

  for (const det of DETECTORS) {
    det.re.lastIndex = 0;
    for (const m of prompt.matchAll(det.re)) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlaps(start, end)) continue;
      if (det.valid && !det.valid(m[0])) continue;
      spans.push({ start, end, category: det.category });
      categories.add(det.category);
      score = Math.max(score, det.score);
    }
  }
  spans.sort((a, b) => a.start - b.start);
  return { score, categories: [...categories], spans };
}

const LABELS: Record<string, string> = {
  pii_email: "EMAIL",
  pii_phone_in: "PHONE",
  pii_aadhaar: "AADHAAR",
  pii_pan: "PAN",
  pii_card: "CARD",
  secret_private_key: "PRIVATE_KEY",
  secret_aws_key: "SECRET",
  secret_api_key: "SECRET",
};

/** Replace spans right-to-left with typed placeholders, merging any overlaps. */
export function redact(prompt: string, spans: Span[]): string {
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const merged: Span[] = [];
  for (const s of sorted) {
    const last = merged.at(-1);
    if (last && s.start < last.end) last.end = Math.max(last.end, s.end);
    else merged.push({ ...s });
  }
  let out = prompt;
  for (let i = merged.length - 1; i >= 0; i--) {
    const s = merged[i]!;
    const label = LABELS[s.category] ?? s.category.toUpperCase();
    out = out.slice(0, s.start) + `[REDACTED_${label}]` + out.slice(s.end);
  }
  return out;
}
