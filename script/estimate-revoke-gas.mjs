import { ethers } from "ethers";
import artifact from "../contracts/artifacts/KrydoCredentials.json" with { type: "json" };

const addr = "0xEdb9EB8966053B5dc7C6ec17C65673D919Ea77Cb";
const rpc = "https://ethereum-sepolia-rpc.publicnode.com";
const provider = new ethers.JsonRpcProvider(rpc);
const hash = ethers.id("krydo-estimate-revoke");
const issuer = "0x0000000000000000000000000000000000000001";
const base = BigInt(ethers.keccak256(
  ethers.AbiCoder.defaultAbiCoder().encode(["bytes32", "uint256"], [hash, 1n]),
));
const iface = new ethers.Interface(artifact.abi);
const data = iface.encodeFunctionData("revokeCredential", [hash]);

function pad(hex) {
  return ethers.zeroPadValue(hex, 32);
}

const stateDiff = {
  [pad(ethers.toBeHex(base))]: pad(issuer),
  [pad(ethers.toBeHex(base + 4n))]: pad("0x01"),
};

const tx = { from: issuer, to: addr, data };
try {
  const gas = await provider.estimateGas({ ...tx, stateOverride: undefined });
  console.log("plain estimate", gas.toString());
} catch (e) {
  console.log("plain estimate failed", e.shortMessage || e.message);
}

const payload = {
  jsonrpc: "2.0",
  id: 1,
  method: "eth_estimateGas",
  params: [tx, "latest", { [addr]: { stateDiff } }],
};
const res = await fetch(rpc, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(payload),
});
const j = await res.json();
console.log(JSON.stringify(j, null, 2).slice(0, 1500));
