# Reproducibility checklist (journal)

| Claim | How to reproduce | Artifact |
|-------|------------------|----------|
| Warm issue gas 252,953 | Sepolia receipt in paper Table txhashes | `contracts/deployment.json` |
| Proof latency n=100 | `npm run bench:proofs` (`SAVE_SAMPLES=1`) | `script/bench-proof-results.json` |
| Same-HW baselines | `npm run bench:baselines` / `bench:groth16` / `bench:bbs` | `script/bench-*-results.json` |
| Multisig / private | Measured addresses in `contracts/measured.json` | Sepolia explorer |
| Merkle batch | `npm run deploy:merkle` (already mined) | `0xa5b2…1585` |
| Base Sepolia deploy | `npm run bridge:base` then `L2_ONLY=base-sepolia npm run deploy:l2` | `contracts/deployment-l2.json` |
| VC interop | `npm run vc:interop` (also CI job) | `script/vc-interop-results.json` |
| Cut-over (opt-in) | See `CUTOVER-MEASURED.md` | env `KRYDO_USE_MEASURED_CONTRACTS=1` |

**HW boundary for local benches:** Node v22, AMD Ryzen 9 7940HS (stated in paper).
**Do not upload:** `.env`, deployer keys, Firebase service accounts.
**Zenodo:** `report/zenodo/`.
