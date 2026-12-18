# SUS run kit — real participants only, never invent scores

1. **Create the form:** paste `create-google-form.gs` into https://script.google.com → Run `createKrydoSusForm` → copy the share link from the log.
2. **Brief participants:** share `PARTICIPANT-SHEET.md` (+ consent text in the form; long form in `CONSENT.md`).
3. **Test ETH (if needed):** `SUS_ADDRESSES="0x..,0x.." npx tsx script/sus-fund-participants.ts`
4. **Run tasks** per `../SUS-protocol.md`; note who needed help.
5. **Export** responses sheet → File → Download → CSV → save as `report/sus/results.csv`.
6. **Score:** `node report/sus/score-sus.mjs report/sus/results.csv` → mean ± SD, n.
7. Put n, mean ± SD, task success rate into the journal only after real participants.

Target n ≥ 15 (prefer 20). Mix crypto-familiar and first-time users.

Separate from SUS: `npm run bench:multiwallet` is an automated 15-wallet system test (success rate + latency), reported as a system test, not usability.
