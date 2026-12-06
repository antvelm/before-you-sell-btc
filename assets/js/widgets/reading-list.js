/**
 * Widget: reading-list. Filterable curated further-reading explorer spanning
 * Primary specs & BIPs, Quantum & Shor papers, Post-quantum standards, and
 * Hands-on code in this repo.
 */

const STYLE_ID = 'w-reading-style';
const REPO_BLOB = 'https://github.com/antvelm/before-you-sell-btc/blob/main/';

const CSS = `
.w-reading .filters {
  display: flex;
  flex-wrap: wrap;
  gap: .45rem;
  margin-bottom: .85rem;
}
.w-reading .filters .btn { font-size: .86rem; font-weight: 550; }
.w-reading .filters .btn[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
  background: var(--bg-elev);
}
.w-reading .count {
  font-size: .86rem;
  color: var(--fg-muted);
  margin: 0 0 .65rem;
}
.w-reading .list {
  display: grid;
  gap: .7rem;
}
.w-reading .item {
  border: 1px solid var(--border);
  border-left: 4px solid var(--c-classical);
  border-radius: 8px;
  padding: .8rem 1rem;
  background: var(--bg);
}
.w-reading .item.specs { border-left-color: var(--accent); }
.w-reading .item.quantum { border-left-color: var(--c-quantum); }
.w-reading .item.pq { border-left-color: var(--c-pq); }
.w-reading .item.code { border-left-color: var(--c-classical); }
.w-reading .item-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .35rem .55rem;
  margin-bottom: .3rem;
}
.w-reading .cat-badge {
  font-size: .74rem;
  font-weight: 650;
  padding: .08rem .5rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-sunk);
  color: var(--fg-muted);
}
.w-reading .year {
  font-family: var(--font-mono);
  font-size: .78rem;
  color: var(--fg-muted);
}
.w-reading .item h4 {
  margin: .1rem 0 .35rem;
  font-size: 1rem;
  line-height: 1.35;
}
.w-reading .item p {
  margin: .25rem 0;
  font-size: .92rem;
  line-height: 1.5;
  color: var(--fg);
}
.w-reading .links {
  display: flex;
  flex-wrap: wrap;
  gap: .4rem 1rem;
  margin-top: .45rem;
  font-size: .86rem;
}
`;

const ITEMS = [
  // Primary specs & BIPs
  {
    cat: 'specs',
    catLabel: 'Primary specs & BIPs',
    year: '2008',
    title: 'Satoshi Nakamoto — Bitcoin: A Peer-to-Peer Electronic Cash System',
    why: 'Nine readable pages that started it all. Still the clearest short explanation of how hash chains, digital signatures, and proof of work lock together.',
    href: 'https://bitcoin.org/bitcoin.pdf',
    linkText: 'Read bitcoin.pdf ↗',
  },
  {
    cat: 'specs',
    catLabel: 'Primary specs & BIPs',
    year: '2010',
    title: 'SEC 2 v2 — Recommended Elliptic Curve Domain Parameters (secp256k1)',
    why: 'The exact prime p, generator G, and group order n that Bitcoin uses (Section 2.4.1). Every constant in our ec.js comes straight from this document.',
    href: 'https://www.secg.org/sec2-v2.pdf',
    linkText: 'Read SEC 2 v2 PDF ↗',
  },
  {
    cat: 'specs',
    catLabel: 'Primary specs & BIPs',
    year: '2020',
    title: 'BIP-340 & BIP-341 — Schnorr Signatures and Taproot',
    why: 'Shows how modern Bitcoin signatures work (x-only public keys, tagged hashes, key tweaking) — and why Taproot’s tweaked key creates structural long exposure.',
    href: 'https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki',
    linkText: 'BIP-340 on GitHub ↗',
    extraHref: 'https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki',
    extraText: 'BIP-341 (Taproot) ↗',
  },
  {
    cat: 'specs',
    catLabel: 'Primary specs & BIPs',
    year: '2026',
    title: 'BIP-360 — Pay-to-Merkle-Root (P2MR)',
    why: 'Draft SegWit v2 output type removing Taproot’s key-path spend to eliminate long exposure of public keys on-chain without changing signature schemes yet.',
    href: 'https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki',
    linkText: 'Read BIP-360 draft ↗',
  },
  {
    cat: 'specs',
    catLabel: 'Primary specs & BIPs',
    year: '2026',
    title: 'BIP-361 — Post Quantum Migration and Legacy Signature Sunset',
    why: 'The primary text behind the coin-freeze debate: outlines Phase A (stop sends to vulnerable outputs), Phase B (restrict legacy spends), and open rescue research.',
    href: 'https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki',
    linkText: 'Read BIP-361 draft ↗',
  },
  {
    cat: 'specs',
    catLabel: 'Primary specs & BIPs',
    year: '2026',
    title: 'SHRINCS & the December 2026 Bitcoin Developer Statement',
    why: 'SHRINCS explores compact SHA-256-based signatures for Bitcoin; the Dec 2026 joint statement from nine developers explains their timeline and priorities.',
    href: 'https://github.com/SHRINCS/shrincs-bip/blob/main/SHRINCS.md',
    linkText: 'SHRINCS draft ↗',
    extraHref: 'https://delvingbitcoin.org/t/joint-statement-on-post-quantum-signature-prioritization/3166',
    extraText: 'Delving Bitcoin statement ↗',
  },
  {
    cat: 'specs',
    catLabel: 'Primary specs & BIPs',
    year: '2026',
    title: 'Glassnode — Measuring Bitcoin’s Quantum-Exposed Supply',
    why: 'Clean methodology separating structural exposure (P2PK, P2TR, bare multisig) from operational exposure (reused addresses) across the live UTXO set.',
    href: 'https://research.glassnode.com/measuring-bitcoins-quantum-exposed-supply/',
    linkText: 'Read Glassnode report ↗',
  },

  // Quantum & Shor papers
  {
    cat: 'quantum',
    catLabel: 'Quantum & Shor papers',
    year: '1995',
    title: 'Peter W. Shor — Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms',
    why: 'The foundational paper that turned quantum mechanics into a cryptography problem. Surprisingly readable once you have Chapter 1 and Chapter 10 under your belt.',
    href: 'https://arxiv.org/abs/quant-ph/9508027',
    linkText: 'arXiv:quant-ph/9508027 ↗',
  },
  {
    cat: 'quantum',
    catLabel: 'Quantum & Shor papers',
    year: '1996',
    title: 'Lov K. Grover — A Fast Quantum Mechanical Algorithm for Database Search',
    why: 'Short, crisp paper introducing amplitude amplification and the √N search bound — the exact reason SHA-256 survives quantum computers.',
    href: 'https://arxiv.org/abs/quant-ph/9605043',
    linkText: 'arXiv:quant-ph/9605043 ↗',
  },
  {
    cat: 'quantum',
    catLabel: 'Quantum & Shor papers',
    year: '2025',
    title: 'Craig Gidney — How to Factor 2048-bit RSA Integers with Less Than a Million Noisy Qubits',
    why: 'Demonstrates how algorithmic and error-correction engineering shrank RSA-2048 estimates by 20× in six years (from 20M qubits in 2019 to <1M in 2025).',
    href: 'https://arxiv.org/abs/2505.15917',
    linkText: 'arXiv:2505.15917 ↗',
  },
  {
    cat: 'quantum',
    catLabel: 'Quantum & Shor papers',
    year: '2026',
    title: 'Google Quantum AI (Babbush, Zalcman, Gidney et al.) — Quantum Resource Estimates for secp256k1',
    why: 'The March 2026 paper behind most serious Bitcoin migration urgency: ≤1,200–1,450 logical qubits, <500K surface-code physical qubits, minutes per key once hardware exists.',
    href: 'https://arxiv.org/abs/2603.28846',
    linkText: 'arXiv:2603.28846 ↗',
  },
  {
    cat: 'quantum',
    catLabel: 'Quantum & Shor papers',
    year: '2025',
    title: 'Chaincode Labs — Bitcoin and Quantum Computing',
    why: 'Balanced engineering overview of exposed supply, migration bottlenecks, and timeline uncertainty written specifically for Bitcoin contributors.',
    href: 'https://delvingbitcoin.org/t/bitcoin-and-quantum-computing/1730',
    linkText: 'Read on Delving Bitcoin ↗',
  },
  {
    cat: 'quantum',
    catLabel: 'Quantum & Shor papers',
    year: '2026',
    title: 'CIRG Statement #1 — Assessing the November 2026 Structured-Lattice Papers',
    why: 'A model example of calm cryptographic peer review: explains why Anthropic’s formal-math lattice algorithm is "galactic" and does not break ML-KEM, ML-DSA, or secp256k1.',
    href: 'https://cirg.org/statements/1/',
    linkText: 'Read CIRG statement ↗',
  },

  // Post-quantum standards
  {
    cat: 'pq',
    catLabel: 'Post-quantum standards',
    year: '2024',
    title: 'NIST FIPS 203 — ML-KEM (Module-Lattice Key-Encapsulation Mechanism)',
    why: 'The finalized post-quantum replacement for Diffie–Hellman / RSA key exchange across TLS and internet encryption (formerly Kyber).',
    href: 'https://csrc.nist.gov/pubs/fips/203/final',
    linkText: 'NIST FIPS 203 ↗',
  },
  {
    cat: 'pq',
    catLabel: 'Post-quantum standards',
    year: '2024',
    title: 'NIST FIPS 204 — ML-DSA (Module-Lattice Digital Signature Algorithm)',
    why: 'Finalized lattice signature standard (formerly Dilithium), named in BIP-360 as one candidate family for post-quantum Bitcoin Script.',
    href: 'https://csrc.nist.gov/pubs/fips/204/final',
    linkText: 'NIST FIPS 204 ↗',
  },
  {
    cat: 'pq',
    catLabel: 'Post-quantum standards',
    year: '2024',
    title: 'NIST FIPS 205 — SLH-DSA (Stateless Hash-Based Digital Signature Algorithm)',
    why: 'Finalized hash-only signature standard (formerly SPHINCS+). Larger signatures (~8 KB), but relies solely on hash security with zero lattice assumptions.',
    href: 'https://csrc.nist.gov/pubs/fips/205/final',
    linkText: 'NIST FIPS 205 ↗',
  },
  {
    cat: 'pq',
    catLabel: 'Post-quantum standards',
    year: '2026',
    title: 'NIST IR 8547 — Transition to Post-Quantum Cryptography Standards',
    why: 'Finalized October 2026 transition policy: deprecates quantum-vulnerable public-key algorithms after 2030 and disallows them in federal systems after 2035.',
    href: 'https://nvlpubs.nist.gov/nistpubs/ir/2026/NIST.IR.8547.pdf',
    linkText: 'Read NIST IR 8547 PDF ↗',
  },
  {
    cat: 'pq',
    catLabel: 'Post-quantum standards',
    year: '2026',
    title: 'NIST PQC Project News (FN-DSA / FIPS 206 & HQC Backup KEM)',
    why: 'Official tracker for Falcon’s fixed-point standardization (FIPS 206), the code-based HQC backup KEM, and NIST’s additional signature on-ramp.',
    href: 'https://csrc.nist.gov/projects/post-quantum-cryptography/news',
    linkText: 'NIST PQC news ↗',
  },

  // Hands-on code in this repo
  {
    cat: 'code',
    catLabel: 'Hands-on code in this repo',
    year: 'Ch 1–2',
    title: 'modmath.js & hash.js — Clock math and pure-JS SHA-256 / HASH160',
    why: 'Zero-dependency ES modules using BigInt. Includes a round-by-round SHA-256 tracer, RIPEMD-160, HMAC, and BIP-340 tagged hashes tested against NIST vectors.',
    href: `${REPO_BLOB}assets/js/lib/modmath.js`,
    linkText: 'modmath.js on GitHub ↗',
    extraHref: `${REPO_BLOB}assets/js/lib/hash.js`,
    extraText: 'hash.js on GitHub ↗',
  },
  {
    cat: 'code',
    catLabel: 'Hands-on code in this repo',
    year: 'Ch 4–8',
    title: 'rsa.js, ec.js, ecdsa.js, schnorr.js & encoding.js — Real Bitcoin crypto',
    why: 'Readable implementations of toy RSA, real secp256k1 point arithmetic, RFC 6979 ECDSA, BIP-340 Schnorr, Base58Check, and Bech32/Bech32m addresses.',
    href: `${REPO_BLOB}assets/js/lib/ec.js`,
    linkText: 'ec.js (secp256k1) ↗',
    extraHref: `${REPO_BLOB}assets/js/lib/schnorr.js`,
    extraText: 'schnorr.js (BIP-340) ↗',
  },
  {
    cat: 'code',
    catLabel: 'Hands-on code in this repo',
    year: 'Ch 9–11',
    title: 'quantum.js — Pure-JS statevector simulator, QFT, Shor & Grover',
    why: 'Every quantum widget runs on this readable simulator: complex amplitudes, single/two-qubit gates, Quantum Fourier Transform, toy Shor factoring, and Grover search.',
    href: `${REPO_BLOB}assets/js/lib/quantum.js`,
    linkText: 'quantum.js on GitHub ↗',
  },
  {
    cat: 'code',
    catLabel: 'Hands-on code in this repo',
    year: 'Ch 12–13',
    title: 'lamport.js, lattice.js & state-of-play.json — Post-quantum code & live data',
    why: 'Inspect working Lamport hash signatures, toy LWE encryption, and the single dated JSON file powering all fast-moving facts in Chapters 0 and 13.',
    href: `${REPO_BLOB}assets/js/lib/lamport.js`,
    linkText: 'lamport.js ↗',
    extraHref: `${REPO_BLOB}data/state-of-play.json`,
    extraText: 'state-of-play.json ↗',
  },
];

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  const categories = [
    { key: 'all', label: `All (${ITEMS.length})` },
    { key: 'specs', label: `Primary specs & BIPs (${ITEMS.filter((i) => i.cat === 'specs').length})` },
    { key: 'quantum', label: `Quantum & Shor papers (${ITEMS.filter((i) => i.cat === 'quantum').length})` },
    { key: 'pq', label: `Post-quantum standards (${ITEMS.filter((i) => i.cat === 'pq').length})` },
    { key: 'code', label: `Hands-on code in this repo (${ITEMS.filter((i) => i.cat === 'code').length})` },
  ];

  let active = 'all';
  const filterBar = el('div', { class: 'filters', role: 'group', 'aria-label': 'Filter reading list by category' });
  const countEl = el('p', { class: 'count', 'aria-live': 'polite' });
  const listEl = el('div', { class: 'list' });

  const filterBtns = categories.map((c) => {
    const b = el('button', {
      type: 'button',
      class: 'btn',
      'aria-pressed': String(c.key === active),
      text: c.label,
    });
    b.addEventListener('click', () => {
      active = c.key;
      filterBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(categories[i].key === active)));
      render();
    });
    filterBar.append(b);
    return b;
  });

  function render() {
    const shown = active === 'all' ? ITEMS : ITEMS.filter((it) => it.cat === active);
    countEl.textContent = `Showing ${shown.length} of ${ITEMS.length} curated primary sources and code modules.`;

    listEl.replaceChildren(...shown.map((it) => {
      const linkKids = [el('a', { href: it.href, rel: 'noopener', target: '_blank', text: it.linkText })];
      if (it.extraHref) {
        linkKids.push(el('a', { href: it.extraHref, rel: 'noopener', target: '_blank', text: it.extraText }));
      }
      return el('article', { class: `item ${it.cat}` },
        el('div', { class: 'item-head' },
          el('span', { class: 'cat-badge', text: it.catLabel }),
          el('span', { class: 'year', text: it.year })),
        el('h4', { text: it.title }),
        el('p', { text: it.why }),
        el('div', { class: 'links' }, ...linkKids));
    }));
  }

  host.append(el('div', { class: 'w-reading' }, filterBar, countEl, listEl));
  render();
}
