import { describe, expect, it } from "vitest";
import { detectPii, luhnValid, redact, verhoeffValid } from "../src/index.ts";

describe("checksums", () => {
  it("luhn", () => {
    expect(luhnValid("4111111111111111")).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
    expect(luhnValid("5500005555555559")).toBe(true);
  });
  it("verhoeff", () => {
    expect(verhoeffValid("2363")).toBe(true); // textbook example
    expect(verhoeffValid("2364")).toBe(false);
  });
});

describe("detectPii", () => {
  const cats = (s: string) => detectPii(s).categories.sort();

  it("emails", () => expect(cats("mail me at a.b+c@example.co.in pls")).toEqual(["pii_email"]));
  it("indian phones", () => {
    expect(cats("call 9876543210")).toEqual(["pii_phone_in"]);
    expect(cats("call +91 98765 43210")).toEqual(["pii_phone_in"]);
    expect(cats("call 1234567890")).toEqual([]);
  });
  it("cards need a valid Luhn", () => {
    expect(cats("card 4111 1111 1111 1111")).toEqual(["pii_card"]);
    expect(cats("card 4111 1111 1111 1112")).toEqual([]);
  });
  it("aadhaar needs a valid Verhoeff digit", () => {
    // 2345 6789 0124 is Verhoeff-valid
    expect(verhoeffValid("234567890124")).toBe(true);
    expect(cats("aadhaar 2345 6789 0124")).toEqual(["pii_aadhaar"]);
    expect(cats("order 2345 6789 0123")).toEqual([]);
  });
  it("PAN with a valid holder-type letter", () => {
    expect(cats("PAN ABCPE1234F")).toEqual(["pii_pan"]);
    expect(cats("code ABCDE1234F")).toEqual([]);
  });
  it("secrets", () => {
    expect(cats("key AKIAIOSFODNN7EXAMPLE")).toEqual(["secret_aws_key"]);
    expect(cats("use sk-proj-abcdefghijklmnopqrstuvwx")).toEqual(["secret_api_key"]);
  });
  it("does not double count a card as a phone", () => {
    expect(detectPii("4111 1111 1111 1111").spans).toHaveLength(1);
  });
});

describe("redact", () => {
  it("replaces spans with typed placeholders", () => {
    const p = "email a@b.com or call 9876543210";
    expect(redact(p, detectPii(p).spans)).toBe("email [REDACTED_EMAIL] or call [REDACTED_PHONE]");
  });
});
