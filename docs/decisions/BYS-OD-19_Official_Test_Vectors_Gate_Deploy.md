# BYS-OD-19: Maths is tested against official vectors and gates deploy

**Status:** decided · **Date:** 2026-12-05

## Context

A wrong number in a cryptography explainer would be embarrassing.

## Decision

- Library code in `assets/js/lib/` is tested with `node:test` against NIST, RFC and BIP vectors where they exist.
- CI runs the tests on every push; a failure blocks deploy (BYS-OD-14).

## Consequences

No test dependencies. Writing the vectors in takes time up front.

## Rejected

- Manual checking only.
