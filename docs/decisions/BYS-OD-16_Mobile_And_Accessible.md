# BYS-OD-16: Every page and widget works on phones and without a mouse

**Status:** decided · **Date:** 2026-12-05

## Context

Readers arriving from social media are mostly on phones.

## Decision

- Works from a 360 px width with no horizontal scroll; touch targets ≥ 44 px.
- Keyboard-only use; `prefers-reduced-motion` respected.
- Colour-blind-safe palettes; colour is never the only signal.

## Consequences

Each widget needs touch and keyboard handling.

## Rejected

- Desktop-first with a mobile fallback.
