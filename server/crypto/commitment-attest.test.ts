import { describe, it, expect } from "vitest";
import { Wallet } from "ethers";
import {
  createAttestedCommitmentAsync,
  verifyAttestedCommitment,
  attachAttestationToClaimData,
  readAttestedCommitment,
} from "./commitment-attest.js";
import { commit } from "./pedersen.js";
import { pointToHex, scalarFromHex } from "./ec.js";
import { generateZkProof, verifyZkProof } from "../zk-engine.js";

describe("issuer-attested commitments", () => {
  it("signs and verifies an attestation bound to issuer+hash", async () => {
    const issuer = Wallet.createRandom();
    const att = await createAttestedCommitmentAsync({
      claimValue: "720",
      credentialHash: "0x" + "ab".repeat(32),
      holderAddress: Wallet.createRandom().address,
      claimType: "credit_score",
      issuerAddress: issuer.address,
      signerPrivateKey: issuer.privateKey,
    });
    expect(verifyAttestedCommitment(att, issuer.address)).toBe(true);
    expect(verifyAttestedCommitment(att, Wallet.createRandom().address)).toBe(false);

    const r = scalarFromHex(att.blinding);
    const { point: C } = commit(720n, r);
    expect(pointToHex(C)).toBe(att.commitment);
  });

  it("range proof reuses issuance commitment when fixedBlinding is set", async () => {
    const issuer = Wallet.createRandom();
    const credId = "11111111-1111-1111-1111-111111111111";
    const att = await createAttestedCommitmentAsync({
      claimValue: "720",
      credentialHash: "0x" + "cd".repeat(32),
      holderAddress: Wallet.createRandom().address,
      claimType: "credit_score",
      issuerAddress: issuer.address,
      signerPrivateKey: issuer.privateKey,
    });

    const proof = generateZkProof({
      credentialId: credId,
      claimValue: "720",
      proofType: "range_above",
      threshold: 600,
      fixedBlindingHex: att.blinding,
      expectedCommitment: att.commitment,
      audience: "https://lender.example",
      verifierNonce: "nonce-abc-12345678",
    });
    expect(proof.commitment).toBe(att.commitment);
    expect(proof.publicInputs.audience).toBe("https://lender.example");
    const v = verifyZkProof(proof.proofData, proof.publicInputs);
    expect(v.valid).toBe(true);
  });

  it("rejects swapped claim values against expectedCommitment", async () => {
    const issuer = Wallet.createRandom();
    const att = await createAttestedCommitmentAsync({
      claimValue: "720",
      credentialHash: "0x" + "ef".repeat(32),
      holderAddress: Wallet.createRandom().address,
      claimType: "credit_score",
      issuerAddress: issuer.address,
      signerPrivateKey: issuer.privateKey,
    });
    expect(() =>
      generateZkProof({
        credentialId: "11111111-1111-1111-1111-111111111111",
        claimValue: "850",
        proofType: "equality",
        targetValue: "850",
        fixedBlindingHex: att.blinding,
        expectedCommitment: att.commitment,
      }),
    ).toThrow(/Issuance commitment mismatch/);
  });

  it("round-trips through claimData attach/read", async () => {
    const issuer = Wallet.createRandom();
    const att = await createAttestedCommitmentAsync({
      claimValue: "42",
      credentialHash: "0x" + "11".repeat(32),
      holderAddress: Wallet.createRandom().address,
      claimType: "age",
      issuerAddress: issuer.address,
      signerPrivateKey: issuer.privateKey,
    });
    const cd = attachAttestationToClaimData({ value: "42" }, att);
    const back = readAttestedCommitment(cd);
    expect(back?.commitment).toBe(att.commitment);
  });
});

describe("audience binding", () => {
  it("fails verification when public audience is altered", () => {
    const proof = generateZkProof({
      credentialId: "11111111-1111-1111-1111-111111111111",
      claimValue: "720",
      proofType: "range_above",
      threshold: 600,
      audience: "https://bank.example",
      verifierNonce: "unique-nonce-001",
    });
    const tampered = {
      ...proof.publicInputs,
      audience: "https://evil.example",
    };
    const v = verifyZkProof(proof.proofData, tampered);
    expect(v.valid).toBe(false);
  });
});
