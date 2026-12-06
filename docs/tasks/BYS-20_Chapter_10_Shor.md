# BYS-20: Chapter 10: Shor's algorithm

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 10 "Shor's algorithm" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + short lessons text
- [x] Widgets: period finding on 15/21; QFT spikes; continued fractions; ECDLP
- [x] Library additions + tests, if needed (reuses existing `assets/js/lib/quantum.js`)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Authored chapter overview (`chapters/10-shor/index.html`), 3 short lessons (`01-factoring-as-period-finding.html`, `02-qft-and-factoring-15-21.html`, `03-why-elliptic-curves-fall-too.html`), and 3 interactive widgets (`shor-period.js`, `shor-factor-live.js`, `shor-ecdlp.js`) backed by `assets/js/lib/quantum.js` and `data/state-of-play.json`. All widget modules pass `node --check`. Ready for `chapters.js` wiring and browser QA.
