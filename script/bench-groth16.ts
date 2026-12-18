/**
 * Compile age_gte.circom + snarkjs groth16 prove/verify timings (same HW).
 * Requires baselines/bin/circom.exe (or circom on PATH) and snarkjs.
 */
import { performance } from "node:perf_hooks";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const snarkjs = require("snarkjs");

const root = path.resolve("baselines");
const build = path.join(root, "build");
mkdirSync(build, { recursive: true });

function circomBin() {
  const local = path.resolve("baselines/bin/circom.exe");
  if (existsSync(local)) return local;
  return "circom";
}

const N = Number(process.env.BENCH_N || 10);
const W = Number(process.env.BENCH_WARMUP || 2);

function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  return { mean: +mean.toFixed(2), p50: +p(0.5).toFixed(2), p95: +p(0.95).toFixed(2) };
}

async function main() {
  const circom = circomBin();
  console.log("Using", circom);
  execSync(
    `"${circom}" age_gte.circom --r1cs --wasm --sym -o build -l ../node_modules/circomlib/circuits`,
    { cwd: root, stdio: "inherit", shell: true },
  );

  const ptau = path.join(build, "pot12_final.ptau");
  if (!existsSync(ptau)) {
    console.log("Downloading powersOfTau pot12...");
    execSync(
      `npx snarkjs powersoftau new bn128 12 ${path.join(build, "pot12_0000.ptau")} -v`,
      { stdio: "inherit", shell: true },
    );
    execSync(
      `npx snarkjs powersoftau contribute ${path.join(build, "pot12_0000.ptau")} ${path.join(build, "pot12_0001.ptau")} --name="krydo" -v -e="krydo entropy"`,
      { stdio: "inherit", shell: true },
    );
    execSync(
      `npx snarkjs powersoftau prepare phase2 ${path.join(build, "pot12_0001.ptau")} ${ptau} -v`,
      { stdio: "inherit", shell: true },
    );
  }

  const r1cs = path.join(build, "age_gte.r1cs");
  const zkey0 = path.join(build, "age_0000.zkey");
  const zkey = path.join(build, "age_final.zkey");
  const vkeyPath = path.join(build, "verification_key.json");
  const wasm = path.join(build, "age_gte_js", "age_gte.wasm");

  if (!existsSync(zkey)) {
    execSync(`npx snarkjs groth16 setup ${r1cs} ${ptau} ${zkey0}`, { stdio: "inherit", shell: true });
    execSync(
      `npx snarkjs zkey contribute ${zkey0} ${zkey} --name="krydo" -e="krydo zkey"`,
      { stdio: "inherit", shell: true },
    );
    execSync(`npx snarkjs zkey export verificationkey ${zkey} ${vkeyPath}`, {
      stdio: "inherit",
      shell: true,
    });
  }

  const vkey = JSON.parse(readFileSync(vkeyPath, "utf8"));
  const input = { value: "720", threshold: "600" };

  async function once() {
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, wasm, zkey);
    const ok = await snarkjs.groth16.verify(vkey, publicSignals, proof);
    if (!ok) throw new Error("verify failed");
    return { proof, publicSignals };
  }

  for (let i = 0; i < W; i++) await once();

  const proveMs: number[] = [];
  const verifyMs: number[] = [];
  let bytes = 0;
  for (let i = 0; i < N; i++) {
    let t0 = performance.now();
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, wasm, zkey);
    proveMs.push(performance.now() - t0);
    bytes = Buffer.byteLength(JSON.stringify(proof), "utf8");
    t0 = performance.now();
    await snarkjs.groth16.verify(vkey, publicSignals, proof);
    verifyMs.push(performance.now() - t0);
  }

  const out = {
    n: N,
    warmup: W,
    circuit: "age_gte.circom",
    curve: "bn128",
    proveMs: stats(proveMs),
    verifyMs: stats(verifyMs),
    proofJsonBytes: bytes,
    note: "Trusted setup (powersOfTau 12 + zkey contribute) run locally for measurement only.",
  };
  writeFileSync("script/bench-groth16-results.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
