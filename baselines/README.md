# Same-hardware baselines

Krydo’s authoritative local numbers: `npm run bench:proofs` → `script/bench-proof-results.json`.

## Groth16 / Circom (optional)

```bash
cargo install --locked circom
npm i -D snarkjs circomlib
# then compile baselines/age_gte.circom, run powersOfTau, prove/verify, time on this machine
```

Circuit stub: `baselines/age_gte.circom` (age ≥ threshold). Full trusted setup is intentionally **not** committed (large artifacts).

## Bulletproofs

`npm i -D bulletproof-js` then `npx tsx script/bench-baselines-c1.ts`. Literature size for a 64-bit range is ~688 B ([Bulletproofs, IEEE S&P 2018](https://eprint.iacr.org/2017/1066)).

## Honesty rule

Do **not** paste literature timings into the “same hardware” column. Until Circom/BP prove+verify are timed here, the journal table labels them as literature-only.
