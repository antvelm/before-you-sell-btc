# BYS-13: Chapter 3: Hard problems & P vs NP

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 3 "Hard problems & P vs NP" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 3 short lessons (`chapters/03-hard-problems/index.html`, `01`–`03`)
- [x] Widgets: `find-vs-verify.js`, `complexity-map.js`, `growth-curves.js`
- [x] Library additions + tests, if needed (uses existing vector-tested `assets/js/lib/modmath.js`)
- [ ] Browser QA (pending integration)
- [ ] Mark `ready` in `assets/js/chapters.js` (to be wired by coordinator)

## Notes

- 2026-12-06: Built `chapters/03-hard-problems/` (overview + 3 lessons: `01-easy-to-check`, `02-p-and-np`, `03-exponential-walls`) and 3 widgets (`find-vs-verify.js`, `complexity-map.js`, `growth-curves.js`). Ready for coordinator wiring (`chapters.js`), browser QA, and owner check.
