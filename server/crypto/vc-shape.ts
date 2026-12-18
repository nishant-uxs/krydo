/**
 * Minimal W3C VC 2.0-shaped envelope + did:pkh issuer/holder.
 * Not a full test-suite runner — validates required fields Krydo issues today.
 */
import { didPkhFromEthAddress } from "./did-pkh.ts";

export type KrydoVcEnvelope = {
  "@context": string[];
  type: string[];
  issuer: string;
  validFrom?: string;
  credentialSubject: Record<string, unknown>;
  credentialStatus?: Record<string, unknown>;
};

export function buildDidPkhVc(params: {
  issuerAddress: string;
  holderAddress: string;
  claimType: string;
  claimData: Record<string, unknown>;
  chainId?: number;
}): KrydoVcEnvelope {
  const chainId = params.chainId ?? 11155111;
  return {
    "@context": ["https://www.w3.org/ns/credentials/v2"],
    type: ["VerifiableCredential", params.claimType],
    issuer: didPkhFromEthAddress(params.issuerAddress, chainId),
    validFrom: new Date().toISOString(),
    credentialSubject: {
      id: didPkhFromEthAddress(params.holderAddress, chainId),
      ...params.claimData,
    },
  };
}

export function validateVcShape(vc: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!vc || typeof vc !== "object") return { ok: false, errors: ["not an object"] };
  const o = vc as Record<string, unknown>;
  if (!Array.isArray(o["@context"]) || o["@context"].length === 0) errors.push("missing @context");
  if (!Array.isArray(o.type) || !o.type.includes("VerifiableCredential")) {
    errors.push("type must include VerifiableCredential");
  }
  if (typeof o.issuer !== "string" || !o.issuer.startsWith("did:")) errors.push("issuer must be a did");
  if (!o.credentialSubject || typeof o.credentialSubject !== "object") {
    errors.push("missing credentialSubject");
  }
  return { ok: errors.length === 0, errors };
}
