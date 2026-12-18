/**
 * Deploy KrydoAuthority + KrydoCredentials to Base Sepolia and/or Arbitrum Sepolia
 * using Alchemy multi-network URLs derived from ALCHEMY_API_KEY.
 *
 *   npx tsx script/deploy-l2.ts
 */
import "dotenv/config";
import { ethers } from "ethers";
import fs from "fs";
import path from "path";

const networks = [
  {
    name: "base-sepolia",
    chainId: 84532,
    // Prefer public RPC; Alchemy key often 403s on free tier for L2.
    url: (_k: string) =>
      process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org",
  },
  {
    name: "arb-sepolia",
    chainId: 421614,
    url: (_k: string) =>
      process.env.ARB_SEPOLIA_RPC || "https://sepolia-rollup.arbitrum.io/rpc",
  },
];

async function deployPair(wallet: ethers.Wallet, label: string) {
  const artifactsDir = path.resolve("contracts/artifacts");
  const authorityArtifact = JSON.parse(
    fs.readFileSync(path.join(artifactsDir, "KrydoAuthority.json"), "utf8"),
  );
  const credentialsArtifact = JSON.parse(
    fs.readFileSync(path.join(artifactsDir, "KrydoCredentials.json"), "utf8"),
  );

  const AuthorityFactory = new ethers.ContractFactory(
    authorityArtifact.abi,
    authorityArtifact.bytecode,
    wallet,
  );
  console.log(`[${label}] Deploying KrydoAuthority...`);
  const authority = await AuthorityFactory.deploy();
  const aRcpt = await authority.deploymentTransaction()?.wait();
  const authorityAddress = await authority.getAddress();
  console.log(`[${label}] Authority`, authorityAddress, "gas", aRcpt?.gasUsed?.toString());

  const CredentialsFactory = new ethers.ContractFactory(
    credentialsArtifact.abi,
    credentialsArtifact.bytecode,
    wallet,
  );
  console.log(`[${label}] Deploying KrydoCredentials...`);
  const credentials = await CredentialsFactory.deploy(authorityAddress);
  const cRcpt = await credentials.deploymentTransaction()?.wait();
  const credentialsAddress = await credentials.getAddress();
  console.log(`[${label}] Credentials`, credentialsAddress, "gas", cRcpt?.gasUsed?.toString());

  return {
    KrydoAuthority: authorityAddress,
    KrydoCredentials: credentialsAddress,
    gas: {
      authorityDeploy: aRcpt?.gasUsed?.toString() ?? null,
      credentialsDeploy: cRcpt?.gasUsed?.toString() ?? null,
    },
    tx: {
      authority: aRcpt?.hash ?? null,
      credentials: cRcpt?.hash ?? null,
    },
  };
}

async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, rej) => {
        t = setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (t) clearTimeout(t);
  }
}

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error("DEPLOYER_PRIVATE_KEY required");
  const only = process.env.L2_ONLY; // e.g. base-sepolia

  const results: Record<string, unknown>[] = [];
  for (const n of networks) {
    if (only && n.name !== only) continue;
    const rpc = n.url(process.env.ALCHEMY_API_KEY || "");
    try {
      const provider = new ethers.JsonRpcProvider(rpc, n.chainId, {
        staticNetwork: ethers.Network.from(n.chainId),
      });
      const wallet = new ethers.Wallet(pk, provider);
      const bal = await withTimeout(provider.getBalance(wallet.address), 20_000, `${n.name} balance`);
      console.log(`\n=== ${n.name} ===`, wallet.address, ethers.formatEther(bal), "ETH");
      if (bal === 0n) {
        results.push({ network: n.name, error: "zero balance — fund faucet or bridge" });
        continue;
      }
      const net = await provider.getNetwork();
      const deployed = await withTimeout(deployPair(wallet, n.name), 180_000, `${n.name} deploy`);
      const fee = await provider.getFeeData();
      results.push({
        network: n.name,
        chainId: Number(net.chainId),
        deployer: wallet.address,
        rpc,
        ...deployed,
        maxFeePerGas: fee.maxFeePerGas?.toString() ?? null,
        at: new Date().toISOString(),
      });
    } catch (e: any) {
      results.push({ network: n.name, error: String(e?.shortMessage || e?.message || e) });
    }
  }

  const outPath = path.resolve("contracts/deployment-l2.json");
  // Merge with prior successful results when re-running a single network.
  let prior: { results?: Record<string, unknown>[] } = {};
  if (fs.existsSync(outPath)) {
    try {
      prior = JSON.parse(fs.readFileSync(outPath, "utf8"));
    } catch {
      /* ignore */
    }
  }
  const byNet = new Map<string, Record<string, unknown>>();
  for (const r of prior.results || []) {
    if (r && typeof r.network === "string") byNet.set(r.network, r);
  }
  for (const r of results) {
    if (r && typeof r.network === "string") byNet.set(r.network, r);
  }
  const merged = { results: [...byNet.values()] };
  fs.writeFileSync(outPath, JSON.stringify(merged, null, 2));
  console.log("\nWrote", outPath);
  console.log(JSON.stringify(merged, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
