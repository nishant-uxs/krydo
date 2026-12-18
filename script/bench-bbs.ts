/**
 * Same-hardware BBS+ selective disclosure microbench via @mattrglobal/bbs-signatures.
 */
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const N = Number(process.env.BENCH_N || 20);
const W = Number(process.env.BENCH_WARMUP || 3);

function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  return { mean: +mean.toFixed(2), p50: +p(0.5).toFixed(2), p95: +p(0.95).toFixed(2) };
}

async function main() {
  let bbs: any;
  try {
    bbs = require("@mattrglobal/bbs-signatures");
  } catch {
    const out = { status: "not_installed", install: "npm i -D @mattrglobal/bbs-signatures" };
    writeFileSync("script/bench-bbs-results.json", JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  const {
    generateBls12381G2KeyPair,
    blsSign,
    blsVerify,
    blsCreateProof,
    blsVerifyProof,
  } = bbs;

  const keyPair = await generateBls12381G2KeyPair();
  const messages = [
    Uint8Array.from(Buffer.from("university:Bennett")),
    Uint8Array.from(Buffer.from("degree:BTech")),
    Uint8Array.from(Buffer.from("gpa:8.5")),
    Uint8Array.from(Buffer.from("year:2026")),
  ];

  // warmup
  for (let i = 0; i < W; i++) {
    const sig = await blsSign({ keyPair, messages });
    await blsVerify({ publicKey: keyPair.publicKey, messages, signature: sig });
    const proof = await blsCreateProof({
      signature: sig,
      publicKey: keyPair.publicKey,
      messages,
      nonce: Uint8Array.from(Buffer.from("nonce")),
      revealed: [0, 1],
    });
    await blsVerifyProof({
      proof,
      publicKey: keyPair.publicKey,
      messages: messages.filter((_, i) => i === 0 || i === 1),
      nonce: Uint8Array.from(Buffer.from("nonce")),
    });
  }

  const signMs: number[] = [];
  const verifyMs: number[] = [];
  const proveMs: number[] = [];
  const proofVerifyMs: number[] = [];
  let proofBytes = 0;

  for (let i = 0; i < N; i++) {
    let t0 = performance.now();
    const sig = await blsSign({ keyPair, messages });
    signMs.push(performance.now() - t0);

    t0 = performance.now();
    await blsVerify({ publicKey: keyPair.publicKey, messages, signature: sig });
    verifyMs.push(performance.now() - t0);

    t0 = performance.now();
    const proof = await blsCreateProof({
      signature: sig,
      publicKey: keyPair.publicKey,
      messages,
      nonce: Uint8Array.from(Buffer.from("nonce")),
      revealed: [0, 1],
    });
    proveMs.push(performance.now() - t0);
    proofBytes = proof.length ?? Buffer.byteLength(JSON.stringify(proof));

    t0 = performance.now();
    await blsVerifyProof({
      proof,
      publicKey: keyPair.publicKey,
      messages: [messages[0], messages[1]],
      nonce: Uint8Array.from(Buffer.from("nonce")),
    });
    proofVerifyMs.push(performance.now() - t0);
  }

  const out = {
    n: N,
    warmup: W,
    node: process.version,
    library: "@mattrglobal/bbs-signatures",
    curve: "BLS12-381",
    messages: 4,
    revealed: 2,
    signMs: stats(signMs),
    verifyMs: stats(verifyMs),
    selectiveDiscloseProveMs: stats(proveMs),
    selectiveDiscloseVerifyMs: stats(proofVerifyMs),
    proofBytes,
  };
  writeFileSync("script/bench-bbs-results.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
