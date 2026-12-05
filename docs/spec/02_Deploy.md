# 02: Deploy

**Status:** living · **Date:** 2026-12-05 · **Decisions:** [BYS-OD-14](../decisions/BYS-OD-14_Pull_Based_Deploy_From_Live_Branch.md), [BYS-OD-19](../decisions/BYS-OD-19_Official_Test_Vectors_Gate_Deploy.md)

```
push to main ──► GitHub Action (.github/workflows/ci.yml)
                   ├─ node --check on every JS file
                   ├─ npm test            (official test vectors)
                   ├─ node tools/check-links.js
                   └─ on green: fast-forward branch `live`
server (antvelm.net): before-you-sell-btc-sync.timer, about every minute
                   └─ fetch `live` over https ─► publish repo root ─► https://antvelm.net/before-you-sell-btc/
```

- **The server holds no secrets for GitHub, and GitHub holds no access to the server.** The repo is public and the server pulls it.
- What gets served: the repo root (or `site/` if that folder ever exists). Dotfiles are never served.
- Caddy strips the `/before-you-sell-btc` prefix (`handle_path`). **Use relative links only.** `tools/check-links.js` fails CI on root-absolute links. The one exception is the `/artifacts` hub back-link.
- Response headers: `Cache-Control: no-cache`, HSTS, `nosniff`, `X-Frame-Options: DENY` (the site can't be iframed). No CSP. Hub convention: no CDN dependencies.
- The bare `https://antvelm.net/before-you-sell-btc` (no slash) is the artifact hub's entry. It counts the view and redirects to `/before-you-sell-btc/`. **Share that URL.**
- Hub listing: the entry is unlisted until the owner signs off on the pilot. Description to use: "An interactive, from-scratch explainer of the cryptography behind Bitcoin, what quantum computers could break, and how post-quantum signatures could fix it: play with clock math, RSA, elliptic curves, and a tiny quantum simulator." Emoji ₿.
- Troubleshooting on the server: `journalctl -u before-you-sell-btc-sync`. The deployed commit is in `/var/lib/before-you-sell-btc/deployed`. Server-side notes: `/var/www/artifacts/Before You Sell BTC/README.md` in the private `antvelm/server` repo.

## Local preview

```sh
npm run serve   # http://localhost:8080/before-you-sell-btc/ (same sub-path as production)
```
