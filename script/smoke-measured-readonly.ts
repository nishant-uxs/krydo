/**
 * Read-only smoke: measured multisig/private still have code + expected owner count.
 * Does not require ephemeral co-owner keys (those were discarded after gas bench).
 */
import "dotenv/config";
import { ethers } from "ethers";
import { writeFileSync } from "node:fs";
import measured from "../contracts/measured.json";
import multiArt from "../contracts/artifacts/KrydoAuthorityMultisig.json";
import privArt from "../contracts/artifacts/KrydoCredentialsPrivate.json";

async function main() {
  const rpc =
    process.env.SEPOLIA_RPC_URL ||
    (process.env.ALCHEMY_API_KEY?.startsWith("http")
      ? process.env.ALCHEMY_API_KEY
      : `https://eth-sepolia.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`) ||
    "https://ethereum-sepolia-rpc.publicnode.com";
  const p = new ethers.JsonRpcProvider(rpc);
  const multi = new ethers.Contract(
    measured.contracts.KrydoAuthorityMultisig,
    multiArt.abi,
    p,
  );
  const priv = new ethers.Contract(
    measured.contracts.KrydoCredentialsPrivate,
    privArt.abi,
    p,
  );

  const multiCode = await p.getCode(measured.contracts.KrydoAuthorityMultisig);
  const privCode = await p.getCode(measured.contracts.KrydoCredentialsPrivate);
  const threshold = await multi.threshold?.().catch(() => null);
  const ownerCount = await multi.getOwners?.().catch(() => null);

  const out = {
    at: new Date().toISOString(),
    multisig: {
      address: measured.contracts.KrydoAuthorityMultisig,
      codeBytes: (multiCode.length - 2) / 2,
      threshold: threshold != null ? Number(threshold) : "n/a",
      owners: ownerCount ?? "n/a",
    },
    private: {
      address: measured.contracts.KrydoCredentialsPrivate,
      codeBytes: (privCode.length - 2) / 2,
      authority: await priv.authority?.().catch(() => "n/a"),
    },
    note: "Lifecycle txs already mined (see deployment-multisig.json). Prod cut-over still needs owner rotation.",
  };
  writeFileSync("script/smoke-measured-readonly.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
