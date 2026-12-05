# BYS-OD-21: Chapters are split into short lessons

**Status:** open · **Date:** 2026-12-05

## Context

The Chapter 1 pilot came out as one long page with 4 widgets and 4 deep dives. The owner pointed out that one big page gives no sense of progress: a reader should be able to finish "1 of 5" and already know something.

## Decision

- Each chapter is a folder `chapters/<NN-slug>/`.
- `index.html` is the chapter overview: the chapter TL;DR, a short intro, the lesson list with ✓ progress, and a "Start / Continue with lesson K" button. It has no quiz.
- Each lesson is `chapters/<NN-slug>/<KK-slug>.html` with `<body data-chapter="N" data-lesson="K">`. It takes about 5–10 minutes and holds, in order:
  - the title
  - the main text and widget(s)
  - its deep dive(s)
  - a "You now know" takeaway (`section.takeaway`)
  - a 1–2 question check
- `site.js` injects the "Chapter N · Lesson K of M" kicker, the lesson dots and the prev/next-lesson navigation. The last lesson links to the next chapter.
- A lesson is done when its check is all correct. The landing page shows "K/M lessons" and a progress bar per chapter. Progress stays in `localStorage` only.
- `chapters.js` lists each chapter's lessons. `tools/check-links.js` fails CI if a ready chapter is missing its overview, a lesson file, a takeaway or a quiz.

## Consequences

- Readers get visible progress and natural stopping points.
- Quizzes become smaller and more frequent.
- About 60–70 pages in total instead of 15.
- Supersedes the per-chapter "3-question self-check" part of [BYS-OD-11](BYS-OD-11_Three_Reading_Layers.md) once decided. The TL;DR and deep-dive layers stay.

## Rejected

- **One long page with a sticky table of contents and section ticks.** Progress is less tangible, and the page is heavy on phones.
- **Separate lesson pages without a chapter overview.** That loses the TL;DR layer for readers in a hurry.
