import { describe, it, expect } from "vitest";
import { decryptJson, encryptJson, fetchLocal, pinLocal } from "./encrypted-blob.ts";

describe("encrypted-blob", () => {
  it("round-trips JSON and local pin", () => {
    const blob = encryptJson({ score: 720, issuer: "bank" }, "secret");
    const uri = pinLocal(blob);
    const got = fetchLocal(uri)!;
    expect(decryptJson<{ score: number }>(got, "secret").score).toBe(720);
  });

  it("rejects wrong passphrase", () => {
    const blob = encryptJson({ x: 1 }, "a");
    expect(() => decryptJson(blob, "b")).toThrow();
  });
});
