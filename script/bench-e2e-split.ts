/**
 * Split timings — crypto vs mocked Firestore vs optional RPC.
 *   npx tsx script/bench-e2e-split.ts
 */
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { generateZkProof, verifyZkProof } from "../server/zk-engine.ts";
import { encryptJson, pinLocal, fetchLocal, decryptJson } from "../server/storage/encrypted-blob.ts";

const N = Number(process.env.BENCH_N || 100);
const W = Number(process.env.BENCH_WARMUP || 5);

function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  return {
    mean: +mean.toFixed(2),
    p50: +p(0.5).toFixed(2),
    p95: +p(0.95).toFixed(2),
    p99: +p(0.99).toFixed(2),
  };
}

const req = {
  credentialId: "c1",
  claimValue: "720",
  proofType: "range_above" as const,
  threshold: 600,
};

// Mock "Firestore" read: in-memory map lookup
const fakeDb = new Map<string, { claimValue: string }>([["c1", { claimValue: "720" }]]);

for (let i = 0; i < W; i++) generateZkProof(req);

const cryptoProve: number[] = [];
const cryptoVerify: number[] = [];
const dbRead: number[] = [];
const encStore: number[] = [];

for (let i = 0; i < N; i++) {
  let t0 = performance.now();
  fakeDb.get("c1");
  dbRead.push(performance.now() - t0);

  t0 = performance.now();
  const out = generateZkProof(req);
  cryptoProve.push(performance.now() - t0);

  t0 = performance.now();
  verifyZkProof(out.proofData, out.publicInputs);
  cryptoVerify.push(performance.now() - t0);

  t0 = performance.now();
  const blob = encryptJson({ proof: out.proofData }, "bench-pass");
  const uri = pinLocal(blob);
  const got = fetchLocal(uri)!;
  decryptJson(got, "bench-pass");
  encStore.push(performance.now() - t0);
}

const summary = {
  n: N,
  warmup: W,
  node: process.version,
  cryptoProveMs: stats(cryptoProve),
  cryptoVerifyMs: stats(cryptoVerify),
  mockFirestoreReadMs: stats(dbRead),
  encryptedLocalIpfsRoundtripMs: stats(encStore),
  note: "RPC omitted unless RPC_URL wired; mock DB is in-process Map (lower bound).",
  samplesRetained: false,
};
writeFileSync("script/bench-e2e-split-results.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
