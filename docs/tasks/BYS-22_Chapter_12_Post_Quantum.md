# BYS-22: Chapter 12: Post-quantum cryptography

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 12 "Post-quantum cryptography" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 4 short lessons (`chapters/12-post-quantum/index.html`, `01`–`04`)
- [x] Widgets: `lattice-basis.js`, `lwe-noise.js`, `lamport-demo.js`, `pq-size-compare.js`
- [x] Library additions + tests, if needed (existing `assets/js/lib/lattice.js`, `assets/js/lib/lamport.js`, `assets/js/lib/bytes.js` + tests cover all functions)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/12-post-quantum/` (overview + 4 lessons) and 4 interactive widgets (`lattice-basis.js`, `lwe-noise.js`, `lamport-demo.js`, `pq-size-compare.js`) backed by real `assets/js/lib/lattice.js` and `assets/js/lib/lamport.js`. Pending `chapters.js` wiring and browser QA.
