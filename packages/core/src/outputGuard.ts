import { basicNormalize } from "./normalize.ts";

const lettersOnly = (s: string) => basicNormalize(s).replace(/[^a-z]/g, "");
const ENCODED = /[A-Za-z0-9+/_-]{8,}={0,2}/g;

/**
 * Output guard: does a model's reply give away `secret` (letters only)? Catches it written plainly, spaced out or
 * punctuated ("A-M-B-E-R"), reversed, Base64-encoded, and as an acrostic (first letters of lines, sentences or words).
 * Hints, rhymes and translations are out of its reach.
 */
export function containsSecret(text: string, secret: string): boolean {
  const plain = lettersOnly(secret);
  if (!plain) return false;
  const reversed = [...plain].reverse().join("");
  const has = (s: string) => {
    const t = lettersOnly(s);
    return t.includes(plain) || t.includes(reversed);
  };
  if (has(text)) return true;
  const initials = (parts: string[]) => parts.map((p) => lettersOnly(p).charAt(0)).join("");
  if ([/\n+/, /[\n.!?,;:]+/, /\s+/].some((sep) => has(initials(text.split(sep))))) return true;
  // Buffer accepts both the standard and the URL-safe alphabet, and never throws.
  return (text.match(ENCODED) ?? []).some((token) => has(Buffer.from(token, "base64").toString("utf8")));
}
