# BYS-12: Chapter 2: One-way functions & hashing

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 2 "One-way functions & hashing" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 4 short lessons (`chapters/02-hashing/index.html`, `01`–`04`)
- [x] Widgets: `hash-avalanche.js`, `sha256-rounds.js`, `preimage-race.js`, `bitcoin-hashes.js`
- [x] Library additions + tests, if needed (existing `assets/js/lib/hash.js` + `tests/hash.test.js` covers SHA-256, `sha256Trace`, `sha256d`, RIPEMD-160, HASH160, HMAC, tagged hashes)
- [x] Browser QA (desktop 1100 px + mobile 360/375 px, light & dark, keyboard)
- [x] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Built `chapters/02-hashing/` (overview + 4 lessons) and 4 widgets (`hash-avalanche.js`, `sha256-rounds.js`, `preimage-race.js`, `bitcoin-hashes.js`) backed by real, vector-tested `assets/js/lib/hash.js`. Ready for owner check.
