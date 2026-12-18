import { describe, it, expect } from "vitest";
import { buildDidPkhVc, validateVcShape } from "./vc-shape.ts";

describe("vc-shape", () => {
  it("builds a valid did:pkh VC envelope", () => {
    const vc = buildDidPkhVc({
      issuerAddress: "0x1111111111111111111111111111111111111111",
      holderAddress: "0x2222222222222222222222222222222222222222",
      claimType: "CreditScoreCredential",
      claimData: { score: 720 },
    });
    expect(validateVcShape(vc).ok).toBe(true);
    expect(vc.issuer).toContain("did:pkh:eip155:11155111:");
    expect((vc.credentialSubject as { id: string }).id).toContain("did:pkh:");
  });

  it("rejects empty objects", () => {
    expect(validateVcShape({}).ok).toBe(false);
  });
});
