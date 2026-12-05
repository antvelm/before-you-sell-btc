# BYS-4: Quantum, Lamport and lattice libraries

**Status:** check · **Decision:** [BYS-OD-12](../decisions/BYS-OD-12_Real_Math_In_The_Browser.md) · **Needs:** nothing

## Goal

Chapters 9–12 have a tested state-vector simulator, hash-based signatures and toy lattice crypto to build widgets on.

## Done when

- `node --test tests/quantum.test.js tests/lamport.test.js tests/lattice.test.js` passes.
- `shorFactor(15)` → 3·5 and `shorFactor(21)` → 3·7 in well under 2 s.

## Checklist

- [x] `assets/js/lib/quantum.js` (little-endian qubit order, Grover, QFT, Shor)
- [x] `assets/js/lib/lamport.js` (Lamport, forgery-on-reuse demo, Winternitz)
- [x] `assets/js/lib/lattice.js` (2-D lattices, Gauss reduction, Babai, toy LWE)
- [x] Tests: 43 passing

## Notes

- 2026-12-05: Built by a sub-agent. 43 tests pass in about 1.7 s; shorFactor(21) simulates 15 qubits in about 21 ms.
- 2026-12-05: A forgery from only two Lamport signatures needs about 2^128 tries, so the demo shows the revealed secrets; a 10-signature reuse test finds a real forgery.
