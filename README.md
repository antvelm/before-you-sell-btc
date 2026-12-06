# Read This Before You Sell Your Bitcoin

**How the cryptography actually works, for people who don't have time to learn it.**

An interactive, from-scratch explainer: clock math → hashing → P vs NP → RSA → Diffie–Hellman →
elliptic curves → ECDSA & Schnorr → how Bitcoin works → quantum computing & P vs BQP → Shor →
Grover → post-quantum cryptography → how Bitcoin could migrate.

🌐 **Read it:** https://antvelm.net/before-you-sell-btc

New to all this, or allergic to formulas? Start with **[the no-math version](https://antvelm.net/before-you-sell-btc/simple/)**:
the whole story in 7 short parts (about 20 minutes) with blenders, padlocks and haystacks instead of equations.

Every chapter of the full course has three layers:

1. a **TL;DR** box (read only these and you still get the story),
2. the **main text** with interactive widgets (high-school algebra is enough),
3. collapsible **🔬 deep dives** for the theory-curious.

Not financial advice. This explains math, not markets.

## Status

| # | Chapter | Status |
|---|---------|--------|
| 1 | Clock math | ✅ pilot |
| 0, 2–14 | everything else | 🚧 in progress |

## Principles

- **No build step, no dependencies, no trackers.** Plain HTML/CSS/ES modules; KaTeX is vendored.
  Clone it and open it with any static server.
- **The code is part of the lesson.** The math in [`assets/js/lib/`](assets/js/lib/) (SHA-256,
  secp256k1, ECDSA, Schnorr, bech32, a quantum state-vector simulator, Lamport signatures, toy LWE)
  is written to be read, and is **tested against official test vectors** (NIST, RFC, BIP).
  It is *educational* code: not constant-time, not audited. **Never use it to secure real funds.**
- **Neutral on contested questions.** Where the Bitcoin community disagrees (e.g. freezing
  quantum-vulnerable coins), each side gets its best argument, with sources.
- **Dated, sourced current events.** Fast-moving facts live in [`data/state-of-play.json`](data/state-of-play.json)
  with an "as of" date and a source for each claim.

## Run locally

```sh
npm test          # unit tests (node:test, no dependencies), Node 20+
npm run serve     # http://localhost:8080/before-you-sell-btc/
```

## Contributing

Corrections are the most valuable contribution. Every page has a "Spotted an error?" link.
See [CONTRIBUTING.md](CONTRIBUTING.md) and the conventions in [AGENTS.md](AGENTS.md).
The spec, decisions and task board live in [`docs/`](docs/spec/01_Site.md).

## License

- Code (`assets/js/`, `tests/`, `tools/`, `.github/`): [MIT](LICENSE)
- Text, illustrations and other content: [CC BY 4.0](LICENSE-CONTENT). Reuse it for anything, including
  commercially, just credit "Read This Before You Sell Your Bitcoin by antvelm" with a link.
- Vendored KaTeX: MIT, see [`assets/vendor/katex/LICENSE`](assets/vendor/katex/LICENSE).
