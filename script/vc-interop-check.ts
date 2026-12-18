/**
 * Interoperability checks (not the full W3C suite runner):
 * - did:pkh round-trip
 * - VC 2.0 shape validate
 * - dual-verifier: two independent verifyZkProof calls on same proof
 * - optional: write a portable presentation JSON
 */
import { writeFileSync } from "node:fs";
import { buildDidPkhVc, validateVcShape } from "../server/crypto/vc-shape.ts";
import { didPkhFromEthAddress, ethAddressFromDidPkh } from "../server/crypto/did-pkh.ts";
import { generateZkProof, verifyZkProof } from "../server/zk-engine.ts";

const issuer = "0x1111111111111111111111111111111111111111";
const holder = "0x2222222222222222222222222222222222222222";

const checks: { name: string; ok: boolean; detail?: string }[] = [];

try {
  const did = didPkhFromEthAddress(issuer, 11155111);
  const back = ethAddressFromDidPkh(did);
  checks.push({
    name: "did:pkh round-trip",
    ok: back.address === issuer.toLowerCase() && back.chainId === 11155111,
  });
} catch (e: any) {
  checks.push({ name: "did:pkh round-trip", ok: false, detail: String(e.message || e) });
}

const vc = buildDidPkhVc({
  issuerAddress: issuer,
  holderAddress: holder,
  claimType: "DegreeCredential",
  claimData: { degree: "BTech", university: "Bennett" },
});
const shape = validateVcShape(vc);
checks.push({ name: "VC 2.0 shape", ok: shape.ok, detail: shape.errors.join(";") });

const out = generateZkProof({
  credentialId: "interop-1",
  claimValue: "720",
  proofType: "equality",
  targetValue: "720",
  audience: "https://verifier-a.example",
  verifierNonce: "nonce-a-1",
});
const v1 = verifyZkProof(out.proofData, out.publicInputs);
const v2 = verifyZkProof(out.proofData, {
  ...out.publicInputs,
  audience: "https://verifier-b.example",
});
checks.push({ name: "verifier-A accepts audience-bound proof", ok: v1.valid });
checks.push({
  name: "verifier-B rejects swapped audience",
  ok: !v2.valid,
  detail: v2.reason,
});

const v3 = verifyZkProof(out.proofData, {
  ...out.publicInputs,
  verifierNonce: "nonce-tampered",
});
checks.push({
  name: "verifier rejects swapped nonce",
  ok: !v3.valid,
  detail: v3.reason,
});

const range = generateZkProof({
  credentialId: "interop-range",
  claimValue: "720",
  proofType: "range_above",
  threshold: 600,
  audience: "https://verifier-a.example",
  verifierNonce: "nonce-range-1",
});
const rangeOk = verifyZkProof(range.proofData, range.publicInputs);
checks.push({ name: "range proof dual-verify", ok: rangeOk.valid });

const presentation = {
  "@context": ["https://www.w3.org/ns/credentials/v2"],
  type: ["VerifiablePresentation"],
  holder: didPkhFromEthAddress(holder),
  verifiableCredential: [vc],
  proof: {
    type: "KrydoSigmaPresentation2025",
    proofData: out.proofData,
    publicInputs: out.publicInputs,
  },
};
writeFileSync("script/vc-interop-presentation.json", JSON.stringify(presentation, null, 2));

const summary = {
  at: new Date().toISOString(),
  checks,
  allOk: checks.every((c) => c.ok),
  presentationPath: "script/vc-interop-presentation.json",
  note: "Not a substitute for the official W3C VC test suite CI; covers Krydo interop surface.",
};
writeFileSync("script/vc-interop-results.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
process.exit(summary.allOk ? 0 : 1);
