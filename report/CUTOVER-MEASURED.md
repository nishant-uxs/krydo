# Safe cut-over to measured contracts

Production traffic **must** stay on `contracts/deployment.json` (single-key
`KrydoAuthority` + `KrydoCredentials`) until operators rotate multisig owners
and migrate issuer/credential state.

Measured Sepolia addresses live in `contracts/measured.json` and
`shared/contracts-extras.ts`:

| Contract | Address |
|----------|---------|
| KrydoAuthorityMultisig | `0x7756cB7e99Ca0e3Bfab5238303Ad2865bD3c51Bf` |
| KrydoCredentialsPrivate | `0x77Eb7162b651aEA951b6310EB98Fdc962AfCC037` |
| KrydoMerkleBatch | `0xa5b2a052BD260b414b982571137082e1b4C11585` |

## Opt-in (staging / journal replay only)

```bash
# .env — do NOT set in production until owners are rotated
KRYDO_USE_MEASURED_CONTRACTS=1
```

When set, the server logs measured addresses and exposes read helpers for
multisig / private / merkle ABIs. Issuance routes continue on the legacy pair
unless a dedicated measured issuer path is wired and owners are production keys.

## Pre-cut-over checklist

1. Replace ephemeral co-owners on the multisig with real authority keys.
2. Re-issue or migrate credential digests to the private salted contract if desired.
3. Point `AUTHORITY_ADDRESS` / credentials env (or rebuild `deployment.json`) at the new pair.
4. Smoke: addIssuer (2-of-3), issueCredential, revoke, verify against explorer.
5. Keep Merkle batch as an optional batching path; it does not replace per-cred status.
