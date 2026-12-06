# 01: Read This Before You Sell Your Bitcoin, the site

**Status:** living · **Date:** 2026-12-05 · **Decisions:** [BYS-OD-1](../decisions/BYS-OD-1_Audience_Is_Curious_Developers.md), [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md), [BYS-OD-3](../decisions/BYS-OD-3_Static_Site_No_Build_No_Dependencies.md), [BYS-OD-4](../decisions/BYS-OD-4_MIT_Code_CC_BY_Content.md), [BYS-OD-5](../decisions/BYS-OD-5_Title_Read_This_Before_You_Sell.md), [BYS-OD-6](../decisions/BYS-OD-6_English_Only_Translation_Friendly.md), [BYS-OD-7](../decisions/BYS-OD-7_Pilot_Chapter_First.md), [BYS-OD-8](../decisions/BYS-OD-8_No_Backend.md), [BYS-OD-9](../decisions/BYS-OD-9_Friendly_Cheeky_No_Profanity.md), [BYS-OD-10](../decisions/BYS-OD-10_Not_Advice_And_Neutral_On_Debates.md), [BYS-OD-11](../decisions/BYS-OD-11_Three_Reading_Layers.md), [BYS-OD-12](../decisions/BYS-OD-12_Real_Math_In_The_Browser.md), [BYS-OD-13](../decisions/BYS-OD-13_Current_Events_In_One_Dated_File.md), [BYS-OD-14](../decisions/BYS-OD-14_Pull_Based_Deploy_From_Live_Branch.md), [BYS-OD-15](../decisions/BYS-OD-15_Editorial_Style_And_Colour_Code.md), [BYS-OD-16](../decisions/BYS-OD-16_Mobile_And_Accessible.md), [BYS-OD-17](../decisions/BYS-OD-17_No_Analytics.md), [BYS-OD-18](../decisions/BYS-OD-18_Public_Corrections_Via_Issues.md), [BYS-OD-19](../decisions/BYS-OD-19_Official_Test_Vectors_Gate_Deploy.md), [BYS-OD-20](../decisions/BYS-OD-20_Credit_As_antvelm.md), [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md) (open), [BYS-OD-22](../decisions/BYS-OD-22_No_Math_Version_For_Everyone.md) (open)

Agreed 2026-12-05 in a design interview between the owner (antvelm) and Claude. Each row
summarises one decision record; the record is authoritative. Change a decision by writing a new one that supersedes it.

## Goal

A public, openly licensed series of interactive web pages that teaches someone with no crypto background:

- how the cryptography behind Bitcoin works, from basic math up
- what quantum computers can and cannot break (including **P vs NP** and **P vs BQP**, illustrated)
- how post-quantum algorithms work and compare
- how Bitcoin could migrate to them

The trigger was the December 2026 "quantum scare".

## Decisions

| Record | Topic | Summary |
|---|-------|----------|
| [BYS-OD-1](../decisions/BYS-OD-1_Audience_Is_Curious_Developers.md) | Audience | Curious developers and tech people with high-school algebra. They may have forgotten modular arithmetic and have no physics. Deep dives go up to student level. |
| [BYS-OD-2](../decisions/BYS-OD-2_Fifteen_Chapters_Bitcoin_Before_Quantum.md) | Curriculum | 15 chapters (0–14) in the order below, split into short lessons ([BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md)). Bitcoin basics come before quantum. |
| [BYS-OD-3](../decisions/BYS-OD-3_Static_Site_No_Build_No_Dependencies.md) | Tech | Static HTML/CSS/vanilla ES modules, **no build step, no runtime dependencies**. KaTeX vendored. Self-hosted on the owner's server (Caddy) at `antvelm.net/before-you-sell-btc`. |
| [BYS-OD-4](../decisions/BYS-OD-4_MIT_Code_CC_BY_Content.md) | License | Code **MIT**, content **CC BY 4.0**. |
| [BYS-OD-5](../decisions/BYS-OD-5_Title_Read_This_Before_You_Sell.md) | Name | Title **"Read This Before You Sell Your Bitcoin"**, subtitle "How the cryptography actually works, for people who don't have time to learn it". Slug/repo `antvelm/before-you-sell-btc`, public. |
| [BYS-OD-6](../decisions/BYS-OD-6_English_Only_Translation_Friendly.md) | Language | English only, translation-friendly structure. |
| [BYS-OD-7](../decisions/BYS-OD-7_Pilot_Chapter_First.md) | Delivery | Shared shell + **Chapter 1 pilot first**. The other chapters wait for the owner's sign-off on tone, depth and style. |
| [BYS-OD-8](../decisions/BYS-OD-8_No_Backend.md) | Backend | None. Progress lives in localStorage. Any live data is fetched client-side from public APIs. A caching backend only if needed later. |
| [BYS-OD-9](../decisions/BYS-OD-9_Friendly_Cheeky_No_Profanity.md) | Tone | Friendly, slightly cheeky expert who never talks down. **No profanity.** |
| [BYS-OD-10](../decisions/BYS-OD-10_Not_Advice_And_Neutral_On_Debates.md) | Stance | "Not financial advice" on the landing page and in Ch 13. Contested questions (freeze coins? how near is the threat?) get each side's best argument with sources, and no verdict. |
| [BYS-OD-11](../decisions/BYS-OD-11_Three_Reading_Layers.md) | Layers | Every chapter: **TL;DR box** (3 bullets + "what this means for your BTC") on the overview → short lessons with widgets → collapsible **🔬 Deep dives** → takeaway + 1–2 question check per lesson ([BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md)). Progress tracked locally, no accounts. |
| [BYS-OD-12](../decisions/BYS-OD-12_Real_Math_In_The_Browser.md) | Interactivity | Real BigInt secp256k1 key → address, sign/verify ("never use for real funds"); toy RSA and a toy curve over GF(97); a ~10–15 qubit state-vector simulator (interference, Grover, Shor on 15 and 21); Lamport signatures incl. the key-reuse failure. Hand-written, readable helpers tested against official vectors. |
| [BYS-OD-13](../decisions/BYS-OD-13_Current_Events_In_One_Dated_File.md) | Currency | Ch 0 opens with "The December 2026 scare, decoded". Ch 13 has a dated "State of play" backed by `data/state-of-play.json`, with a source and an as-of date on every claim. |
| [BYS-OD-14](../decisions/BYS-OD-14_Pull_Based_Deploy_From_Live_Branch.md) | Deploy | **Pull-based.** GitHub Action runs syntax check, `npm test` and the link check on push to `main`, and only on green fast-forwards the `live` branch. A systemd timer on the server pulls `live` about once a minute and publishes the repo root. No server credentials on GitHub. See [02_Deploy](02_Deploy.md). |
| [BYS-OD-15](../decisions/BYS-OD-15_Editorial_Style_And_Colour_Code.md) | Visual style | Editorial (distill.pub / Ciechanowski spirit), light and dark themes. Colour code: **classical = blue, quantum = purple, post-quantum = green, broken = red**. Hand-built SVG. |
| [BYS-OD-16](../decisions/BYS-OD-16_Mobile_And_Accessible.md) | A11y | Works on phones from 360 px, touch targets ≥44 px, keyboard-only, `prefers-reduced-motion`, colour-blind-safe, never colour alone. |
| [BYS-OD-17](../decisions/BYS-OD-17_No_Analytics.md) | Analytics | None. No trackers, no cookies. The server access log only (the hub counts visits to the bare URL). |
| [BYS-OD-18](../decisions/BYS-OD-18_Public_Corrections_Via_Issues.md) | Corrections | "Spotted an error? Open an issue" link in every footer (pre-filled with the chapter). `CONTRIBUTING.md`. |
| [BYS-OD-19](../decisions/BYS-OD-19_Official_Test_Vectors_Gate_Deploy.md) | Verification | `node:test` against NIST/RFC/BIP vectors; CI blocks deploy on failure. |
| [BYS-OD-20](../decisions/BYS-OD-20_Credit_As_antvelm.md) | Credit | "by antvelm", linked to GitHub. |
| [BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md) | Lessons *(open)* | Each chapter is an overview page (TL;DR + lesson list) plus 5–10-minute lessons, each with a "You now know" takeaway and a 1–2 question check. |
| [BYS-OD-22](../decisions/BYS-OD-22_No_Math_Version_For_Everyone.md) | No-math version *(open)* | A second path in `simple/` for everyone: 7 short parts, about 20 minutes, no formulas, analogies and 4 small widgets. Offered first on the landing page; the full course is unchanged. |

## Chapters

Each chapter is an overview page plus 5-10-minute lessons ([BYS-OD-21](../decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md)).

| # | Slug | Title | Track | Key widgets (planned) |
|---|------|-------|-------|-----------------------|
| 0 | 00-why-care | Why care? The December 2026 scare, decoded | intro | journey map, "what's actually broken" table |
| 1 | 01-clock-math | Clock math | classical | mod clock, square-and-multiply race, Euclid stepper, mod-n table |
| 2 | 02-hashing | One-way functions & hashing | classical | SHA-256 avalanche, round-by-round trace, preimage brute force |
| 3 | 03-hard-problems | Hard problems & P vs NP | classical | find vs verify (subset sum / factoring), complexity-class map, growth curves |
| 4 | 04-rsa | Public-key crypto & RSA | classical | toy RSA builder, encrypt/sign, factor-to-break |
| 5 | 05-diffie-hellman | Diffie–Hellman & the discrete log | classical | paint-mixing analogy, mod-p DH, discrete-log brute force |
| 6 | 06-elliptic-curves | Elliptic curves | classical | real curve point addition, GF(97) dot cloud, scalar-mult hopping |
| 7 | 07-signatures | Digital signatures: ECDSA & Schnorr | classical | sign/verify, nonce-reuse key recovery (PS3 bug), Schnorr aggregation idea |
| 8 | 08-how-bitcoin-works | How Bitcoin actually works | classical | key → address pipeline (P2PKH/P2WPKH/P2TR), UTXO/tx anatomy, Merkle tree, proof-of-work toy miner, "where is each crypto used" map |
| 9 | 09-quantum-computing | Quantum computing for skeptics & P vs BQP | quantum | qubit/Bloch intuition, interference (Mach–Zehnder), circuit sandbox, P/NP/BQP map |
| 10 | 10-shor | Shor's algorithm | quantum | period finding on 15/21, QFT spikes, continued fractions, why ECDLP falls too |
| 11 | 11-grover | Grover's algorithm | quantum | amplitude amplification bars, √N vs N, what it means for SHA-256 & mining |
| 12 | 12-post-quantum | Post-quantum cryptography | pq | 2-D lattice good/bad basis, toy LWE with noise, Lamport/Winternitz, size/speed comparison table |
| 13 | 13-saving-bitcoin | Saving Bitcoin: the state of play | pq | exposed-supply breakdown, short vs long exposure, proposal timeline (BIP-360/361, SHRINCS), the freeze debate (both sides) |
| 14 | 14-glossary | Glossary & further reading | intro | searchable glossary |

## Non-goals

- Price predictions or trading advice.
- Production-grade crypto. The library code is educational, not constant-time and not audited.
- Recreating any existing course's look or text.

## Tasks

In build order. Statuses live on each task file.

**Phase 1: foundation and pilot.** The shell and libraries come first so the pilot can be judged as the real thing; nothing else is written until the owner signs off ([BYS-OD-7](../decisions/BYS-OD-7_Pilot_Chapter_First.md)).

- [BYS-1](../tasks/BYS-1_Repo_Skeleton_And_Licenses.md) Repo skeleton and licences
- [BYS-2](../tasks/BYS-2_Site_Shell.md) Shared site shell and landing page
- [BYS-3](../tasks/BYS-3_CI_And_Live_Branch_Deploy.md) CI gate and pull-based deploy
- [BYS-4](../tasks/BYS-4_Quantum_And_PQ_Library.md) Quantum, Lamport and lattice libraries
- [BYS-5](../tasks/BYS-5_Classical_Crypto_Library.md) Classical crypto library
- [BYS-6](../tasks/BYS-6_Chapter_01_Clock_Math_Pilot.md) Chapter 1 "Clock math" pilot
- [BYS-7](../tasks/BYS-7_Pilot_Browser_QA.md) Browser QA of the pilot
- [BYS-8](../tasks/BYS-8_Publish_Repo_And_First_Deploy.md) Publish the repo and the first deploy
- [BYS-9](../tasks/BYS-9_Owner_Review_Of_Pilot.md) Owner review of the pilot
- [BYS-10](../tasks/BYS-10_List_In_Artifact_Hub.md) List the site in the antvelm.net artifact hub

**Phase 2: the classical half.** Chapter 0 goes first because it frames everything; then the chapters in reading order, since each one builds on the last.

- [BYS-11](../tasks/BYS-11_Chapter_00_Why_Care.md) Chapter 0: Why care? The December 2026 scare, decoded
- [BYS-12](../tasks/BYS-12_Chapter_02_Hashing.md) Chapter 2: One-way functions & hashing
- [BYS-13](../tasks/BYS-13_Chapter_03_Hard_Problems_P_vs_NP.md) Chapter 3: Hard problems & P vs NP
- [BYS-14](../tasks/BYS-14_Chapter_04_RSA.md) Chapter 4: Public-key crypto & RSA
- [BYS-15](../tasks/BYS-15_Chapter_05_Diffie_Hellman.md) Chapter 5: Diffie–Hellman & the discrete log
- [BYS-16](../tasks/BYS-16_Chapter_06_Elliptic_Curves.md) Chapter 6: Elliptic curves
- [BYS-17](../tasks/BYS-17_Chapter_07_Signatures.md) Chapter 7: Digital signatures: ECDSA & Schnorr
- [BYS-18](../tasks/BYS-18_Chapter_08_How_Bitcoin_Works.md) Chapter 8: How Bitcoin actually works

**Phase 3: quantum and post-quantum.**

- [BYS-19](../tasks/BYS-19_Chapter_09_Quantum_Computing_P_vs_BQP.md) Chapter 9: Quantum computing for skeptics & P vs BQP
- [BYS-20](../tasks/BYS-20_Chapter_10_Shor.md) Chapter 10: Shor's algorithm
- [BYS-21](../tasks/BYS-21_Chapter_11_Grover.md) Chapter 11: Grover's algorithm
- [BYS-22](../tasks/BYS-22_Chapter_12_Post_Quantum.md) Chapter 12: Post-quantum cryptography
- [BYS-23](../tasks/BYS-23_Chapter_13_Saving_Bitcoin.md) Chapter 13: Saving Bitcoin: the state of play
- [BYS-24](../tasks/BYS-24_Chapter_14_Glossary.md) Chapter 14: Glossary & further reading

**Ongoing.**

- [BYS-25](../tasks/BYS-25_State_Of_Play_Upkeep.md) Keep the state of play current

**Phase 4: readers without the math.**

- [BYS-26](../tasks/BYS-26_No_Math_Version.md) The no-math version

## Research

- [01_Quantum_Threat_Briefing_2026-12](../assessments/01_Quantum_Threat_Briefing_2026-12.md): the state of the quantum threat and of Bitcoin's PQ proposals as of 2026-12-05.
