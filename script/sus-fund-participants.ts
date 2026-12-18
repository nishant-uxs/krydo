/**
 * Send a small amount of Sepolia test ETH to SUS participants.
 *
 *   SUS_ADDRESSES="0xabc...,0xdef..." npx tsx script/sus-fund-participants.ts
 *   SUS_AMOUNT_ETH=0.002 (default 0.001)
 */
import "dotenv/config";
import { ethers } from "ethers";

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error("DEPLOYER_PRIVATE_KEY required");
  const list = (process.env.SUS_ADDRESSES || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!list.length) throw new Error("Set SUS_ADDRESSES to a comma-separated address list");
  for (const a of list) if (!ethers.isAddress(a)) throw new Error(`Invalid address: ${a}`);

  const amount = ethers.parseEther(process.env.SUS_AMOUNT_ETH || "0.001");
  const provider = new ethers.JsonRpcProvider(
    process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
  );
  const wallet = new ethers.Wallet(pk, provider);
  const bal = await provider.getBalance(wallet.address);
  const need = amount * BigInt(list.length);
  console.log("funder", wallet.address, "balance", ethers.formatEther(bal), "need", ethers.formatEther(need));
  if (bal < need + ethers.parseEther("0.001")) throw new Error("Insufficient Sepolia ETH");

  for (const to of list) {
    const tx = await wallet.sendTransaction({ to, value: amount });
    await tx.wait();
    console.log("sent", ethers.formatEther(amount), "->", to, tx.hash);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
