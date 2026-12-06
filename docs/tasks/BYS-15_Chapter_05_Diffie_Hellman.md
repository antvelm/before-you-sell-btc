# BYS-15: Chapter 5: Diffie–Hellman & the discrete log

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 5 "Diffie–Hellman & the discrete log" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 3 short lessons (`chapters/05-diffie-hellman/index.html`, `01`–`03`)
- [x] Widgets: `paint-mixing.js`, `dh-exchange.js`, `dlog-bruteforce.js`
- [x] Library additions + tests, if needed (existing `assets/js/lib/modmath.js` covers `modPow`, `modInverse`, `isProbablePrime`, `randomBigIntBelow`)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/05-diffie-hellman/` (overview + 3 lessons) and 3 widgets (`paint-mixing.js`, `dh-exchange.js`, `dlog-bruteforce.js`) using real `modmath.js` functions. Ready for `chapters.js` wiring, browser QA, and owner check.
