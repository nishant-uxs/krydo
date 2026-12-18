/**
 * Estimate Krydo contract deploy + warm issue cost on L2 RPCs (Base / Arb Sepolia)
 * when ALCHEMY (or dedicated) keys exist. Always prints fee × known Sepolia gas.
 *
 *   npx tsx script/deploy-l2-estimate.ts
 */
import "dotenv/config";
import { ethers } from "ethers";
import { writeFileSync } from "fs";

const WARM_ISSUE_GAS = 252_953n;
const ETH_USD = Number(process.env.ETH_USD || 3000);

function usd(gas: bigint, gwei: number) {
  return Number(gas) * gwei * 1e-9 * ETH_USD;
}

const networks: { name: string; chainId: number; rpcEnv: string; fallbackGwei: number }[] = [
  { name: "ethereum-mainnet-fee-only", chainId: 1, rpcEnv: "MAINNET_RPC_URL", fallbackGwei: 0.29 },
  { name: "base-sepolia", chainId: 84532, rpcEnv: "BASE_SEPOLIA_RPC_URL", fallbackGwei: 0.006 },
  { name: "arbitrum-sepolia", chainId: 421614, rpcEnv: "ARB_SEPOLIA_RPC_URL", fallbackGwei: 0.02 },
];

const rows: Record<string, unknown>[] = [];

for (const n of networks) {
  const rpc = process.env[n.rpcEnv];
  let liveGwei: number | null = null;
  if (rpc) {
    try {
      const p = new ethers.JsonRpcProvider(rpc);
      const fee = await p.getFeeData();
      if (fee.gasPrice) liveGwei = Number(ethers.formatUnits(fee.gasPrice, "gwei"));
      else if (fee.maxFeePerGas) liveGwei = Number(ethers.formatUnits(fee.maxFeePerGas, "gwei"));
    } catch (e) {
      liveGwei = null;
    }
  }
  const gwei = liveGwei ?? n.fallbackGwei;
  rows.push({
    network: n.name,
    chainId: n.chainId,
    rpcConfigured: !!rpc,
    gweiUsed: gwei,
    gweiSource: liveGwei != null ? "live_rpc" : "published_fallback",
    warmIssueUsd: +usd(WARM_ISSUE_GAS, gwei).toFixed(6),
    note: "Execution gas only; L2 DA/blob fees omitted",
  });
}

const out = { ethUsd: ETH_USD, warmIssueGas: Number(WARM_ISSUE_GAS), rows, at: new Date().toISOString() };
writeFileSync("script/l2-fee-estimate.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
