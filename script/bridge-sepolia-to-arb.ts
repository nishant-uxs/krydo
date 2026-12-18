/**
 * Bridge Sepolia ETH → Arbitrum Sepolia via Delayed Inbox.depositEth().
 * Arrival is usually a few minutes (faster than OP Stack Base).
 */
import "dotenv/config";
import { ethers } from "ethers";

const INBOX = "0xaAe29B0366299461418F5324a79Afc425BE5ae21";
const ABI = ["function depositEth() external payable returns (uint256)"];

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error("DEPLOYER_PRIVATE_KEY missing");
  const amountEth = process.env.BRIDGE_AMOUNT_ETH ?? "0.008";

  const l1 = new ethers.JsonRpcProvider(
    process.env.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com",
  );
  const l2 = new ethers.JsonRpcProvider(
    process.env.ARB_SEPOLIA_RPC ?? "https://sepolia-rollup.arbitrum.io/rpc",
    421614,
  );
  const wallet = new ethers.Wallet(pk, l1);
  const to = wallet.address;
  const amount = ethers.parseEther(amountEth);

  const bal = await l1.getBalance(to);
  console.log("from", to);
  console.log("sepolia_balance", ethers.formatEther(bal));
  if (bal < amount + ethers.parseEther("0.002")) {
    throw new Error("Insufficient Sepolia ETH");
  }

  const before = await l2.getBalance(to);
  console.log("arb_before", ethers.formatEther(before));

  const inbox = new ethers.Contract(INBOX, ABI, wallet);
  const tx = await inbox.depositEth({ value: amount });
  console.log("l1_tx", tx.hash);
  const receipt = await tx.wait();
  console.log("l1_block", receipt?.blockNumber);

  const target = before + amount;
  for (let i = 1; i <= 40; i++) {
    await new Promise((r) => setTimeout(r, 15_000));
    const now = await l2.getBalance(to);
    console.log(`poll_${i}`, ethers.formatEther(now));
    if (now >= target) {
      console.log("arb_funded", ethers.formatEther(now));
      return;
    }
  }
  throw new Error("Arb credit not observed within timeout");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
