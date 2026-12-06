# BYS-OD-22: A no-math version for everyone, beside the full course

**Status:** open · **Date:** 2026-12-06

## Context

The owner read the full course and reported that even with a gamedev math background it is hard to get through the lessons in
one short session, and that it is out of reach for regular people online. [BYS-OD-1](BYS-OD-1_Audience_Is_Curious_Developers.md)
targets curious developers, so the full course is right for its audience, but the people most affected by a "quantum breaks
Bitcoin" headline are mostly not developers.

## Decision

- Add a second, separate path: **"The no-math version"**, in `simple/`. It has an overview page plus 7 short parts
  (2–4 minutes each, about 20 minutes total) that tell the whole story: Bitcoin as a shared notebook → hashing as a blender →
  keys and signatures as a one-way machine → where locks are exposed → quantum computers (Shor, Grover) → post-quantum locks →
  the migration, the freeze debate and what a holder can do.
- **No formulas and no KaTeX.** Analogies (notebook, blender, frosted glass, paint, waves, haystack) and plain numbers in words.
  Four small widgets built for it: `simple-fingerprint`, `simple-guess-secret`, `simple-lock-check`, `simple-haystack`.
- Each part keeps the lesson anatomy of [BYS-OD-21](BYS-OD-21_Chapters_Split_Into_Short_Lessons.md) except the deep dive, which
  is replaced by a "📐 Want the real math?" box linking to the matching full chapters. One quiz question per part.
- `chapters.js` exports it as `SIMPLE` (progress key `simple`). `site.js` calls its lessons "parts", puts it first in the chapter
  menu, and hands over to Chapter 0 after part 7. The landing page offers both paths side by side, and every chapter overview
  offers the no-math version to readers who find it heavy.
- The full course is unchanged.

## Consequences

- Regular readers get the whole story in one sitting; developers keep the full depth.
- Facts appear in two places. The no-math version must follow `data/state-of-play.json` and Chapter 13 when they change
  ([BYS-25](../tasks/BYS-25_State_Of_Play_Upkeep.md)).
- `tools/check-links.js` checks `simple/` like a chapter.

## Rejected

- **Rewrite the full course in plain language.** It would lose the developer audience and the real math that is the point of
  [BYS-OD-12](BYS-OD-12_Real_Math_In_The_Browser.md).
- **Rely on the TL;DR boxes.** They summarise each chapter, but they assume the chapter's vocabulary and don't build the story
  from zero.
- **A plain-language toggle on every lesson.** About 50 lessons written twice, and the lessons' structure follows the math.
