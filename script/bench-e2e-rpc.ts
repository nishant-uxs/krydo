/**
 * Split timing with live Sepolia eth_blockNumber / eth_gasPrice (RPC) + crypto + local DB mock.
 */
import "dotenv/config";
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { ethers } from "ethers";
import { generateZkProof, verifyZkProof } from "../server/zk-engine.ts";

const N = Number(process.env.BENCH_N || 50);
const W = Number(process.env.BENCH_WARMUP || 3);

function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  return { mean: +mean.toFixed(2), p50: +p(0.5).toFixed(2), p95: +p(0.95).toFixed(2), p99: +p(0.99).toFixed(2) };
}

const key = process.env.ALCHEMY_API_KEY!;
const rpc = key.startsWith("http") ? key : `https://eth-sepolia.g.alchemy.com/v2/${key}`;
const provider = new ethers.JsonRpcProvider(rpc);

const req = {
  credentialId: "c1",
  claimValue: "720",
  proofType: "equality" as const,
  targetValue: "720",
};
const fakeDb = new Map([["c1", { claimValue: "720" }]]);

for (let i = 0; i < W; i++) {
  generateZkProof(req);
  await provider.getBlockNumber();
}

const rpcMs: number[] = [];
const dbMs: number[] = [];
const proveMs: number[] = [];
const verifyMs: number[] = [];

for (let i = 0; i < N; i++) {
  let t0 = performance.now();
  await provider.getBlockNumber();
  rpcMs.push(performance.now() - t0);

  t0 = performance.now();
  fakeDb.get("c1");
  dbMs.push(performance.now() - t0);

  t0 = performance.now();
  const out = generateZkProof(req);
  proveMs.push(performance.now() - t0);

  t0 = performance.now();
  verifyZkProof(out.proofData, out.publicInputs);
  verifyMs.push(performance.now() - t0);
}

const summary = {
  n: N,
  node: process.version,
  rpc: "sepolia eth_blockNumber",
  sepoliaRpcMs: stats(rpcMs),
  mockDbMs: stats(dbMs),
  equalityProveMs: stats(proveMs),
  equalityVerifyMs: stats(verifyMs),
  note: "Equality used so RPC variance is visible; range would dominate prove (~0.78s).",
};
writeFileSync("script/bench-e2e-rpc-results.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
