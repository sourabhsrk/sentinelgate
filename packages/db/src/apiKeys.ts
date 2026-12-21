import { createHash, randomBytes } from "node:crypto";

export const API_KEY_PREFIX = "sg_live_";
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** Characters stored and shown in the UI: "sg_live_" + 4 of the secret. */
export const DISPLAY_PREFIX_LENGTH = API_KEY_PREFIX.length + 4;

function toBase62(bytes: Buffer): string {
  let n = BigInt("0x" + bytes.toString("hex"));
  let out = "";
  while (n > 0n) {
    out = BASE62[Number(n % 62n)] + out;
    n /= 62n;
  }
  // 32 bytes → up to 43 base62 chars; pad so every key has the same length.
  return out.padStart(43, "0");
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** A new key. Show `key` to the user once; persist only `hashedKey` and `prefix`. */
export function generateApiKey(): { key: string; hashedKey: string; prefix: string } {
  const key = API_KEY_PREFIX + toBase62(randomBytes(32));
  return { key, hashedKey: hashApiKey(key), prefix: key.slice(0, DISPLAY_PREFIX_LENGTH) };
}

/** Cheap shape check before touching the database. */
export function looksLikeApiKey(value: string): boolean {
  return value.length === API_KEY_PREFIX.length + 43 && value.startsWith(API_KEY_PREFIX) && /^[0-9A-Za-z]+$/.test(value.slice(API_KEY_PREFIX.length));
}
