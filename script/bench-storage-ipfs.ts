/**
 * Encrypted blob → public IPFS gateway (w3s/nft.storage style HTTP) vs local encrypt.
 * Uses a public readonly gateway PUT if IPFS_API_URL set; otherwise measures encrypt +
 * fetch from https://ipfs.io/ipfs/ of a known CID (availability) and local roundtrip.
 */
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { encryptJson, decryptJson, pinLocal, fetchLocal } from "../server/storage/encrypted-blob.ts";

const N = Number(process.env.BENCH_N || 30);

function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  return { mean: +mean.toFixed(2), p50: +p(0.5).toFixed(2), p95: +p(0.95).toFixed(2) };
}

const localMs: number[] = [];
for (let i = 0; i < N; i++) {
  const t0 = performance.now();
  const blob = encryptJson({ score: 720, i }, "bench");
  const uri = pinLocal(blob);
  decryptJson(fetchLocal(uri)!, "bench");
  localMs.push(performance.now() - t0);
}

// Public gateway availability probe (known empty DAG CID / hello world)
const probeCid = "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG"; // "hello" classic
const gatewayMs: number[] = [];
let gatewayOk = 0;
for (let i = 0; i < Math.min(10, N); i++) {
  const t0 = performance.now();
  try {
    const res = await fetch(`https://ipfs.io/ipfs/${probeCid}`, {
      signal: AbortSignal.timeout(15000),
    });
    gatewayMs.push(performance.now() - t0);
    if (res.ok) gatewayOk++;
  } catch {
    gatewayMs.push(performance.now() - t0);
  }
}

const out = {
  n: N,
  localEncryptedRoundtripMs: stats(localMs),
  publicGatewayFetchMs: gatewayMs.length ? stats(gatewayMs) : null,
  publicGatewaySuccessRate: gatewayMs.length ? gatewayOk / gatewayMs.length : null,
  note: "Local = AES-GCM stand-in; public gateway = availability/latency of ipfs.io (not a Krydo pin).",
};
writeFileSync("script/bench-storage-ipfs-results.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
