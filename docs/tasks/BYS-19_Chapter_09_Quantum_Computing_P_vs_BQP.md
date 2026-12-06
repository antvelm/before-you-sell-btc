# BYS-19: Chapter 9: Quantum computing for skeptics & P vs BQP

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 9 "Quantum computing for skeptics & P vs BQP" is published following the pilot's pattern.

## Done when

- Chapter overview (TL;DR + `#lesson-list`) and short lessons (each with deep dive, takeaway, and 1–2 question quiz) follow [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + short lessons text
- [x] Widgets: interference; circuit sandbox; P/NP/BQP map (plus single-qubit Bloch explorer)
- [x] Library additions + tests, if needed (reuses existing `assets/js/lib/quantum.js`)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Authored chapter overview (`chapters/09-quantum-computing/index.html`), 4 short lessons (`01-qubits-without-mysticism.html`, `02-interference-is-the-trick.html`, `03-entanglement-and-circuits.html`, `04-p-np-and-bqp.html`), and 4 interactive widgets (`qubit-bloch.js`, `mach-zehnder.js`, `circuit-sandbox.js`, `p-np-bqp-map.js`) backed by `assets/js/lib/quantum.js`. All widget modules pass `node --check`. Ready for `chapters.js` wiring and browser QA.
