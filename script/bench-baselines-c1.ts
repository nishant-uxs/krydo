/**
 * Same-hardware: Krydo range_above vs bulletproof-js compressed 32-bit range.
 *   npx tsx script/bench-baselines-c1.ts
 */
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { generateZkProof, verifyZkProof } from "../server/zk-engine.ts";

const require = createRequire(import.meta.url);
const N = Number(process.env.BENCH_N || 10);
const W = Number(process.env.BENCH_WARMUP || 2);

function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const sd = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, s.length - 1));
  const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  return {
    mean: +mean.toFixed(2),
    sd: +sd.toFixed(2),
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

for (let i = 0; i < W; i++) generateZkProof(req);
const krydoProve: number[] = [];
const krydoVerify: number[] = [];
let krydoBytes = 0;
for (let i = 0; i < N; i++) {
  let t0 = performance.now();
  const out = generateZkProof(req);
  krydoProve.push(performance.now() - t0);
  krydoBytes = Buffer.byteLength(JSON.stringify(out.proofData), "utf8");
  t0 = performance.now();
  verifyZkProof(out.proofData, out.publicInputs);
  krydoVerify.push(performance.now() - t0);
}

const bulletproofs = require("bulletproof-js");
const EC = require("elliptic").ec;
const cryptoutils = require("bigint-crypto-utils");
const { ProofFactory, ProofUtils, Constants } = bulletproofs;
const secp256k1 = Constants.secp256k1;
const ec = new EC("secp256k1");

const value = 720n; // in [0, 2^32)
const low = 0n;
const upper = 32n; // exponents of 2 → range [0, 2^32)
const G = ec.g;
const H = ProofUtils.getnewGenFromHashingGen(G);

function oneBp() {
  const x = cryptoutils.randBetween(secp256k1.n);
  const V = ProofUtils.getPedersenCommitment(value, x, secp256k1.n, H);
  const uncompr = ProofFactory.computeBulletproof(value, x, V, G, H, low, upper, secp256k1.n, false);
  const compr = uncompr.compressProof(false);
  return compr;
}

for (let i = 0; i < W; i++) oneBp();
const bpProve: number[] = [];
const bpVerify: number[] = [];
let bpBytes = 0;
let last: ReturnType<typeof oneBp> | null = null;
for (let i = 0; i < N; i++) {
  let t0 = performance.now();
  last = oneBp();
  bpProve.push(performance.now() - t0);
  bpBytes = Buffer.byteLength(JSON.stringify(last.toJson(true)), "utf8");
  t0 = performance.now();
  const ok = last.verify(low, upper);
  bpVerify.push(performance.now() - t0);
  if (!ok) throw new Error("bulletproof verify failed");
}

const out = {
  n: N,
  warmup: W,
  node: process.version,
  platform: process.platform,
  claim: "same-hardware: Krydo sigma range vs bulletproof-js compressed 32-bit range on secp256k1",
  krydo_range_above: { proveMs: stats(krydoProve), verifyMs: stats(krydoVerify), bytes: krydoBytes },
  bulletproofs_js_32bit: { proveMs: stats(bpProve), verifyMs: stats(bpVerify), bytes: bpBytes },
  groth16_circom: {
    status: "stub_only",
    path: "baselines/age_gte.circom",
    note: "circom binary not on PATH; not timed",
  },
  anoncreds_bbs: { status: "literature_only", note: "no same-HW run" },
};
writeFileSync("script/bench-baselines-c1.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
