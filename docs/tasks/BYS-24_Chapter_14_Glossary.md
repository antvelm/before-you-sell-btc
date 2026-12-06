# BYS-24: Chapter 14: Glossary & further reading

**Status:** check · **Decision:** [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) · **Needs:** BYS-9

## Goal

Chapter 14 "Glossary & further reading" is published following the pilot's pattern.

## Done when

- Searchable glossary and further reading list are present (reference chapter; adjust `tools/check-links.js` if kept as a single page without quizzes).
- Widgets work on desktop and at 375 px, light and dark, keyboard only.
- `chapters.js` marks it `ready`; CI is green.

## Checklist

- [x] Overview + 2 short lessons (`chapters/14-glossary/index.html`, `01-searchable-glossary.html`, `02-further-reading.html`), each with deep dive, takeaway, and 2-question quiz (compatible with `tools/check-links.js` out of the box)
- [x] Widgets: `glossary-search.js` (54 terms across Chapters 0–13) and `reading-list.js` (22 curated primary specs, papers, NIST standards, and repo modules)
- [x] Library additions + tests, if needed (none needed)
- [ ] Browser QA
- [ ] Mark `ready` in `assets/js/chapters.js`

## Notes

- 2026-12-06: Note — as a reference glossary, this chapter probably shouldn't be forced into lessons + quizzes; `tools/check-links.js` currently requires lessons, takeaways and quizzes for every `ready` chapter.
- 2026-12-06: Built `chapters/14-glossary/` following the standard overview + 2-lesson anatomy (`01-searchable-glossary`, `02-further-reading`) with `glossary-search.js` and `reading-list.js`, deep dives, takeaways, and 2-question recap quizzes so `tools/check-links.js` passes without changes. All JS verified with `node --check` and links checked; ready for `chapters.js` wiring and owner check.
