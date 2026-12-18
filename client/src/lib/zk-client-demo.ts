/**
 * Browser-side prove demo.
 * Uses the isomorphic engine via Vite alias `@krydo/zk-client`.
 * Production flows still prefer server-assisted prove when values live in Firestore.
 */
import { generateZkProof, verifyZkProof } from "@krydo/zk-client";

export async function demoClientRangeProve(claimValue = "720", threshold = 600) {
  const out = generateZkProof({
    credentialId: "browser-demo",
    claimValue,
    proofType: "range_above",
    threshold,
    audience: typeof window !== "undefined" ? window.location.origin : "local",
    verifierNonce: crypto.randomUUID(),
  });
  const check = verifyZkProof(out.proofData, out.publicInputs);
  return { out, check };
}
