/**
 * Concurrent prove/verify load (local crypto only).
 *   npx tsx script/bench-load-concurrent.ts
 */
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { generateZkProof, verifyZkProof, type ZkProofRequest } from "../server/zk-engine.ts";

const CONCURRENCY = Number(process.env.BENCH_CONC || 8);
const PER_WORKER = Number(process.env.BENCH_PER || 10);

const req: ZkProofRequest = {
  credentialId: "c1",
  claimValue: "720",
  proofType: "equality",
  targetValue: "720",
};

async function worker(id: number) {
  const latencies: number[] = [];
  for (let i = 0; i < PER_WORKER; i++) {
    const t0 = performance.now();
    const out = generateZkProof(req);
    verifyZkProof(out.proofData, out.publicInputs);
    latencies.push(performance.now() - t0);
  }
  return { id, latencies };
}

function pct(sorted: number[], q: number) {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];
}

const tAll = performance.now();
const results = await Promise.all(
  Array.from({ length: CONCURRENCY }, (_, i) => worker(i)),
);
const wallMs = performance.now() - tAll;
const all = results.flatMap((r) => r.latencies).sort((a, b) => a - b);
const mean = all.reduce((a, b) => a + b, 0) / all.length;
const summary = {
  concurrency: CONCURRENCY,
  perWorker: PER_WORKER,
  totalOps: all.length,
  wallMs: +wallMs.toFixed(2),
  throughputOpsPerSec: +(all.length / (wallMs / 1000)).toFixed(2),
  meanMs: +mean.toFixed(2),
  p50: +pct(all, 0.5).toFixed(2),
  p95: +pct(all, 0.95).toFixed(2),
  p99: +pct(all, 0.99).toFixed(2),
  note: "Local equality prove+verify only (no RPC/Firestore). Range would dominate under load.",
};
writeFileSync("script/bench-load-results.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
