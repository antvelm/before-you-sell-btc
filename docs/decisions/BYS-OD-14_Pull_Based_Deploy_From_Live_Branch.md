# BYS-OD-14: The server pulls a CI-gated `live` branch

**Status:** decided · **Date:** 2026-12-05

## Context

The site is hosted on the owner's Caddy server at `antvelm.net/before-you-sell-btc`, which already deploys other sites by pulling. The owner asked that failing tests block a deploy.

## Decision

- A GitHub Action runs a syntax check, `npm test` and the link check on every push to `main`.
- Only on green does it fast-forward branch `live`.
- A systemd timer on the server fetches `live` over https and publishes the repo root (dotfiles hidden).
- No server credentials live on GitHub; no deploy user exists on the server.

## Consequences

Push to `main` is safe; deploy takes about a minute after CI. Details in [02_Deploy](../spec/02_Deploy.md).

## Rejected

- GitHub Action rsync over SSH with a new deploy user (puts a key to the server on GitHub).
- Server pulls `main` directly (cannot be gated by tests).
- GitHub Pages (the owner prefers their own domain and hub).
