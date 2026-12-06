# BYS-18: Chapter 8: How Bitcoin actually works

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 8 "How Bitcoin actually works" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 4 short lessons (`chapters/08-how-bitcoin-works/index.html`, `01`–`04`)
- [x] Widgets: `btc-key-pipeline.js`, `utxo-anatomy.js`, `merkle-tree.js`, `btc-crypto-map.js`
- [x] Library additions + tests, if needed (existing `assets/js/lib/ecdsa.js`, `schnorr.js`, `encoding.js`, `hash.js`, `bytes.js`, `ec.js` cover all real mainnet address & Merkle computations)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/08-how-bitcoin-works/` (overview + 4 lessons) and 4 widgets (`btc-key-pipeline.js`, `utxo-anatomy.js`, `merkle-tree.js`, `btc-crypto-map.js`) backed by real `ecdsa.js`, `schnorr.js`, `encoding.js`, and `hash.js`. Ready for `chapters.js` wiring, browser QA, and owner check.
