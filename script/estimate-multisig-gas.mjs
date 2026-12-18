/**
 * Local bytecode-size + deploy/call gas estimates for the multisig and private-credential contracts.
 * Uses ethers ContractFactory.getDeployTransaction + eth_estimateGas when
 * RPC_URL is set; otherwise reports bytecode sizes and documented Sepolia
 * baselines for the single-key authority for comparison.
 */
import fs from "fs";
import path from "path";
import { ethers } from "ethers";
import { createRequire } from "module";
import solc from "solc";

const root = path.resolve("contracts");

function compileAll() {
  const sources = {
    "KrydoAuthority.sol": { content: fs.readFileSync(path.join(root, "KrydoAuthority.sol"), "utf8") },
    "KrydoAuthorityMultisig.sol": {
      content: fs.readFileSync(path.join(root, "KrydoAuthorityMultisig.sol"), "utf8"),
    },
    "KrydoCredentials.sol": {
      content: fs.readFileSync(path.join(root, "KrydoCredentials.sol"), "utf8"),
    },
    "KrydoCredentialsPrivate.sol": {
      content: fs.readFileSync(path.join(root, "KrydoCredentialsPrivate.sol"), "utf8"),
    },
  };
  const input = {
    language: "Solidity",
    sources,
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.gasEstimates"] } },
    },
  };
  const out = JSON.parse(solc.compile(JSON.stringify(input)));
  if (out.errors?.some((e) => e.severity === "error")) {
    console.error(out.errors.filter((e) => e.severity === "error").map((e) => e.formattedMessage).join("\n"));
    process.exit(1);
  }
  return out.contracts;
}

function bytecodeBytes(hex) {
  return (hex?.length ?? 2) / 2 - 1;
}

const contracts = compileAll();
const rows = [];

for (const [file, named] of Object.entries(contracts)) {
  for (const [name, c] of Object.entries(named)) {
    const bc = c.evm.bytecode.object;
    const creation = c.evm.gasEstimates?.creation;
    rows.push({
      name,
      file,
      bytecodeBytes: bytecodeBytes("0x" + bc),
      creationGasEstimate: creation
        ? Number(creation.codeDepositCost) + Number(creation.executionCost)
        : null,
      external: c.evm.gasEstimates?.external ?? null,
    });
    fs.writeFileSync(
      path.join(root, "artifacts", `${name}.json`),
      JSON.stringify({ contractName: name, abi: c.abi, bytecode: "0x" + bc }, null, 2),
    );
  }
}

const outPath = path.resolve("script/multisig-gas-estimate.json");
fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2));
console.log(JSON.stringify({ wrote: outPath, rows }, null, 2));

// Optional live Sepolia estimate
const rpc = process.env.RPC_URL;
if (rpc) {
  const provider = new ethers.JsonRpcProvider(rpc);
  const wallet = ethers.Wallet.createRandom().connect(provider);
  const multi = contracts["KrydoAuthorityMultisig.sol"].KrydoAuthorityMultisig;
  const factory = new ethers.ContractFactory(multi.abi, "0x" + multi.evm.bytecode.object, wallet);
  const owners = [wallet.address, ethers.Wallet.createRandom().address, ethers.Wallet.createRandom().address];
  const tx = await factory.getDeployTransaction(owners);
  try {
    const gas = await provider.estimateGas({ ...tx, from: wallet.address });
    console.log(JSON.stringify({ liveDeployEstimateGas: gas.toString() }));
  } catch (e) {
    console.log(JSON.stringify({ liveDeployEstimateGas: null, reason: String(e.message || e) }));
  }
}
