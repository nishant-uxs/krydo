/**
 * Automated multi-wallet end-to-end system test (NOT a usability study).
 *
 * N fresh holder wallets each run: SIWE sign+verify -> issuer-attested
 * commitment -> on-chain issueCredential -> range_above prove -> verify
 * (crypto + attestation + on-chain) -> cross-audience replay rejection.
 * One credential is revoked at the end to confirm on-chain revocation.
 *
 *   npx tsx script/bench-multiwallet-e2e.ts
 *   BENCH_WALLETS=20 BENCH_NETWORK=sepolia npx tsx script/bench-multiwallet-e2e.ts
 *
 * Holder private keys are never written to disk.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { ethers } from "ethers";
import { SiweMessage, generateNonce } from "siwe";
import authorityArt from "../contracts/artifacts/KrydoAuthority.json";
import credentialsArt from "../contracts/artifacts/KrydoCredentials.json";
import l2 from "../contracts/deployment-l2.json";
import { DEPLOYMENT } from "../shared/contracts.ts";
import { buildDidPkhVc, validateVcShape } from "../server/crypto/vc-shape.ts";
import {
  createAttestedCommitmentAsync,
  verifyAttestedCommitment,
} from "../server/crypto/commitment-attest.ts";
import { generateZkProof, verifyZkProof } from "../server/zk-engine.ts";

const NETWORKS = {
  "base-sepolia": { chainId: 84532, rpc: process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org" },
  "arb-sepolia": { chainId: 421614, rpc: process.env.ARB_SEPOLIA_RPC || "https://sepolia-rollup.arbitrum.io/rpc" },
  sepolia: { chainId: 11155111, rpc: process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com" },
} as const;

type NetName = keyof typeof NETWORKS;

const N = Number(process.env.BENCH_WALLETS || 15);
const NET = (process.env.BENCH_NETWORK || "base-sepolia") as NetName;
const THRESHOLD = 600;
const AUDIENCE = "https://verifier.krydo.example";

function addressesFor(net: NetName) {
  if (net === "sepolia") {
    return {
      authority: DEPLOYMENT.contracts.KrydoAuthority.address,
      credentials: DEPLOYMENT.contracts.KrydoCredentials.address,
    };
  }
  const row = (l2.results as any[]).find((r) => r.network === net && r.KrydoAuthority);
  if (!row) throw new Error(`No L2 deployment for ${net} in contracts/deployment-l2.json`);
  return { authority: row.KrydoAuthority as string, credentials: row.KrydoCredentials as string };
}

function pct(xs: number[], p: number) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

function stats(xs: number[]) {
  if (!xs.length) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { n: xs.length, mean: +mean.toFixed(1), p50: +pct(xs, 50).toFixed(1), p95: +pct(xs, 95).toFixed(1) };
}

async function timed<T>(fn: () => Promise<T> | T): Promise<[T, number]> {
  const t0 = performance.now();
  const v = await fn();
  return [v, performance.now() - t0];
}

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error("DEPLOYER_PRIVATE_KEY required");
  const net = NETWORKS[NET];
  if (!net) throw new Error(`Unknown BENCH_NETWORK ${NET}`);

  const provider = new ethers.JsonRpcProvider(net.rpc, net.chainId, { staticNetwork: true });
  const issuer = new ethers.Wallet(pk, provider);
  const addrs = addressesFor(NET);
  const authority = new ethers.Contract(addrs.authority, authorityArt.abi, issuer);
  const credentials = new ethers.Contract(addrs.credentials, credentialsArt.abi, issuer);

  console.log(`network=${NET} wallets=${N} issuer=${issuer.address}`);
  console.log("balance", ethers.formatEther(await provider.getBalance(issuer.address)));

  if (!(await authority.isIssuer(issuer.address))) {
    console.log("approving bench issuer on-chain...");
    const tx = await authority.addIssuer(issuer.address, "Krydo Bench Issuer");
    await tx.wait();
  }

  const rows: any[] = [];
  for (let i = 0; i < N; i++) {
    const holder = ethers.Wallet.createRandom();
    const row: any = { idx: i + 1, holder: holder.address, ok: false, stages: {} };
    try {
      // 1. SIWE login (holder signs, server-side verify)
      const [siweOk, siweMs] = await timed(async () => {
        const msg = new SiweMessage({
          domain: "krydo.example",
          address: holder.address,
          statement: "Sign in to Krydo",
          uri: "https://krydo.example",
          version: "1",
          chainId: net.chainId,
          nonce: generateNonce(),
          issuedAt: new Date().toISOString(),
        });
        const prepared = msg.prepareMessage();
        const signature = await holder.signMessage(prepared);
        const res = await new SiweMessage(prepared).verify({ signature });
        return res.success;
      });
      row.stages.siweMs = siweMs;
      if (!siweOk) throw new Error("SIWE verify failed");

      // 2. Build VC + attested commitment
      const score = String(THRESHOLD + 50 + Math.floor(Math.random() * 200));
      const vc = buildDidPkhVc({
        issuerAddress: issuer.address,
        holderAddress: holder.address,
        claimType: "CreditScoreCredential",
        claimData: { creditScoreBand: "attested" },
        chainId: net.chainId,
      });
      if (!validateVcShape(vc).ok) throw new Error("VC shape invalid");
      const credentialHash = "0x" + createHash("sha256").update(JSON.stringify(vc) + holder.address).digest("hex");
      const att = await createAttestedCommitmentAsync({
        claimValue: score,
        credentialHash,
        holderAddress: holder.address,
        claimType: "CreditScoreCredential",
        issuerAddress: issuer.address,
        signerPrivateKey: pk,
      });

      // 3. On-chain issuance
      const [rcpt, issueMs] = await timed(async () => {
        const tx = await credentials.issueCredential(
          credentialHash,
          holder.address,
          "CreditScoreCredential",
          `score>=${THRESHOLD} (attested)`,
        );
        return tx.wait();
      });
      row.stages.issueConfirmMs = issueMs;
      row.issueGas = Number(rcpt.gasUsed);
      row.issueTx = rcpt.hash;

      // 4. Prove (reuses issuer-attested blinding)
      const nonce = ethers.hexlify(ethers.randomBytes(16));
      const [out, proveMs] = await timed(() =>
        generateZkProof({
          credentialId: credentialHash,
          claimValue: score,
          proofType: "range_above",
          threshold: THRESHOLD,
          audience: AUDIENCE,
          verifierNonce: nonce,
          fixedBlindingHex: att.blinding,
          expectedCommitment: att.commitment,
        }),
      );
      row.stages.proveMs = proveMs;

      // 5. Verify: crypto + attestation + on-chain status
      const [verified, verifyMs] = await timed(async () => {
        const crypto = verifyZkProof(out.proofData, out.publicInputs).valid;
        const attOk = verifyAttestedCommitment(att, issuer.address);
        const onChain = await credentials.verifyCredential(credentialHash);
        const chainOk = onChain[0] === true && onChain[2].toLowerCase() === holder.address.toLowerCase();
        return { crypto, attOk, chainOk };
      });
      row.stages.verifyMs = verifyMs;
      row.verified = verified;

      // 6. Replay at another relying party must fail
      row.replayRejected = !verifyZkProof(out.proofData, {
        ...out.publicInputs,
        audience: "https://other-rp.example",
      }).valid;

      row.credentialHash = credentialHash;
      row.ok = verified.crypto && verified.attOk && verified.chainOk && row.replayRejected;
    } catch (e: any) {
      row.error = String(e?.shortMessage || e?.message || e);
    }
    rows.push(row);
    console.log(
      `#${row.idx} ${row.ok ? "OK " : "FAIL"} issue=${row.stages.issueConfirmMs?.toFixed(0)}ms prove=${row.stages.proveMs?.toFixed(0)}ms verify=${row.stages.verifyMs?.toFixed(0)}ms ${row.error ?? ""}`,
    );
  }

  // 7. Revocation check on the last successful credential
  let revocation: any = null;
  const last = [...rows].reverse().find((r) => r.ok);
  if (last) {
    const tx = await credentials.revokeCredential(last.credentialHash);
    const r = await tx.wait();
    const after = await credentials.verifyCredential(last.credentialHash);
    revocation = { idx: last.idx, revokeGas: Number(r.gasUsed), revokeTx: r.hash, validAfterRevoke: after[0] };
  }

  const okRows = rows.filter((r) => r.ok);
  const summary = {
    at: new Date().toISOString(),
    kind: "automated multi-wallet system test (not a usability/SUS study)",
    network: NET,
    chainId: net.chainId,
    contracts: addrs,
    wallets: N,
    successes: okRows.length,
    successRate: +(okRows.length / N).toFixed(3),
    replayRejectedAll: rows.every((r) => r.replayRejected !== false),
    stagesMs: {
      siwe: stats(okRows.map((r) => r.stages.siweMs)),
      issueConfirm: stats(okRows.map((r) => r.stages.issueConfirmMs)),
      prove: stats(okRows.map((r) => r.stages.proveMs)),
      verify: stats(okRows.map((r) => r.stages.verifyMs)),
    },
    issueGas: stats(okRows.map((r) => r.issueGas)),
    revocation,
    rows: rows.map(({ credentialHash, ...rest }) => rest),
  };
  const outPath = `script/bench-multiwallet-${NET}.json`;
  writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, rows: undefined }, null, 2));
  console.log("wrote", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
