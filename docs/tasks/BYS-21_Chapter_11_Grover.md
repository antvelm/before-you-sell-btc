# BYS-21: Chapter 11: Grover's algorithm

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 11 "Grover's algorithm" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 3 short lessons (`chapters/11-grover/index.html`, `01`–`03`)
- [x] Widgets: `grover-bars.js`, `grover-scaling.js`, `grover-mining.js`
- [x] Library additions + tests, if needed (existing `assets/js/lib/quantum.js` + `tests/quantum.test.js` covers `groverSearch`, `optimalGroverIterations`, `amplitudes`, `probabilities`, and gates)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/11-grover/` (overview + 3 lessons) and 3 interactive widgets (`grover-bars.js`, `grover-scaling.js`, `grover-mining.js`) backed by real `assets/js/lib/quantum.js`. Pending `chapters.js` wiring and browser QA.
