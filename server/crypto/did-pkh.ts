/**
 * Minimal did:pkh helpers (CAIP-10) for interoperability.
 * Spec: https://github.com/w3c-ccg/did-pkh/blob/main/did-pkh-method-draft.md
 */
export function didPkhFromEthAddress(address: string, chainId = 11155111): string {
  const a = address.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(a)) {
    throw new Error("invalid ethereum address");
  }
  return `did:pkh:eip155:${chainId}:${a}`;
}

export function ethAddressFromDidPkh(did: string): { chainId: number; address: string } {
  const m = did.trim().match(/^did:pkh:eip155:(\d+):(0x[0-9a-fA-F]{40})$/);
  if (!m) throw new Error("unsupported did:pkh");
  return { chainId: Number(m[1]), address: m[2].toLowerCase() };
}
