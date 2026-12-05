# BYS-OD-13: Fast-moving facts live in one dated data file

**Status:** decided · **Date:** 2026-12-05

## Context

The December 2026 quantum scare and the Bitcoin PQ proposals change weekly; the maths does not.

## Decision

- Ch 0 opens with "The December 2026 scare, decoded".
- Ch 13 has a dated "State of play" fed by `data/state-of-play.json`, with a source and an as-of date on every claim.
- The other chapters avoid dated claims.

## Consequences

An update is a one-file edit; the other chapters don't go stale.

## Rejected

- Weaving current events through every chapter (goes stale everywhere).
