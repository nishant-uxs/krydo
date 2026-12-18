/**
 * Deploy KrydoAuthorityMultisig + KrydoCredentialsPrivate to Sepolia.
 * Measures deploy + 2-of-3 addIssuer gas. Writes contracts/deployment-multisig.json
 * (addresses + gas only — no private keys).
 *
 *   npx tsx script/deploy-multisig-private.ts
 */
import "dotenv/config";
import { ethers } from "ethers";
import fs from "fs";
import path from "path";

async function main() {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  const privateKey = process.env.DEPLOYER_PRIVATE_KEY;
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY not set");
  if (!privateKey) throw new Error("DEPLOYER_PRIVATE_KEY not set");

  const rpcUrl = alchemyKey.startsWith("http")
    ? alchemyKey
    : `https://eth-sepolia.g.alchemy.com/v2/${alchemyKey}`;
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);
  const owner2 = ethers.Wallet.createRandom().connect(provider);
  const owner3 = ethers.Wallet.createRandom().connect(provider);

  const bal = await provider.getBalance(wallet.address);
  console.log("Deployer/owner0:", wallet.address);
  console.log("Owner1 (ephemeral, in-memory only):", owner2.address);
  console.log("Owner2 (ephemeral, in-memory only):", owner3.address);
  console.log("Balance:", ethers.formatEther(bal), "ETH");
  if (bal === 0n) throw new Error("Deployer has 0 Sepolia ETH");

  // Fund owner2 so confirmAddIssuer can be mined (tiny amount)
  const fundTx = await wallet.sendTransaction({
    to: owner2.address,
    value: ethers.parseEther("0.002"),
  });
  await fundTx.wait();
  console.log("Funded owner1 for confirm tx:", fundTx.hash);

  const artifactsDir = path.resolve("contracts/artifacts");
  const multiArt = JSON.parse(
    fs.readFileSync(path.join(artifactsDir, "KrydoAuthorityMultisig.json"), "utf8"),
  );
  const privArt = JSON.parse(
    fs.readFileSync(path.join(artifactsDir, "KrydoCredentialsPrivate.json"), "utf8"),
  );

  const Multi = new ethers.ContractFactory(multiArt.abi, multiArt.bytecode, wallet);
  const deployGas = await provider.estimateGas({
    ...(await Multi.getDeployTransaction([wallet.address, owner2.address, owner3.address])),
    from: wallet.address,
  });
  console.log("Multisig deploy estimateGas:", deployGas.toString());

  console.log("\nDeploying KrydoAuthorityMultisig...");
  const multi = await Multi.deploy([wallet.address, owner2.address, owner3.address]);
  const multiReceipt = await multi.deploymentTransaction()?.wait();
  const multiAddr = await multi.getAddress();
  console.log("KrydoAuthorityMultisig:", multiAddr, "gasUsed:", multiReceipt?.gasUsed?.toString());

  console.log("\nDeploying KrydoCredentialsPrivate...");
  const Priv = new ethers.ContractFactory(privArt.abi, privArt.bytecode, wallet);
  const privDeployGas = await provider.estimateGas({
    ...(await Priv.getDeployTransaction(multiAddr)),
    from: wallet.address,
  });
  console.log("Private credentials deploy estimateGas:", privDeployGas.toString());
  const priv = await Priv.deploy(multiAddr);
  const privReceipt = await priv.deploymentTransaction()?.wait();
  const privAddr = await priv.getAddress();
  console.log("KrydoCredentialsPrivate:", privAddr, "gasUsed:", privReceipt?.gasUsed?.toString());

  const multiAsOwner0 = new ethers.Contract(multiAddr, multiArt.abi, wallet);
  const multiAsOwner1 = new ethers.Contract(multiAddr, multiArt.abi, owner2);
  const issuer = ethers.Wallet.createRandom().address;

  console.log("\nproposeAddIssuer...");
  const propTx = await multiAsOwner0.proposeAddIssuer(issuer, "bench-issuer");
  const propRcpt = await propTx.wait();
  console.log("propose gasUsed:", propRcpt?.gasUsed?.toString(), "tx:", propTx.hash);

  console.log("confirmAddIssuer (2nd owner — executes)...");
  const confTx = await multiAsOwner1.confirmAddIssuer(issuer, "bench-issuer");
  const confRcpt = await confTx.wait();
  console.log("confirm gasUsed:", confRcpt?.gasUsed?.toString(), "tx:", confTx.hash);

  const isIssuer = await multiAsOwner0.isIssuer(issuer);
  console.log("issuer active after 2-of-3:", isIssuer);

  // Private issueCredential gas (need issuer approved — use deployer after making it issuer via... 
  // deployer is owner not issuer. Approve deployer as issuer with another 2-of-3.
  const prop2 = await multiAsOwner0.proposeAddIssuer(wallet.address, "root-as-issuer");
  await prop2.wait();
  const conf2 = await multiAsOwner1.confirmAddIssuer(wallet.address, "root-as-issuer");
  await conf2.wait();

  const { buildPrivateAnchorFields } = await import("../server/crypto/privacy-anchor.ts");
  const fields = buildPrivateAnchorFields("credit_score", "720-band");
  const credHash = ethers.keccak256(ethers.toUtf8Bytes(`bench-${Date.now()}`));
  const holder = ethers.Wallet.createRandom().address;
  const privAsIssuer = new ethers.Contract(privAddr, privArt.abi, wallet);
  const issueTx = await privAsIssuer.issueCredential(
    credHash,
    holder,
    fields.claimTypeHash,
    fields.claimSummaryHash,
    fields.saltHash,
  );
  const issueRcpt = await issueTx.wait();
  console.log("private issueCredential gasUsed:", issueRcpt?.gasUsed?.toString(), "tx:", issueTx.hash);

  const fee = await provider.getFeeData();
  const out = {
    network: "sepolia",
    chainId: 11155111,
    deployer: wallet.address,
    owners: [wallet.address, owner2.address, owner3.address],
    note: "Ephemeral owners 1–2 were in-memory only for gas measurement; rotate before production.",
    deployedAt: new Date().toISOString(),
    gas: {
      multisigDeployEstimate: deployGas.toString(),
      multisigDeployUsed: multiReceipt?.gasUsed?.toString() ?? null,
      privateDeployEstimate: privDeployGas.toString(),
      privateDeployUsed: privReceipt?.gasUsed?.toString() ?? null,
      proposeAddIssuerUsed: propRcpt?.gasUsed?.toString() ?? null,
      confirmAddIssuerUsed: confRcpt?.gasUsed?.toString() ?? null,
      privateIssueCredentialUsed: issueRcpt?.gasUsed?.toString() ?? null,
      maxFeePerGas: fee.maxFeePerGas?.toString() ?? null,
    },
    contracts: {
      KrydoAuthorityMultisig: multiAddr,
      KrydoCredentialsPrivate: privAddr,
    },
    txHashes: {
      fundOwner1: fundTx.hash,
      multisig: multiReceipt?.hash ?? null,
      private: privReceipt?.hash ?? null,
      proposeAddIssuer: propTx.hash,
      confirmAddIssuer: confTx.hash,
      privateIssue: issueTx.hash,
    },
  };

  const outPath = path.resolve("contracts/deployment-multisig.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("\nWrote", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
