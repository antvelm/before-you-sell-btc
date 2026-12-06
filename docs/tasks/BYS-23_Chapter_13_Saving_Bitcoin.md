# BYS-23: Chapter 13: Saving Bitcoin: the state of play

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 13 "Saving Bitcoin: the state of play" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 4 short lessons (`chapters/13-saving-bitcoin/index.html`, `01`–`04`)
- [x] Widgets: `exposed-supply.js`, `bip-timeline.js`, `freeze-debate.js`, `exposure-window.js` (all load `data/state-of-play.json` with `asOf`, confidence tags, and primary source links)
- [x] Library additions + tests, if needed (none needed; uses `data/state-of-play.json` and pure-JS Erlang/exponential math)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/13-saving-bitcoin/` (overview + 4 lessons: `01-which-coins-are-exposed`, `02-the-upgrade-proposals`, `03-the-freeze-debate`, `04-what-you-can-actually-do`) and 4 widgets (`exposed-supply.js`, `bip-timeline.js`, `freeze-debate.js`, `exposure-window.js`). Strictly neutral on contested debates (BYS-OD-10) with explicit not-financial-advice callouts. All JS verified with `node --check` and links checked; ready for `chapters.js` wiring and owner check.
