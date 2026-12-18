/**
 * Unified proof microbenchmark for the paper.
 * Warmup then n runs; reports mean, sample SD, p50, p95, p99.
 * Does not touch chain / Firestore.
 *
 *   npx tsx script/bench-proof-dispersion.ts
 */
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { generateZkProof, verifyZkProof, type ZkProofRequest } from "../server/zk-engine.ts";

const N = Number(process.env.BENCH_N || 100);
const WARMUP = Number(process.env.BENCH_WARMUP || 5);
const SAVE_SAMPLES = process.env.SAVE_SAMPLES === "1";

function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const idx = Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)));
  return sorted[idx];
}

function stats(xs: number[]) {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1);
  const sd = Math.sqrt(variance);
  const sorted = [...xs].sort((a, b) => a - b);
  return {
    n,
    mean,
    sd,
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    samples: xs,
  };
}

function bench(fn: () => void) {
  for (let i = 0; i < WARMUP; i++) fn();
  const xs: number[] = [];
  for (let i = 0; i < N; i++) {
    const t0 = performance.now();
    fn();
    xs.push(performance.now() - t0);
  }
  return stats(xs);
}

const cases: { name: string; req: ZkProofRequest }[] = [
  { name: "range_above", req: { credentialId: "c1", claimValue: "720", proofType: "range_above", threshold: 600 } },
  { name: "range_below", req: { credentialId: "c1", claimValue: "720", proofType: "range_below", threshold: 800 } },
  { name: "equality", req: { credentialId: "c1", claimValue: "720", proofType: "equality", targetValue: "720" } },
  {
    name: "membership",
    req: {
      credentialId: "c1",
      claimValue: "720",
      proofType: "membership",
      memberSet: ["100", "720", "900", "50"],
    },
  },
  {
    name: "sel_disclosure_3of6",
    req: {
      credentialId: "c1",
      claimValue: "720",
      proofType: "selective_disclosure",
      selectedFields: ["a", "b", "c"],
      allFields: { a: "1", b: "2", c: "3", d: "4", e: "5", f: "6" },
    },
  },
];

const rows: Record<string, unknown>[] = [];
for (const c of cases) {
  const prove = bench(() => {
    generateZkProof(c.req);
  });
  const fixed = generateZkProof(c.req);
  const verify = bench(() => {
    verifyZkProof(fixed.proofData, fixed.publicInputs);
  });
  const bytes = Buffer.byteLength(JSON.stringify(fixed.proofData), "utf8");
  const row = {
    name: c.name,
    proveMean: +prove.mean.toFixed(2),
    proveSd: +prove.sd.toFixed(2),
    proveP50: +prove.p50.toFixed(2),
    proveP95: +prove.p95.toFixed(2),
    proveP99: +prove.p99.toFixed(2),
    verifyMean: +verify.mean.toFixed(2),
    verifySd: +verify.sd.toFixed(2),
    verifyP50: +verify.p50.toFixed(2),
    verifyP95: +verify.p95.toFixed(2),
    verifyP99: +verify.p99.toFixed(2),
    bytes,
  };
  rows.push(row);
  console.log(JSON.stringify(row));
  if (SAVE_SAMPLES) {
    writeFileSync(
      `script/bench-samples-${c.name}.json`,
      JSON.stringify({ name: c.name, proveMs: prove.samples, verifyMs: verify.samples }, null, 2),
    );
  }
}

const out = {
  n: N,
  warmup: WARMUP,
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  note: "Local cryptographic microbench only (no RPC/Firestore). After WARMUP discarded runs.",
  rawSamples: SAVE_SAMPLES ? "script/bench-samples-*.json" : "set SAVE_SAMPLES=1 to retain",
  rows,
};
writeFileSync("script/bench-proof-results.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify({ wrote: "script/bench-proof-results.json", n: N, warmup: WARMUP, rows }, null, 2));
