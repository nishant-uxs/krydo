/**
 * Bridge a small amount of Sepolia ETH → Base Sepolia via OP Stack L1StandardBridge.
 * Arrival typically ~10–20 minutes. Does not print private keys.
 */
import "dotenv/config";
import { ethers } from "ethers";

const L1_BRIDGE = "0xfd0Bf71F60660E2f608ed56e1659C450eB113120";
const ABI = [
  "function bridgeETHTo(address _to,uint32 _minGasLimit,bytes _extraData) external payable",
];

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error("DEPLOYER_PRIVATE_KEY missing");

  const amountEth = process.env.BRIDGE_AMOUNT_ETH ?? "0.008";
  const l1 = new ethers.JsonRpcProvider(
    process.env.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com",
  );
  const l2 = new ethers.JsonRpcProvider("https://sepolia.base.org", 84532);
  const wallet = new ethers.Wallet(pk, l1);
  const to = wallet.address;
  const amount = ethers.parseEther(amountEth);

  const bal = await l1.getBalance(to);
  console.log("from", to);
  console.log("sepolia_balance", ethers.formatEther(bal));
  console.log("bridge_amount", amountEth);
  if (bal < amount + ethers.parseEther("0.002")) {
    throw new Error("Insufficient Sepolia ETH (need amount + gas headroom)");
  }

  const before = await l2.getBalance(to);
  console.log("base_before", ethers.formatEther(before));

  const bridge = new ethers.Contract(L1_BRIDGE, ABI, wallet);
  const tx = await bridge.bridgeETHTo(to, 200_000, "0x", { value: amount });
  console.log("l1_tx", tx.hash);
  const receipt = await tx.wait();
  console.log("l1_block", receipt?.blockNumber);
  console.log("explorer", `https://sepolia.etherscan.io/tx/${tx.hash}`);
  console.log("waiting for L2 credit (poll every 30s, up to ~25 min)...");

  const target = before + amount;
  for (let i = 1; i <= 50; i++) {
    await new Promise((r) => setTimeout(r, 30_000));
    const now = await l2.getBalance(to);
    console.log(`poll_${i}`, ethers.formatEther(now));
    if (now >= target) {
      console.log("base_funded", ethers.formatEther(now));
      return;
    }
  }
  throw new Error("L2 credit not observed within timeout; check explorer later");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
