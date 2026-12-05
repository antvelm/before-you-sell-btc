# BYS-OD-7: Build the shell and Chapter 1 as a pilot before the rest

**Status:** decided · **Date:** 2026-12-05

## Context

Tone, depth and visual style are easier to fix on one chapter than on fifteen.

## Decision

- Build the shared shell, the landing page and Chapter 1 "Clock math" first.
- Other chapters start only after the owner signs off on the pilot.

## Consequences

Libraries for later chapters may be built in parallel, because they don't depend on style.

## Rejected

- Write all chapters at once (an expensive rewrite if the style is wrong).
