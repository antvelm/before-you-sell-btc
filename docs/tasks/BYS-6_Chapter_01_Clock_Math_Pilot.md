# BYS-6: Chapter 1 "Clock math" pilot

**Status:** check · **Decision:** [BYS-OD-7](../decisions/BYS-OD-7_Pilot_Chapter_First.md) · **Needs:** BYS-2

## Goal

A reader learns modular arithmetic, gcd, inverses and fast exponentiation, and sees that Bitcoin is this arithmetic on a 2^256 clock.

## Done when

- The page has a TL;DR, main text, ≥3 deep dives and a 3-question quiz.
- Four widgets work: mod clock, square-and-multiply race, Euclid stepper, mod-n table.

## Checklist

- [x] `chapters/01-clock-math.html` (single-page first draft)
- [x] Split into overview + 5 lessons ([BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md))
- [x] `assets/js/widgets/clock-mod.js`
- [x] `assets/js/widgets/square-multiply.js`
- [x] `assets/js/widgets/euclid.js`
- [x] `assets/js/widgets/mod-table.js`

## Notes

- 2026-12-05: Single-page draft and 4 widgets written by a sub-agent. QA was done in Chrome and headless Chrome: light/dark, 360/375/1100 px, reduced motion, keyboard on the table, 0 console errors, 210 KaTeX formulas with 0 errors.
- 2026-12-05: The owner asked for short lessons instead of one long page. The shell now supports lessons. The sub-agent split the page into `chapters/01-clock-math/index.html` + 5 lessons (950–1,500 words each, 2 quiz questions each, 10 questions in total) and re-ran QA on all 6 pages (headless Chrome via CDP, 375 and 1100 px, light and dark, keyboard path, quiz persistence across reloads).
- Known minor issues: the mod table's numbers are tiny at n ≥ 24 on 360 px; the table is an SVG with role="img", not an ARIA grid; no real screen-reader or touch-device test yet.
- 2026-12-05: **To try:** read the overview and lessons 1–5 on your phone and desktop; check that the tone, depth and length per lesson feel right, and that the widgets make sense without the text around them.
- Open minor issues: the groups table on lesson 5 scrolls 10 px inside its wrapper at 375 px.
- 2026-12-05: Euclid widget: added a magnified close-up panel that appears when the strip being cut is tiny in the full drawing (e.g. ×7.3 on the final 147 × 21 strip for 1071 & 462), labelling every square. Checked by screenshot at 800 px light and 375 px dark.
- 2026-12-06: Fixed the remaining pilot issues: rebuilt `mod-table.js` as a semantic `<table role="grid">` with sticky row/column headers so numbers stay legible up to n = 30 on 360 px; updated `clock-mod.js` to draw the default pattern on load, added one-tap presets and fixed `One step` restart + `4 · 3` wording in Lesson 1; fixed the composite-modulus loop limit in `square-multiply.js`; tightened mobile table padding in `site.css` so Lesson 5's groups table no longer overflows at 375 px.
