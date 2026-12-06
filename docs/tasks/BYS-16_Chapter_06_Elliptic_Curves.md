# BYS-16: Chapter 6: Elliptic curves

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 6 "Elliptic curves" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 3 short lessons (`chapters/06-elliptic-curves/index.html`, `01`–`03`)
- [x] Widgets: `ec-real-add.js`, `ec-gf97-cloud.js`, `ec-scalar-hop.js`
- [x] Library additions + tests, if needed (existing `assets/js/lib/ec.js` and `assets/js/lib/bytes.js` cover `realCurveY`, `toyCurve`, `secp256k1`, `pointAdd`, `pointDouble`, `scalarMult`, `enumeratePoints`, `encodePoint`, `bytesToHex`, `bigintToBytes`)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/06-elliptic-curves/` (overview + 3 lessons) and 3 widgets (`ec-real-add.js`, `ec-gf97-cloud.js`, `ec-scalar-hop.js`) backed by real `ec.js` and `bytes.js` math, including a live `secp256k1` scalar-multiplication sandbox. Ready for `chapters.js` wiring, browser QA, and owner check.
