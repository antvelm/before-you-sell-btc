# BYS-2: Shared site shell and landing page

**Status:** check · **Decision:** [BYS-OD-3](../decisions/BYS-OD-3_Static_Site_No_Build_No_Dependencies.md) · **Needs:** BYS-1

## Goal

Every page gets the same header, theme toggle, KaTeX, widget mounting, quiz, progress and footer from one script.

## Done when

- The landing page lists all 15 chapters with track colours; only `ready` chapters link.
- The theme toggle persists; no flash of the wrong theme.
- The footer shows prev/next, a pre-filled "open an issue" link and the licence line.
- Works under `/before-you-sell-btc/` (`npm run serve`).

## Checklist

- [x] `assets/css/site.css`
- [x] `assets/js/site.js`, `assets/js/theme-init.js`, `assets/js/chapters.js`
- [x] `index.html` landing page
- [x] Vendored KaTeX 0.16.47 in `assets/vendor/katex/`
- [x] `tools/serve.js` dev server with production sub-path
- [x] Hub back-link `.af-back` shown on antvelm.net only

## Notes

- 2026-12-05: Built by Claude. Browser QA is part of BYS-7.
