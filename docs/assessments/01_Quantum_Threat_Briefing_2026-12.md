# 01: Quantum threat to Bitcoin: briefing, December 2026

**Status:** research · **Date:** 2026-12-05 · **Feeds:** `data/state-of-play.json`, Chapters 0 and 13

This briefing comes from a research pass on 2026-12-05.

**How sources were checked.** Pages marked *primary* were read at the source: BIPs, arXiv abstracts, Delving Bitcoin, CIRG, CISA, Glassnode, NIST. Items marked **[secondary]** come only from news or vendor coverage, and **[unverified]** items could not be confirmed. Verify both kinds before a chapter cites them as fact ([BYS-25](../tasks/BYS-25_State_Of_Play_Upkeep.md)).

## 1. What caused the December 2026 "Bitcoin quantum fears"

### Anthropic lattice papers (2026-11-30)

- **Result.** A quantum algorithm that runs in quasi-polynomial time against Module-LWE/SIS with small module rank, and against NTRU key recovery, on power-of-two cyclotomic rings. Lean 4 proofs are included.
- **Expert assessment.**
  - CIRG calls it "galactic": it needs far more computation than the best known attacks.
  - It is quantum-only. There is no classical speed-up, and unstructured lattices are not affected.
  - It does not apply directly to ML-KEM or ML-DSA, which fix n = 256 and scale security through the rank k. PQShield estimates more than 2^1000 operations against them.
  - It is unrelated to secp256k1. Its relevance to Bitcoin is that it shakes confidence in the lattice-based post-quantum candidates (ML-DSA, and Falcon, which is NTRU-based).
- **Sources.**
  - https://cirg.org/statements/1/
  - https://pqshield.com/publications/did-anthropic-break-pqc-no-far-from-it-and-here-is-why/
  - Papers: https://github.com/anthropics/formal-math/tree/main/lattices

### Joint ONCD/NSA/CISA statement (2026-12-02)

- **What it says.** Frontier AI models "solved some previously unsolved mathematics problems" with implications for cryptography, but they do "not present an immediate and widespread threat".
- **NSA guidance.** The NSA told National Security Systems to "immediately accelerate" post-quantum migration. The guidance gives six actions and no new deadline.
- **Not named:** the companies involved and the algorithms affected.
- **Sources.**
  - https://www.cisa.gov/news-events/news/joint-statement-recent-advances-cryptographic-and-cybersecurity-capabilities
  - Guidance: https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF
- **Not read:** the nsa.gov press release (HTTP 403) **[unverified]**.

### Industry statement (2026-12-02/03) **[secondary]**

- Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle urged moving to the NIST post-quantum standards "as soon as possible".
- Cloudflare moved its post-quantum target from 2029 to 2027.

### Hype, separated from substance

- **The FT (via CoinDesk) says the NSA memo was prompted by OpenAI and Anthropic results, and that RSA-2048 is not compromised.** **[secondary]**
- **Filippo Valsorda speculated about classical attacks on P-256/X25519.** This is speculation. secp256k1 was not named.
- **Four Satoshi-era wallets moved 50 BTC each on Dec 3.** This is not evidence of a break.
- **Market reaction.**
  - About $1.4B in liquidations. https://www.coindesk.com/markets/2026/12/03/live-updates-bitcoin-nosedives-below-usd53-000-as-quantum-fears-grip-crypto
  - BTC at about $50–51K on Dec 3–4, its lowest since Aug 2024 (Bloomberg, CNBC). A "below $43K" headline conflicts with every other source **[unverified]**.

### Policy background

- **EO 14412 (June 2026).** Post-quantum key establishment by 2030 and post-quantum signatures by 2031 for high-value systems. **[partly secondary]**
- **NIST IR 8547 (final 2026-10-27).** Quantum-vulnerable public-key algorithms are deprecated after 2030 and disallowed after 2035. https://nvlpubs.nist.gov/nistpubs/ir/2026/NIST.IR.8547.pdf

### Earlier drivers (substance)

- **Gidney (2025-05-21).** RSA-2048 with fewer than 1M noisy qubits in under a week, down from 20M in 2019. https://arxiv.org/abs/2505.15917
- **Google Quantum AI (Babbush, Zalcman, Gidney, …, Boneh), 2026-03-30, v2 2026-04-15.** This is the main source of the 2026 Bitcoin fear; the numbers are in section 5.
  - The circuits were withheld; the paper publishes a zero-knowledge proof instead.
  - https://arxiv.org/abs/2603.28846
- **Alice & Bob (Oct 2026).**
  - About 29,588 cat qubits and about 62 minutes for secp256k1. This is an upper bound and assumes cat qubits with a ~100-year bit-flip time.
  - Their largest chip has 12 cat qubits.
  - **[secondary]**
- **Project Eleven Q-Day Prize (2026-04-24).** A 15-bit ECC key was broken on cloud quantum hardware; the previous record was 6 bits. **[secondary]**
- **Logical-qubit records.**
  - About 96 (QuEra/Harvard/MIT, Nature, Nov 2025).
  - Claimed in 2026: Quantinuum 94, Atom Computing 28, Infleqtion 30 (error detection only). **[secondary/unverified]**
  - IBM's roadmap: Starling, 200 logical qubits, in 2029.

## 2. Bitcoin post-quantum proposals

### BIP-360 "Pay-to-Merkle-Root (P2MR)"

- **Status:** Draft, v0.12.1 (2026-07-24). It was earlier called P2QRH and then P2TSH.
- **What it is:** a SegWit v2 output (`bc1z…`), essentially Taproot without the key-path spend.
- **What it protects against:** long-exposure attacks only. It adds no post-quantum signature; ML-DSA and SLH-DSA are named as candidates for future opcodes.
- https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki

### BIP-361 "Post Quantum Migration and Legacy Signature Sunset"

- **Authors:** Lopp et al.
- **Status:** Draft.
- **Phase A** (160,000 blocks, about 3 years): sends to quantum-vulnerable outputs become invalid.
- **Phase B** (about 5 years): legacy ECDSA/Schnorr spends are restricted, which effectively freezes unmigrated coins.
- **Rescue path:** still research (zero-knowledge proof of seed knowledge). There is none for P2PK.
- https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki

### Other proposals

- **QRAMP** is not Lopp's. It was a Feb 2025 draft by Agustin Cruz and was never merged.
- **Hourglass** (Hunter Beast). V2 caps P2PK spends at 1 BTC per block.
- **QSAVE** (Aug 2025).

### Signature schemes under discussion

- **SHRINCS** (2026-08-27).
  - Hash-based, combining stateful XMSS-like signatures with a stateless SLH-DSA-variant fallback.
  - 48-byte public key. Signatures are 548–4,619 B stateful or 5,777 B stateless, against 64 B for Schnorr.
  - The security proof is still TODO.
  - https://github.com/SHRINCS/shrincs-bip/blob/main/SHRINCS.md
- **SLH-DSA** (about 8 KB signatures). Proposed as an opcode by Heilman, and as HD-wallet fallback keys by conduition.
- **Falcon-512.** A soft fork has been discussed.
- **ML-DSA.** Named in BIP-360. Blockstream estimates it would bring throughput down to about 0.5 tx/s **[vendor figure]**.
- **SQIsign.** Dropped from BIP-360 for speed.

### Developer statement (2026-12-03)

- Signed by nine developers (Poinsot, Fields, Sanders, Nick, Corallo, Ford, Murch, Wuille, Ruffing).
- Post-quantum signatures are their "top priority". They plan to draft a scheme, its Script integration and an output type by the end of January 2027.
- "Not aware of any concrete attacks".
- https://delvingbitcoin.org/t/joint-statement-on-post-quantum-signature-prioritization/3166

### Adoption status

- **F2Pool** (about 17% of hashrate) will signal for a "provably secure" post-quantum proposal. **[secondary]**
- **Bitcoin Core:** nothing post-quantum is merged or activated **[PR states seen via mirror only]**.

## 3. Which outputs expose public keys

- **Structural (key on-chain at rest):** P2PK, bare multisig, P2TR (the tweaked key sits in the output).
- **Operational:** P2PKH, P2WPKH, P2SH and P2WSH expose the key only once spent from. Reused or partly spent addresses therefore expose it.
- **Short exposure:** every type exposes its key in the mempool while a spend is pending. In Google's model, a ~9-minute attack succeeds about 41% of the time under attacker-favourable assumptions.
- **Estimates of exposed supply:**
  - **Glassnode (2026-05-20):** 6.04M BTC (30.2% of supply), of which 1.92M is structural and 4.12M operational. https://research.glassnode.com/measuring-bitcoins-quantum-exposed-supply/
  - **Glassnode (2026-11-10):** 7.12M (35.4%) **[secondary]**.
  - **Google paper:** P2PK a little over 1.7M; about 6.9M in total.
  - **Chaincode (2025-05-28):** 4–10M, with a cryptographically relevant quantum computer possible in 2030–2035. https://delvingbitcoin.org/t/bitcoin-and-quantum-computing/1730

## 4. NIST post-quantum standards

- **FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA):** final 2024-08-13.
- **FIPS 206 (FN-DSA/Falcon):** not yet published. NIST posted a fixed-point plan on 2026-09-28.
- **HQC:** selected 2025-03-11; the standard is expected in 2027.
- **Additional signature on-ramp:** Round 3 began 2026-05-14 with FAEST, MAYO, MQOM, QR-UOV, SDitH, SNOVA, SQIsign and UOV (HAWK withdrawn).

## 5. Shor estimates for secp256k1

| Source | Logical qubits | Toffoli gates | Physical / time |
|---|---|---|---|
| Roetteler et al. 2017 (P-256) | ~2,330 | ~1.26e11 | — |
| Google 2026-03 | ≤1,200 | ≤90M | <500K physical (1e-3 error) |
| Google alt. circuit | ≤1,450 | ≤70M | ~9 min primed; 18–23 min from scratch |
| Alice & Bob 2026-10 | — | — | ~29.6K cat qubits, ~62 min (upper bound) |
| Guang et al., arXiv 2611.31585 | 1,246/run | ~11.9M/run | unreviewed; 102 runs per key |

**Bottom line.**

- **What it would take:** about 1,200–1,450 logical qubits and tens of millions of Toffoli gates. That is a few hundred thousand surface-code qubits, and the attack would run in minutes to an hour.
- **Where hardware is:** about 100 logical qubits at best.
- **Largest public quantum ECC break:** 15 bits.
