# Contributing

Thanks for helping! The most useful contributions, in order:

1. **Corrections.** Wrong math, wrong facts, outdated numbers, misleading simplifications.
   Use the "Spotted an error?" link at the bottom of any page, or open an issue directly.
   A source link makes a fix much faster.
2. **Clarity.** "I got lost at paragraph X" is a great issue.
3. **Updates to [`data/state-of-play.json`](data/state-of-play.json).** Every entry needs a primary
   source and an `asOf` date.
4. **New widgets or chapters.** Please open an issue first so we can agree on scope.

## Ground rules

- Read [AGENTS.md](AGENTS.md): no build step, no dependencies, relative links only, accessible widgets.
- Library code in `assets/js/lib/` needs tests in `tests/` against official vectors where they exist.
  Run `npm test` and `node tools/check-links.js` before opening a PR.
- Contested topics stay neutral: present each side's strongest case, cite it, don't pick a winner.
- By contributing you agree your code is licensed MIT and your text CC BY 4.0.
