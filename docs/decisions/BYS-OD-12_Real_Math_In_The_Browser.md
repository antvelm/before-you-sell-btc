# BYS-OD-12: Widgets run real, hand-written, tested maths in the browser

**Status:** decided · **Date:** 2026-12-05

## Context

Seeing a real key become a real address is more convincing than a mock-up.

## Decision

- Real BigInt secp256k1 key → address, sign/verify, with a "never use for real funds" warning.
- Toy RSA with small primes; a toy curve over GF(97).
- A state-vector quantum simulator (interference, Grover, Shor on 15 and 21).
- Lamport and Winternitz signatures, including the key-reuse failure; toy LWE.
- All maths is hand-written in `assets/js/lib/` for readability and tested against official vectors (see BYS-OD-19).

## Consequences

No crypto libraries to audit or update. The code is educational, not constant-time.

## Rejected

- Import noble-curves etc. (opaque to learners, adds dependencies).
- Fake/animated results (less convincing, can drift from reality).
