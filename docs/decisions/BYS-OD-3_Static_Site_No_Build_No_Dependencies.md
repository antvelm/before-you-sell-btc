# BYS-OD-3: The site is static HTML, CSS and ES modules with no build step

**Status:** decided · **Date:** 2026-12-05

## Context

The owner offered full server and client code on their own server. Long-lived teaching material rots when its toolchain does.

## Decision

- Plain HTML/CSS/vanilla ES modules; no bundler, no npm runtime dependencies.
- KaTeX is vendored under `assets/vendor/katex/`; no CDN.
- All links and imports are relative (the site is served under a sub-path).

## Consequences

Anyone can contribute with a text editor; view-source works as a learning tool. Shared layout lives in `site.js`, not templates, so the header and footer need JavaScript.

## Rejected

- Astro/Vite + MDX (needs a toolchain to contribute).
- Jupyter/Observable notebooks (wrong medium for a public explainer).
