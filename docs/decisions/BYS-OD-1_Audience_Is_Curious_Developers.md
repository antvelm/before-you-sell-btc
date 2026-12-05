# BYS-OD-1: Readers are curious developers with high-school algebra

**Status:** decided · **Date:** 2026-12-05

## Context

The owner wants to understand how Bitcoin's cryptography works and wants others to learn it too. Depth has to be pitched at someone.

## Decision

- Main text assumes high-school algebra and the ability to read a little JavaScript; no group theory, no physics.
- Optional deep dives go up to undergraduate level (proofs, complexity classes, Fourier transforms).

## Consequences

Formulas always come with a concrete number and a widget. Deep dives can be rigorous without scaring off the main reader.

## Rejected

- Total beginners with no formulas (too shallow to explain *why* Shor breaks ECDSA).
- CS/maths students (loses the owner's own target reader).
