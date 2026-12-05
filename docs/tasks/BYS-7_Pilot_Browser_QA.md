# BYS-7: Browser QA of the pilot

**Status:** check · **Decision:** [BYS-OD-16](../decisions/BYS-OD-16_Mobile_And_Accessible.md) · **Needs:** BYS-2, BYS-6

## Goal

The pilot is checked in a real browser before the owner reviews it.

## Done when

- No console errors; KaTeX renders; all widgets work.
- Checked at desktop width and at 375 px, light and dark, keyboard only.

## Checklist

- [x] Desktop light/dark
- [x] 375 px width, no horizontal scroll
- [x] Keyboard-only pass
- [x] Quiz and progress persist across reload
- [x] Fix what was found

## Notes

- 2026-12-05: Done by the Chapter 1 sub-agent: headless Chrome (CDP) on all 6 pages at 375 and 1100 px, light and dark, reduced motion on and off, keyboard-only path, quiz persistence; 0 console messages, 0 KaTeX errors. Fixed: Euclid pattern scale, label overflow, clock ring overlap, phone-overflowing formulas, 44 px preset buttons. The orchestrator also checked the rendered DOM and the landing page in headless Chrome.
- Not verified: a real screen reader or a real touch device.
