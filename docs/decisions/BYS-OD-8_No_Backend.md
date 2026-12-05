# BYS-OD-8: There is no backend

**Status:** decided · **Date:** 2026-12-05

## Context

The owner offered server-side code. Every planned widget runs in the browser.

## Decision

- No server code, accounts, comments or AI chat.
- Progress and quiz state live in `localStorage`.
- Live numbers, if any, are fetched client-side from public APIs.

## Consequences

Less maintenance and attack surface (fitting for a security explainer). A caching backend can be added later if live data matters.

## Rejected

- Caching backend for state-of-play data (premature).
- Accounts/comments/AI tutor (cost, spam, GDPR).
