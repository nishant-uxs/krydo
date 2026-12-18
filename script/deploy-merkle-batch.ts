/**
 * Deploy KrydoMerkleBatch to Sepolia and measure anchorRoot gas.
 */
import "dotenv/config";
import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import solc from "solc";

function compileMerkle() {
  const src = fs.readFileSync(path.resolve("contracts/KrydoMerkleBatch.sol"), "utf8");
  const input = {
    language: "Solidity",
    sources: { "KrydoMerkleBatch.sol": { content: src } },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
    },
  };
  const out = JSON.parse(solc.compile(JSON.stringify(input)));
  if (out.errors?.some((e: any) => e.severity === "error")) {
    console.error(out.errors);
    process.exit(1);
  }
  const c = out.contracts["KrydoMerkleBatch.sol"].KrydoMerkleBatch;
  const artifact = { contractName: "KrydoMerkleBatch", abi: c.abi, bytecode: "0x" + c.evm.bytecode.object };
  fs.writeFileSync(
    path.resolve("contracts/artifacts/KrydoMerkleBatch.json"),
    JSON.stringify(artifact, null, 2),
  );
  return artifact;
}

function merkleRoot(leaves: string[]): { root: string; proof0: string[] } {
  let layer = leaves.map((h) => h.toLowerCase());
  const proof: string[] = [];
  let idx = 0;
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const a = layer[i];
      const b = i + 1 < layer.length ? layer[i + 1] : layer[i];
      const [left, right] = a <= b ? [a, b] : [b, a];
      if (i === idx || i + 1 === idx) {
        proof.push(i === idx ? b : a);
        idx = next.length;
      }
      next.push(ethers.keccak256(ethers.concat([left, right])));
    }
    layer = next;
  }
  return { root: layer[0], proof0: proof };
}

async function main() {
  const artifact = compileMerkle();
  const alchemyKey = process.env.ALCHEMY_API_KEY!;
  const pk = process.env.DEPLOYER_PRIVATE_KEY!;
  const rpc = alchemyKey.startsWith("http")
    ? alchemyKey
    : `https://eth-sepolia.g.alchemy.com/v2/${alchemyKey}`;
  const provider = new ethers.JsonRpcProvider(rpc);
  const wallet = new ethers.Wallet(pk, provider);

  // Use existing authority address from deployment.json if present
  let authority = "0x0BE4fE934Ff4e9B24186C1cdd0cdFe0594209821";
  try {
    const dep = JSON.parse(fs.readFileSync("contracts/deployment.json", "utf8"));
    authority = dep.contracts?.KrydoAuthority?.address || authority;
  } catch {
    /* default */
  }

  const Factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  console.log("Deploying KrydoMerkleBatch...");
  const c = await Factory.deploy(authority);
  const depRcpt = await c.deploymentTransaction()?.wait();
  const addr = await c.getAddress();
  console.log("Deployed", addr, "gas", depRcpt?.gasUsed?.toString());

  const leaves = Array.from({ length: 8 }, (_, i) =>
    ethers.keccak256(ethers.toUtf8Bytes(`cred-${i}-${Date.now()}`)),
  );
  const { root, proof0 } = merkleRoot(leaves);
  const tx = await c.anchorRoot(root, 8);
  const rcpt = await tx.wait();
  console.log("anchorRoot gas", rcpt?.gasUsed?.toString(), "tx", tx.hash);

  const ok = await c.verifyInclusion(leaves[0], root, proof0);
  console.log("verifyInclusion leaf0:", ok);

  const out = {
    network: "sepolia",
    address: addr,
    authority,
    gas: {
      deploy: depRcpt?.gasUsed?.toString(),
      anchorRoot: rcpt?.gasUsed?.toString(),
    },
    batchSize: 8,
    gasPerCredentialProjection: rcpt?.gasUsed ? Number(rcpt.gasUsed) / 8 : null,
    root,
    tx: { deploy: depRcpt?.hash, anchor: tx.hash },
    at: new Date().toISOString(),
  };
  fs.writeFileSync("contracts/deployment-merkle.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
