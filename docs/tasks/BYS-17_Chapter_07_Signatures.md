# BYS-17: Chapter 7: Digital signatures: ECDSA & Schnorr

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 7 "Digital signatures: ECDSA & Schnorr" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 3 short lessons (`chapters/07-signatures/index.html`, `01`–`03`)
- [x] Widgets: `sig-playground.js`, `nonce-reuse-attack.js`, `schnorr-aggregation.js`
- [x] Library additions + tests, if needed (existing `assets/js/lib/ecdsa.js`, `schnorr.js`, `ec.js`, `hash.js`, `modmath.js` cover all real secp256k1 & toy-curve operations)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/07-signatures/` (overview + 3 lessons) and 3 widgets (`sig-playground.js`, `nonce-reuse-attack.js`, `schnorr-aggregation.js`) backed by real `ecdsa.js` and `schnorr.js`. Ready for `chapters.js` wiring, browser QA, and owner check.
