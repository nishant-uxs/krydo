/**
 * Encrypted off-chain blob helper (IPFS / holder-wallet alternative).
 * AES-256-GCM; ciphertext can be pinned to IPFS or stored in a wallet export.
 * Availability/latency of a real IPFS gateway is measured by the caller.
 */
import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";

export type EncryptedBlob = {
  v: 1;
  alg: "aes-256-gcm";
  iv: string; // hex
  tag: string; // hex
  ciphertext: string; // hex
  /** Optional content-address placeholder (sha256 of ciphertext) for IPFS CID-like refs */
  contentHash: string;
};

function keyFromPassphrase(passphrase: string): Buffer {
  return createHash("sha256").update(passphrase, "utf8").digest();
}

export function encryptJson(obj: unknown, passphrase: string): EncryptedBlob {
  const key = keyFromPassphrase(passphrase);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const pt = Buffer.from(JSON.stringify(obj), "utf8");
  const ct = Buffer.concat([cipher.update(pt), cipher.final()]);
  const tag = cipher.getAuthTag();
  const contentHash = createHash("sha256").update(ct).digest("hex");
  return {
    v: 1,
    alg: "aes-256-gcm",
    iv: iv.toString("hex"),
    tag: tag.toString("hex"),
    ciphertext: ct.toString("hex"),
    contentHash,
  };
}

export function decryptJson<T = unknown>(blob: EncryptedBlob, passphrase: string): T {
  const key = keyFromPassphrase(passphrase);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(blob.iv, "hex"));
  decipher.setAuthTag(Buffer.from(blob.tag, "hex"));
  const pt = Buffer.concat([
    decipher.update(Buffer.from(blob.ciphertext, "hex")),
    decipher.final(),
  ]);
  return JSON.parse(pt.toString("utf8")) as T;
}

/** Local stand-in for an IPFS pin: map contentHash -> blob (in-memory). */
const localPin = new Map<string, EncryptedBlob>();

export function pinLocal(blob: EncryptedBlob): string {
  localPin.set(blob.contentHash, blob);
  return `localipfs://${blob.contentHash}`;
}

export function fetchLocal(uri: string): EncryptedBlob | undefined {
  const hash = uri.replace(/^localipfs:\/\//, "");
  return localPin.get(hash);
}
