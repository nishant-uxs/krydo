# Krydo SUS usability study protocol

**Status:** protocol only — **no scores invented**. Run with ≥15 participants before claiming a SUS number in the journal.

## Goal
Measure perceived usability of the MetaMask → issue / prove → QR verify path.

## Instrument
Standard System Usability Scale (10 Likert items, Brooke 1996). Score 0–100.

## Tasks (scripted)
1. Connect wallet on Sepolia.
2. Request or issue one credential (credit-score or age).
3. Generate a `range_above` proof and open the share link / QR.
4. On a second device (or private window), verify without connecting a wallet.

## Sample
- n ≥ 15 (target 20); mix of crypto-familiar and novice.
- Record: task success, time-on-task, SUS, optional NASA-TLX.

## Analysis
- Report mean ± SD SUS; success rate; median completion time.
- Do not compare to industry benchmarks without citing the source study.

## Ethics
Informed consent; no mainnet funds; Sepolia only; no collection of seed phrases.

## Run kit
See `report/sus/` — `CONSENT.md`, `results-template.csv`, `score-sus.mjs`.
