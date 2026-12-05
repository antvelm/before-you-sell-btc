# BYS-3: CI gate and pull-based deploy

**Status:** active · **Decision:** [BYS-OD-14](../decisions/BYS-OD-14_Pull_Based_Deploy_From_Live_Branch.md) · **Needs:** BYS-1

## Goal

Pushing to `main` deploys to antvelm.net within minutes, and only if the tests pass.

## Done when

- A red CI run does not move `live`.
- A green run fast-forwards `live`, and the site at https://antvelm.net/before-you-sell-btc/ shows the commit.

## Checklist

- [x] `.github/workflows/ci.yml`: node --check, npm test, link check, promote to `live`
- [x] `tools/check-links.js`
- [x] Server timer follows `live` (done by the server agent)
- [ ] First green run on GitHub
- [ ] First deploy confirmed live

## Notes

- 2026-12-05: The server-side sync timer was set up by the Contabo server agent; it waits quietly until `live` exists.
