import { ethers } from "ethers";
import {
  DEPLOYMENT,
  AUTHORITY_ADDRESS,
  CREDENTIALS_ADDRESS,
  AUDIT_ADDRESS,
  AUTHORITY_ABI,
  CREDENTIALS_ABI,
  AUDIT_ABI,
  type DeploymentInfo,
} from "@shared/contracts";
import {
  useMeasuredContracts,
  MULTISIG_ADDRESS,
  PRIVATE_CREDENTIALS_ADDRESS,
  MERKLE_BATCH_ADDRESS,
  MULTISIG_ABI,
  PRIVATE_CREDENTIALS_ABI,
  MERKLE_BATCH_ABI,
} from "@shared/contracts-extras";

/**
 * Thin wrapper around the Sepolia RPC. Every on-chain operation returns both
 * the transaction hash AND the real block number from the mined receipt so the
 * storage layer never has to fabricate placeholder values.
 *
 * Contract addresses + ABIs come from `@shared/contracts`, which is itself
 * generated from `contracts/deployment.json` at build/startup time. The same
 * constants are consumed by the React client so server and browser can never
 * drift apart on which contract they're talking to.
 */

export interface OnChainResult {
  txHash: string;
  blockNumber: string;
}

let provider: ethers.JsonRpcProvider;
let wallet: ethers.Wallet;
let authorityContract: ethers.Contract;
let credentialsContract: ethers.Contract;
let auditContract: ethers.Contract | null = null;
let deployment: DeploymentInfo | undefined;

export function getProvider() {
  return provider;
}

export function getWallet() {
  return wallet;
}

export function getAuthorityContract() {
  return authorityContract;
}

export function getCredentialsContract() {
  return credentialsContract;
}

export function getDeployment() {
  return deployment;
}

export async function initBlockchain() {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  const privateKey = process.env.DEPLOYER_PRIVATE_KEY;

  if (!alchemyKey || !privateKey) {
    console.warn("Blockchain keys not configured. Running in off-chain mode.");
    return false;
  }

  if (!AUTHORITY_ADDRESS || !CREDENTIALS_ADDRESS) {
    console.warn("Shared deployment metadata is missing contract addresses. Off-chain mode.");
    return false;
  }

  deployment = DEPLOYMENT;

  const rpcUrl = alchemyKey.startsWith("http")
    ? alchemyKey
    : `https://eth-sepolia.g.alchemy.com/v2/${alchemyKey}`;

  provider = new ethers.JsonRpcProvider(rpcUrl);
  wallet = new ethers.Wallet(privateKey, provider);

  authorityContract = new ethers.Contract(AUTHORITY_ADDRESS, AUTHORITY_ABI, wallet);
  credentialsContract = new ethers.Contract(CREDENTIALS_ADDRESS, CREDENTIALS_ABI, wallet);

  // Audit contract is optional: server falls back to self-tx anchoring when
  // AUDIT_ADDRESS is empty (pre-deploy-audit state).
  if (AUDIT_ADDRESS) {
    auditContract = new ethers.Contract(AUDIT_ADDRESS, AUDIT_ABI, wallet);
  }

  console.log(`Blockchain initialized. Root: ${wallet.address}`);
  console.log(`Authority contract: ${AUTHORITY_ADDRESS}`);
  console.log(`Credentials contract: ${CREDENTIALS_ADDRESS}`);
  console.log(`Audit contract: ${AUDIT_ADDRESS || "(not deployed — using legacy self-tx anchors)"}`);
  if (useMeasuredContracts()) {
    console.log(
      `Measured contracts opt-in: multisig=${MULTISIG_ADDRESS} private=${PRIVATE_CREDENTIALS_ADDRESS} merkle=${MERKLE_BATCH_ADDRESS}`,
    );
    console.log("Production issuance still uses legacy ABIs above until cut-over (report/CUTOVER-MEASURED.md).");
  }
  return true;
}

export function getAuditContract() {
  return auditContract;
}

function resultOf(receipt: ethers.TransactionReceipt | null | undefined): OnChainResult {
  if (!receipt) throw new Error("tx receipt missing");
  return {
    txHash: receipt.hash,
    blockNumber: String(receipt.blockNumber),
  };
}

export async function addIssuerOnChain(address: string, name: string): Promise<OnChainResult> {
  if (!authorityContract) throw new Error("Blockchain not initialized");
  const tx = await authorityContract.addIssuer(address, name);
  return resultOf(await tx.wait());
}

export async function revokeIssuerOnChain(address: string): Promise<OnChainResult> {
  if (!authorityContract) throw new Error("Blockchain not initialized");
  const tx = await authorityContract.revokeIssuer(address);
  return resultOf(await tx.wait());
}

export async function issueCredentialOnChain(
  credentialHash: string,
  holderAddress: string,
  claimType: string,
  claimSummary: string,
): Promise<OnChainResult> {
  if (!credentialsContract) throw new Error("Blockchain not initialized");
  const hashBytes = ethers.zeroPadValue(credentialHash, 32);
  const tx = await credentialsContract.issueCredential(
    hashBytes,
    holderAddress,
    claimType,
    claimSummary,
  );
  return resultOf(await tx.wait());
}

export async function revokeCredentialOnChain(credentialHash: string): Promise<OnChainResult> {
  if (!credentialsContract) throw new Error("Blockchain not initialized");
  const hashBytes = ethers.zeroPadValue(credentialHash, 32);
  const tx = await credentialsContract.revokeCredential(hashBytes);
  return resultOf(await tx.wait());
}

export async function verifyCredentialOnChain(credentialHash: string) {
  if (!credentialsContract) throw new Error("Blockchain not initialized");
  const hashBytes = ethers.zeroPadValue(credentialHash, 32);
  const result = await credentialsContract.verifyCredential(hashBytes);
  return {
    valid: result[0],
    issuer: result[1],
    holder: result[2],
    claimType: result[3],
    claimSummary: result[4],
    issuedAt: Number(result[5]),
    issuerActive: result[6],
  };
}

/**
 * Fetch the receipt for a client-submitted tx hash. Used by the PATCH
 * /api/credentials/:id/tx flow: the user's MetaMask broadcasts the issuance
 * tx and reports the hash to us, but we can't trust that blindly — if the
 * tx was sent to the wrong chain, reverted, or dropped from the mempool, we
 * must not record it as a confirmed anchor.
 *
 * Returns:
 *   { status: "confirmed", blockNumber } — tx is on-chain AND succeeded
 *   { status: "reverted", blockNumber }  — tx is on-chain but reverted
 *   { status: "pending" }                 — tx is known to the node but not mined
 *   { status: "unknown" }                 — RPC has never seen this hash
 *
 * Callers should only treat "confirmed" as a valid on-chain anchor.
 */
export async function waitForClientTx(
  txHash: string,
  opts: { timeoutMs?: number; confirmations?: number } = {},
): Promise<
  | { status: "confirmed"; blockNumber: string }
  | { status: "reverted"; blockNumber: string }
  | { status: "pending" }
  | { status: "unknown" }
> {
  if (!provider) throw new Error("Blockchain not initialized");
  const { timeoutMs = 60_000, confirmations = 1 } = opts;

  const tx = await provider.getTransaction(txHash);
  if (!tx) return { status: "unknown" };

  // Already mined — fetch receipt directly.
  if (tx.blockNumber) {
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt) return { status: "pending" };
    return {
      status: receipt.status === 1 ? "confirmed" : "reverted",
      blockNumber: String(receipt.blockNumber),
    };
  }

  // Still pending — wait up to timeoutMs for confirmation.
  try {
    const receipt = await provider.waitForTransaction(
      txHash,
      confirmations,
      timeoutMs,
    );
    if (!receipt) return { status: "pending" };
    return {
      status: receipt.status === 1 ? "confirmed" : "reverted",
      blockNumber: String(receipt.blockNumber),
    };
  } catch {
    // ethers throws on timeout — surface as pending so caller can retry later.
    return { status: "pending" };
  }
}

/**
 * Route an anchor payload to whichever sink is available:
 *   - If KrydoAudit is deployed, call `auditContract.anchor(kind, id, data)`.
 *     This is a proper contract tx that MetaMask (and any wallet) will
 *     happily sign, and it lives as an `Anchor` event indexed by kind + id.
 *   - Otherwise, fall back to the legacy EOA-self-tx-with-data approach,
 *     which still works for server-signed anchors since ethers.Wallet
 *     bypasses MetaMask's UI policy.
 */
async function sendAnchor(
  kindTag: string,
  idBytes32: string,
  data: string,
): Promise<OnChainResult> {
  if (!wallet || !provider) throw new Error("Blockchain not initialized");
  if (auditContract) {
    const kindHash = ethers.id(kindTag);
    const tx = await auditContract.anchor(kindHash, idBytes32, data);
    return resultOf(await tx.wait());
  }
  // Legacy self-tx fallback — only works for server-signed anchors because
  // MetaMask blocks EOA->EOA transactions that carry a data payload.
  const tx = await wallet.sendTransaction({
    to: wallet.address,
    data,
    value: 0,
  });
  return resultOf(await tx.wait());
}

function idFromString(s: string): string {
  // Pack a free-form off-chain id into a bytes32 id via keccak256.
  return ethers.id(s);
}

export async function anchorRoleAssignmentOnChain(
  walletAddress: string,
  role: string,
  label: string,
): Promise<OnChainResult> {
  const encoder = new ethers.AbiCoder();
  const data = encoder.encode(
    ["address", "string", "string", "uint256"],
    [walletAddress, role, label, Math.floor(Date.now() / 1000)],
  );
  return sendAnchor(
    "KRYDO_ROLE_ASSIGN_V1",
    ethers.zeroPadValue(walletAddress, 32),
    data,
  );
}

export async function anchorCredentialRequestOnChain(
  requestId: string,
  requesterAddress: string,
  claimType: string,
  action: string,
): Promise<OnChainResult> {
  const encoder = new ethers.AbiCoder();
  const data = encoder.encode(
    ["string", "address", "string", "string", "uint256"],
    [
      requestId,
      requesterAddress,
      claimType,
      action,
      Math.floor(Date.now() / 1000),
    ],
  );
  return sendAnchor("KRYDO_CRED_REQUEST_V1", idFromString(requestId), data);
}

export async function anchorCredentialRenewalOnChain(
  credentialHash: string,
  holderAddress: string,
  newExpiresAt: number,
): Promise<OnChainResult> {
  const encoder = new ethers.AbiCoder();
  const data = encoder.encode(
    ["bytes32", "address", "uint256", "uint256"],
    [
      ethers.zeroPadValue(credentialHash, 32),
      holderAddress,
      newExpiresAt,
      Math.floor(Date.now() / 1000),
    ],
  );
  return sendAnchor(
    "KRYDO_CRED_RENEWAL_V1",
    ethers.zeroPadValue(credentialHash, 32),
    data,
  );
}

export async function isIssuerOnChain(address: string): Promise<boolean> {
  if (!authorityContract) return false;
  return authorityContract.isIssuer(address);
}

export function isBlockchainReady(): boolean {
  return !!authorityContract && !!credentialsContract;
}

/**
 * Opt-in measured contracts (journal Sepolia deploys). Production routes stay
 * on deployment.json unless KRYDO_USE_MEASURED_CONTRACTS=1 *and* callers use
 * these helpers. See report/CUTOVER-MEASURED.md.
 */
export function getMeasuredContracts() {
  if (!useMeasuredContracts()) return null;
  if (!wallet) return null;
  return {
    multisig: new ethers.Contract(MULTISIG_ADDRESS, MULTISIG_ABI, wallet),
    privateCredentials: new ethers.Contract(
      PRIVATE_CREDENTIALS_ADDRESS,
      PRIVATE_CREDENTIALS_ABI,
      wallet,
    ),
    merkleBatch: new ethers.Contract(MERKLE_BATCH_ADDRESS, MERKLE_BATCH_ABI, wallet),
    addresses: {
      multisig: MULTISIG_ADDRESS,
      privateCredentials: PRIVATE_CREDENTIALS_ADDRESS,
      merkleBatch: MERKLE_BATCH_ADDRESS,
    },
  };
}
