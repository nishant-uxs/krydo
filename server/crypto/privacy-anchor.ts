/**
 * Off-chain helpers for KrydoCredentialsPrivate.
 * Salt stays with the holder/issuer off-chain; only keccak hashes go on L1.
 */
import { keccak256, toUtf8Bytes, concat, getBytes, hexlify, randomBytes } from "ethers";

export function newClaimSalt(): string {
  return hexlify(randomBytes(32));
}

export function hashSalt(saltHex: string): string {
  return keccak256(getBytes(saltHex));
}

export function hashClaimField(saltHex: string, plaintext: string): string {
  return keccak256(concat([getBytes(saltHex), toUtf8Bytes(plaintext)]));
}

export function buildPrivateAnchorFields(claimType: string, claimSummary: string, saltHex?: string) {
  const salt = saltHex ?? newClaimSalt();
  return {
    salt,
    saltHash: hashSalt(salt),
    claimTypeHash: hashClaimField(salt, claimType),
    claimSummaryHash: hashClaimField(salt, claimSummary),
  };
}
