# BYS-14: Chapter 4: Public-key crypto & RSA

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 4 "Public-key crypto & RSA" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 3 short lessons (`chapters/04-rsa/index.html`, `01`–`03`)
- [x] Widgets: `rsa-builder.js`, `rsa-encrypt-sign.js`, `rsa-factor-break.js`
- [x] Library additions + tests, if needed (uses existing vector-tested `assets/js/lib/rsa.js` and `assets/js/lib/modmath.js`)
- [ ] Browser QA (pending integration)
- [ ] Mark `ready` in `assets/js/chapters.js` (to be wired by coordinator)

## Notes

- 2026-12-06: Built `chapters/04-rsa/` (overview + 3 lessons: `01-public-key-idea`, `02-building-rsa`, `03-breaking-rsa`) and 3 widgets (`rsa-builder.js`, `rsa-encrypt-sign.js`, `rsa-factor-break.js`) backed by real `assets/js/lib/rsa.js` and `modmath.js`. Ready for coordinator wiring (`chapters.js`), browser QA, and owner check.
