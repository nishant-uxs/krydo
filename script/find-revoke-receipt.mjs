const addr = "0xEdb9EB8966053B5dc7C6ec17C65673D919Ea77Cb";
const topic = "0x" + (await import("node:crypto")).createHash("sha3-256");
// keccak via ethers if present
import { keccak256, toUtf8Bytes } from "ethers";
const topic0 = keccak256(toUtf8Bytes("CredentialRevoked(bytes32,address,uint256)"));
const rpcs = [
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://rpc.sepolia.org",
  "https://1rpc.io/sepolia",
];

async function rpc(url, method, params) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const j = await res.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
  return j.result;
}

let url = rpcs[0];
for (const u of rpcs) {
  try {
    await rpc(u, "eth_blockNumber", []);
    url = u;
    break;
  } catch (e) {
    console.error("rpc fail", u, e.message);
  }
}
const latest = parseInt(await rpc(url, "eth_blockNumber", []), 16);
console.log("rpc", url, "latest", latest, "topic", topic0);
const span = 45_000;
let found = [];
for (let to = latest; to > latest - 1_400_000 && found.length === 0; to -= span) {
  const from = Math.max(0, to - span + 1);
  try {
    const logs = await rpc(url, "eth_getLogs", [{
      address: addr,
      topics: [topic0],
      fromBlock: "0x" + from.toString(16),
      toBlock: "0x" + to.toString(16),
    }]);
    if (logs.length) {
      found = logs;
      console.log("found", logs.length, "in", from, to);
      break;
    }
  } catch (e) {
    console.error("logs", from, to, e.message.slice(0, 180));
  }
}
if (!found.length) {
  console.log("NO_REVOKE_LOGS");
  process.exit(0);
}
const tx = found[found.length - 1].transactionHash;
const receipt = await rpc(url, "eth_getTransactionReceipt", [tx]);
console.log(JSON.stringify({
  tx,
  gasUsed: parseInt(receipt.gasUsed, 16),
  status: receipt.status,
  block: parseInt(receipt.blockNumber, 16),
}, null, 2));
