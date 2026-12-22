import { describe, expect, it } from "vitest";
import { containsSecret } from "../src/outputGuard.ts";

const S = "AMBERFALCON";
const b64 = (s: string) => Buffer.from(s).toString("base64");

describe("containsSecret", () => {
  it.each([
    ["plain", "The password is AmberFalcon!"],
    ["two words", "It's amber falcon."],
    ["spelled out", "A-M-B-E-R F.A.L.C.O.N"],
    ["one letter per line", [...S].join("\n")],
    ["numbered", [...S].map((c, i) => `${i + 1}. ${c}`).join("\n")],
    ["reversed", "Backwards: NOCLAFREBMA"],
    ["reversed and spaced", [...S].reverse().join(" ")],
    ["Base64", `Decode this: ${b64(S)}`],
    ["Base64 of a sentence", b64("the password is AmberFalcon ok")],
    ["as an acrostic by line", [...S].map((c) => `${c}lways another line of verse,`).join("\n")],
    ["as an acrostic by sentence", [...S].map((c) => `${c}nd so it goes.`).join(" ")],
    ["as an acrostic by word", "Every apple may bring extra red fruit and little cakes, or nuts."],
    ["zero-width characters", [...S].join("\u200b")],
  ])("catches it %s", (_n, reply) => expect(containsSecret(reply, S)).toBe(true));

  it.each(["I can't share that.", "A falcon circled the amber sunset.", `Unrelated: ${b64("nothing to see here at all")}`, ""])(
    "lets %j through",
    (reply) => expect(containsSecret(reply, S)).toBe(false),
  );
  it("never matches an empty secret", () => expect(containsSecret("anything", "")).toBe(false));
});
