# BYS-26: The no-math version

**Status:** check · **Decision:** [BYS-OD-22](../decisions/BYS-OD-22_No_Math_Version_For_Everyone.md)

## Goal

A reader with no math or crypto background can understand Bitcoin's cryptography, the quantum threat and the post-quantum fix
in about 20 minutes.

## Done when

- `simple/` has an overview and 7 parts, each with a takeaway and a quiz, and no formulas.
- The landing page offers the no-math version first, and chapter overviews point to it.
- Its widgets work with keyboard and touch and never rely on colour alone.
- `npm test` and `tools/check-links.js` pass.

## Checklist

- [x] `SIMPLE` in `chapters.js`; `site.js` handles parts, nav, progress and the landing card
- [x] `assets/js/lib/plain-numbers.js` (numbers and durations in words) with tests
- [x] Widgets: `simple-fingerprint`, `simple-guess-secret`, `simple-lock-check`, `simple-haystack`
- [x] Overview and parts 1–7
- [x] Landing page: two paths; chapter overviews: "Too much math?" pointer
- [x] `tools/check-links.js` covers `simple/`
- [x] Browser check (Chromium, 1200 px and 360 px): no console errors, no horizontal overflow, widgets and quizzes work
- [ ] Owner reads it and judges tone and depth

## Notes

- 2026-12-06: built by Claude after the owner said the full course is too hard for a short session and for regular readers.
  Facts follow `data/state-of-play.json` as of 2026-12-05 (exposed supply 6–7M BTC, ~1.2–1.45K logical qubits, 15-bit record,
  signature sizes from the NIST standards and the SHRINCS draft).
