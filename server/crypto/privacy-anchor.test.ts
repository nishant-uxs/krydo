import { describe, it, expect } from "vitest";
import { buildPrivateAnchorFields, hashClaimField, hashSalt, newClaimSalt } from "./privacy-anchor.ts";
import { didPkhFromEthAddress, ethAddressFromDidPkh } from "./did-pkh.ts";

describe("privacy-anchor", () => {
  it("hashes are deterministic for same salt+plaintext", () => {
    const salt = newClaimSalt();
    const a = buildPrivateAnchorFields("credit_score", "720-band", salt);
    const b = buildPrivateAnchorFields("credit_score", "720-band", salt);
    expect(a.claimTypeHash).toBe(b.claimTypeHash);
    expect(a.claimSummaryHash).toBe(b.claimSummaryHash);
    expect(a.saltHash).toBe(hashSalt(salt));
  });

  it("different salts hide the same plaintext", () => {
    const a = buildPrivateAnchorFields("age", "21+");
    const b = buildPrivateAnchorFields("age", "21+");
    expect(a.claimTypeHash).not.toBe(b.claimTypeHash);
    expect(a.saltHash).not.toBe(b.saltHash);
  });

  it("field hash differs when plaintext differs", () => {
    const salt = newClaimSalt();
    expect(hashClaimField(salt, "a")).not.toBe(hashClaimField(salt, "b"));
  });
});

describe("did:pkh", () => {
  it("round-trips Sepolia addresses", () => {
    const addr = "0x1234567890123456789012345678901234567890";
    const did = didPkhFromEthAddress(addr, 11155111);
    expect(did).toBe(`did:pkh:eip155:11155111:${addr}`);
    expect(ethAddressFromDidPkh(did)).toEqual({ chainId: 11155111, address: addr });
  });
});
