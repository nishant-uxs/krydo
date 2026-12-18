/**
 * Issuer-attested Pedersen commitments.
 *
 * At issuance we sample (v, r), form C = v·G + r·H, and attach an attestation
 * the issuer signs (or the approved server wallet signs on the issuer's behalf
 * when the server submits issueCredential). Proof generation MUST reuse the
 * stored (C, r) so the proven attribute is the one bound at issuance.
 */
import crypto from "crypto";
import { ethers } from "ethers";
import { commit } from "./pedersen.js";
import { pointToHex, scalarToHex, scalarFromHex, modN } from "./ec.js";

export const COMMITMENT_ATTEST_DOMAIN = "krydo-commitment-v1";

export interface AttestedCommitment {
  protocol: typeof COMMITMENT_ATTEST_DOMAIN;
  commitment: string;
  /** Hex blinding; retained server-side for proof generation only. */
  blinding: string;
  valueEncoding: "int" | "shifted_int" | "hashed";
  /** EIP-191 signature over the attestation message. */
  signature: string;
  signer: string;
  /** Canonical message that was signed. */
  message: string;
}

export function encodeClaimScalar(raw: string): {
  scalar: bigint;
  encoding: "int" | "shifted_int" | "hashed";
} {
  const RANGE_BITS = 32;
  const RANGE_MAX = 1n << BigInt(RANGE_BITS);
  const s = raw.trim();
  if (/^-?\d+$/.test(s)) {
    const n = BigInt(s);
    if (n >= 0n && n < RANGE_MAX) return { scalar: n, encoding: "int" };
    if (n < 0n && -n < RANGE_MAX) return { scalar: RANGE_MAX + n, encoding: "shifted_int" };
  }
  if (/^-?\d+\.\d+$/.test(s)) {
    const truncated = BigInt(Math.trunc(parseFloat(s)));
    if (truncated >= 0n && truncated < RANGE_MAX) return { scalar: truncated, encoding: "int" };
    if (truncated < 0n && -truncated < RANGE_MAX) {
      return { scalar: RANGE_MAX + truncated, encoding: "shifted_int" };
    }
  }
  const digest = crypto.createHash("sha256").update(s).digest();
  const h = BigInt("0x" + digest.subarray(0, 4).toString("hex"));
  return { scalar: h, encoding: "hashed" };
}

export function buildAttestationMessage(params: {
  commitment: string;
  credentialHash: string;
  holderAddress: string;
  claimType: string;
  issuerAddress: string;
}): string {
  return [
    COMMITMENT_ATTEST_DOMAIN,
    `commitment:${params.commitment}`,
    `credentialHash:${params.credentialHash}`,
    `holder:${ethers.getAddress(params.holderAddress)}`,
    `claimType:${params.claimType}`,
    `issuer:${ethers.getAddress(params.issuerAddress)}`,
  ].join("\n");
}

/** Create C = vG + rH and EIP-191-sign the attestation with the issuer key. */
export async function createAttestedCommitmentAsync(params: {
  claimValue: string;
  credentialHash: string;
  holderAddress: string;
  claimType: string;
  issuerAddress: string;
  signerPrivateKey: string;
}): Promise<AttestedCommitment> {
  const { scalar, encoding } = encodeClaimScalar(params.claimValue);
  const bytes = crypto.randomBytes(32);
  const r = modN(BigInt("0x" + bytes.toString("hex")));
  const { point: C } = commit(scalar, r);
  const commitment = pointToHex(C);
  const message = buildAttestationMessage({
    commitment,
    credentialHash: params.credentialHash,
    holderAddress: params.holderAddress,
    claimType: params.claimType,
    issuerAddress: params.issuerAddress,
  });
  const wallet = new ethers.Wallet(params.signerPrivateKey);
  const signature = await wallet.signMessage(message);
  return {
    protocol: COMMITMENT_ATTEST_DOMAIN,
    commitment,
    blinding: scalarToHex(r),
    valueEncoding: encoding,
    signature,
    signer: wallet.address,
    message,
  };
}

export function verifyAttestedCommitment(
  att: AttestedCommitment,
  expectedIssuer: string,
): boolean {
  try {
    if (att.protocol !== COMMITMENT_ATTEST_DOMAIN) return false;
    const recovered = ethers.verifyMessage(att.message, att.signature);
    if (recovered.toLowerCase() !== att.signer.toLowerCase()) return false;
    // Signer must be the credential issuer (or explicitly the same address).
    if (recovered.toLowerCase() !== expectedIssuer.toLowerCase()) return false;
    // Message must mention this commitment.
    if (!att.message.includes(`commitment:${att.commitment}`)) return false;
    scalarFromHex(att.blinding); // shape check
    return true;
  } catch {
    return false;
  }
}

export function attachAttestationToClaimData(
  claimData: unknown,
  att: AttestedCommitment,
): Record<string, unknown> {
  const base =
    claimData && typeof claimData === "object"
      ? { ...(claimData as Record<string, unknown>) }
      : {};
  return {
    ...base,
    krydoCommitment: {
      protocol: att.protocol,
      commitment: att.commitment,
      blinding: att.blinding,
      valueEncoding: att.valueEncoding,
      signature: att.signature,
      signer: att.signer,
      message: att.message,
    },
  };
}

export function readAttestedCommitment(
  claimData: unknown,
): AttestedCommitment | null {
  if (!claimData || typeof claimData !== "object") return null;
  const k = (claimData as Record<string, unknown>).krydoCommitment;
  if (!k || typeof k !== "object") return null;
  const o = k as Record<string, unknown>;
  if (
    typeof o.commitment !== "string" ||
    typeof o.blinding !== "string" ||
    typeof o.signature !== "string" ||
    typeof o.signer !== "string" ||
    typeof o.message !== "string"
  ) {
    return null;
  }
  return {
    protocol: COMMITMENT_ATTEST_DOMAIN,
    commitment: o.commitment,
    blinding: o.blinding,
    valueEncoding: (o.valueEncoding as AttestedCommitment["valueEncoding"]) || "int",
    signature: o.signature,
    signer: o.signer,
    message: o.message,
  };
}
