# BYS-8: Publish the repo and the first deploy

**Status:** check · **Decision:** [BYS-OD-5](../decisions/BYS-OD-5_Title_Read_This_Before_You_Sell.md) · **Needs:** BYS-3, BYS-7

## Goal

The public repo exists and the pilot is live at antvelm.net/before-you-sell-btc (unlisted in the hub).

## Done when

- `github.com/antvelm/before-you-sell-btc` is public with description and topics.
- The first CI run is green and the site serves the pilot.

## Checklist

- [x] `gh repo create antvelm/before-you-sell-btc --public`
- [x] Push `main`
- [x] Watch CI; confirm `live` moved
- [x] Open the live URL and spot-check

## Notes

- 2026-12-05: Repo created public with description, homepage and topics; `main` pushed; CI green; live at https://antvelm.net/before-you-sell-btc/ (hub entry still unlisted).
