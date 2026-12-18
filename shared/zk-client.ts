/**
 * Browser-safe re-export surface for client-side proving.
 * The zk-engine itself is isomorphic (noble curves only); routes still offer
 * server-assisted prove for Firestore-backed values. Callers that already hold
 * claim values locally can invoke generateZkProof here without the API.
 */
export {
  generateZkProof,
  verifyZkProof,
  type ZkProofRequest,
  type ZkProofOutput,
} from "../server/zk-engine.ts";
