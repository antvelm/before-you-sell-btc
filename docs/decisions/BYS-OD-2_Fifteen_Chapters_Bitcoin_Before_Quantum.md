# BYS-OD-2: Fifteen chapters, Bitcoin basics before quantum

**Status:** decided · **Date:** 2026-12-05

## Context

The journey runs from basic maths to post-quantum Bitcoin. The order decides whether the quantum threat lands on something the reader already understands.

## Decision

- Chapters 0–14 as listed in [01_Site](../spec/01_Site.md), one page each.
- Bitcoin basics (Ch 8) come before quantum computing (Ch 9).
- P vs NP lives in Ch 3, P vs BQP in Ch 9, both illustrated.

## Consequences

Each quantum chapter can point back at a concrete Bitcoin mechanism. Fifteen pages is a lot of writing; the pilot (BYS-OD-7) de-risks it.

## Rejected

- Quantum first, then Bitcoin (the threat would land on nothing).
- Fewer, longer pages (worse on phones, harder to resume).
