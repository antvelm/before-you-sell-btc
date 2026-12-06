# BYS-11: Chapter 0: Why care? The December 2026 scare, decoded

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 0 "Why care? The December 2026 scare, decoded" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 3 short lessons (`chapters/00-why-care/index.html`, `01`–`03`)
- [x] Widgets: `scare-decoded.js`, `whats-broken.js`, `journey-map.js`; uses `data/state-of-play.json`
- [x] Library additions + tests, if needed (none needed; uses `chapters.js`, `site.js`, `data/state-of-play.json`)
- [x] Browser QA (desktop 1100 px + mobile 360/375 px, light & dark, keyboard)
- [x] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/00-why-care/` (overview + 3 lessons) and 3 widgets (`scare-decoded.js`, `whats-broken.js`, `journey-map.js`). All fast-moving facts and sources load from `data/state-of-play.json` with `asOf` date and confidence tags. Ready for owner check.
