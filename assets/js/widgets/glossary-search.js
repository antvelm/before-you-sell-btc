/**
 * Widget: glossary-search. Live searchable, track-filterable glossary of ~52 crisp,
 * jargon-busting definitions covering Chapters 0–13, each tagged with its chapter
 * and a relative link back to that chapter's overview.
 */

const STYLE_ID = 'w-glossary-style';

const CSS = `
.w-glossary .toolbar {
  display: grid;
  gap: .65rem;
  margin-bottom: .9rem;
}
.w-glossary .search-row {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem;
  align-items: center;
}
.w-glossary input[type="search"] {
  flex: 1 1 15rem;
  width: 100%;
  font: inherit;
  color: var(--fg);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .45rem .75rem;
  min-height: 2.75rem;
}
.w-glossary .filters {
  display: flex;
  flex-wrap: wrap;
  gap: .45rem;
}
.w-glossary .filters .btn { font-size: .86rem; font-weight: 550; }
.w-glossary .filters .btn[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
  background: var(--bg-elev);
}
.w-glossary .count {
  font-size: .86rem;
  color: var(--fg-muted);
  margin: 0 0 .65rem;
}
.w-glossary .grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17.5rem, 1fr));
  gap: .7rem;
}
.w-glossary .entry {
  border: 1px solid var(--border);
  border-left: 4px solid var(--c-classical);
  border-radius: 8px;
  padding: .75rem .9rem;
  background: var(--bg);
  display: flex;
  flex-direction: column;
  gap: .35rem;
}
.w-glossary .entry.quantum { border-left-color: var(--c-quantum); }
.w-glossary .entry.pq { border-left-color: var(--c-pq); }
.w-glossary .entry.bitcoin { border-left-color: var(--accent); }
.w-glossary .entry-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: .3rem .5rem;
}
.w-glossary .term {
  font-weight: 700;
  font-size: 1rem;
  color: var(--fg);
}
.w-glossary .abbr {
  font-family: var(--font-mono);
  font-size: .8rem;
  color: var(--fg-muted);
  margin-left: .35rem;
}
.w-glossary .def {
  margin: 0;
  font-size: .92rem;
  line-height: 1.5;
  color: var(--fg);
}
.w-glossary .entry-meta {
  margin-top: auto;
  padding-top: .35rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .4rem .6rem;
  font-size: .8rem;
}
.w-glossary .track-pill {
  font-weight: 650;
  padding: .08rem .45rem;
  border-radius: 999px;
  border: 1px solid currentColor;
}
.w-glossary .track-pill.classical { color: var(--c-classical); }
.w-glossary .track-pill.quantum { color: var(--c-quantum); }
.w-glossary .track-pill.pq { color: var(--c-pq); }
.w-glossary .track-pill.bitcoin { color: var(--accent); }
.w-glossary .ch-link {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: .78rem;
  text-decoration: none;
  padding: .15rem .45rem;
  border-radius: 6px;
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  color: var(--fg);
}
.w-glossary .ch-link:hover { border-color: var(--fg-muted); text-decoration: underline; }
.w-glossary .empty {
  padding: 1rem;
  border: 1px dashed var(--border);
  border-radius: 8px;
  color: var(--fg-muted);
  text-align: center;
}
@media (max-width: 420px) {
  .w-glossary .grid { grid-template-columns: 1fr; }
}
`;

const TERMS = [
  // Chapter 0
  {
    term: 'CRQC',
    abbr: 'Cryptographically Relevant Quantum Computer',
    track: 'quantum',
    ch: 0,
    slug: '00-why-care',
    def: 'A large, fault-tolerant quantum computer capable of running Shor’s algorithm on real-world keys (like 256-bit elliptic curves or RSA-2048). Does not exist yet.',
  },
  {
    term: 'Harvest now, decrypt later',
    abbr: 'HNDL',
    track: 'pq',
    ch: 0,
    slug: '00-why-care',
    def: 'Recording encrypted traffic today to decrypt years later with a quantum computer. Urgent for secret TLS/messaging data, but does not apply to Bitcoin’s public ledger — Bitcoin uses signatures, not encryption.',
  },
  {
    term: 'Galactic algorithm',
    track: 'classical',
    ch: 0,
    slug: '00-why-care',
    def: 'An algorithm that beats older ones in big-O theory as inputs approach infinity, yet requires an astronomical number of operations on every practical size (for instance, > 2^1000 steps).',
  },

  // Chapter 1
  {
    term: 'Modular arithmetic (mod)',
    track: 'classical',
    ch: 1,
    slug: '01-clock-math',
    def: 'Wrap-around arithmetic like a clock face: a mod n is the remainder (from 0 to n−1) after dividing a by n. Keeps cryptographic numbers bounded while throwing away full laps.',
  },
  {
    term: 'Congruence (≡)',
    track: 'classical',
    ch: 1,
    slug: '01-clock-math',
    def: 'Two integers a and b are congruent modulo n (a ≡ b mod n) if they land on the same hour of an n-hour clock — meaning n divides a − b.',
  },
  {
    term: 'Square-and-multiply',
    track: 'classical',
    ch: 1,
    slug: '01-clock-math',
    def: 'Fast modular exponentiation: computes g^x mod p in roughly log₂(x) steps by repeatedly squaring and multiplying, even when x has 78 digits.',
  },
  {
    term: 'GCD & Extended Euclidean algorithm',
    track: 'classical',
    ch: 1,
    slug: '01-clock-math',
    def: 'The greatest common divisor of two numbers, found in milliseconds by repeated remainders. The extended version also finds modular inverses in one pass.',
  },
  {
    term: 'Modular inverse',
    track: 'classical',
    ch: 1,
    slug: '01-clock-math',
    def: 'The clock-math equivalent of 1/a: a number x such that a · x ≡ 1 (mod n). Exists whenever gcd(a, n) = 1 — so on a prime clock, every non-zero number can divide.',
  },
  {
    term: 'Prime field (𝔽_p)',
    track: 'classical',
    ch: 1,
    slug: '01-clock-math',
    def: 'The numbers 0 to p−1 with addition, subtraction, multiplication, and division modulo a prime p. Bitcoin’s elliptic curve lives over a prime field with p = 2²⁵⁶ − 2³² − 977.',
  },

  // Chapter 2
  {
    term: 'Cryptographic hash function',
    track: 'classical',
    ch: 2,
    slug: '02-hashing',
    def: 'A deterministic digital fingerprint that turns any message into a fixed-length digest (e.g. 256 bits) and is infeasible to invert or collide.',
  },
  {
    term: 'Avalanche effect',
    track: 'classical',
    ch: 2,
    slug: '02-hashing',
    def: 'Flipping a single bit of input flips roughly half the bits of a good hash output, destroying any pattern an attacker could follow backwards.',
  },
  {
    term: 'Preimage & collision resistance',
    track: 'classical',
    ch: 2,
    slug: '02-hashing',
    def: 'Preimage resistance means you cannot find an input matching a given hash; collision resistance means you cannot find two different inputs with the same hash.',
  },
  {
    term: 'SHA-256 & HASH160',
    track: 'bitcoin',
    ch: 2,
    slug: '02-hashing',
    def: 'SHA-256 is Bitcoin’s workhorse 256-bit hash (used in mining, Merkle trees, and P2WSH). HASH160 is RIPEMD-160(SHA-256(x)), producing the 20-byte hashes inside P2PKH and P2WPKH addresses.',
  },
  {
    term: 'Merkle tree',
    track: 'bitcoin',
    ch: 2,
    slug: '02-hashing',
    def: 'A binary tree of hashes that summarizes thousands of transactions (or Taproot scripts, or one-time PQ keys) in a single 32-byte root hash.',
  },

  // Chapter 3
  {
    term: 'P vs NP',
    track: 'classical',
    ch: 3,
    slug: '03-hard-problems',
    def: 'P is problems solvable quickly (polynomial time); NP is problems whose answers can be verified quickly. Cryptography relies on problems that are easy to verify but appear hard to solve.',
  },
  {
    term: 'One-way function',
    track: 'classical',
    ch: 3,
    slug: '03-hard-problems',
    def: 'A computation that is easy to run forward (private key → public key, or message → hash) and practically impossible to reverse.',
  },
  {
    term: 'Trapdoor function',
    track: 'classical',
    ch: 3,
    slug: '03-hard-problems',
    def: 'A one-way function with a secret shortcut ("trapdoor"): hard for everyone else to invert, easy if you hold the private key.',
  },

  // Chapter 4
  {
    term: 'Public-key (asymmetric) cryptography',
    track: 'classical',
    ch: 4,
    slug: '04-rsa',
    def: 'Cryptography with a matched key pair: a public key you can publish to the world and a private key you keep secret.',
  },
  {
    term: 'RSA',
    track: 'classical',
    ch: 4,
    slug: '04-rsa',
    def: 'Classic public-key system built on multiplying two huge primes p·q = n. Easy to multiply, classically hard to factor — broken in theory by Shor’s algorithm.',
  },
  {
    term: 'Euler’s totient φ(n)',
    track: 'classical',
    ch: 4,
    slug: '04-rsa',
    def: 'Counts integers from 1 to n sharing no factor with n. For RSA’s n = p·q, φ(n) = (p−1)(q−1), which is the secret trapdoor needed to compute the private exponent d.',
  },

  // Chapter 5
  {
    term: 'Diffie–Hellman key exchange',
    track: 'classical',
    ch: 5,
    slug: '05-diffie-hellman',
    def: 'Lets two strangers agree on a shared secret over a public channel by mixing modular powers (g^a and g^b → g^(ab) mod p).',
  },
  {
    term: 'Discrete logarithm problem',
    abbr: 'DLP',
    track: 'classical',
    ch: 5,
    slug: '05-diffie-hellman',
    def: 'Given g, p, and g^x mod p, recover the exponent x. Easy forward, classically hard backward — and directly broken by Shor’s quantum algorithm.',
  },

  // Chapter 6
  {
    term: 'Elliptic curve & point addition',
    track: 'classical',
    ch: 6,
    slug: '06-elliptic-curves',
    def: 'Solutions to y² ≡ x³ + ax + b (mod p) equipped with a geometric "chord-and-tangent" rule for adding points. Repeating P + P + … + P gives scalar multiplication k·G.',
  },
  {
    term: 'ECDLP',
    abbr: 'Elliptic Curve Discrete Logarithm Problem',
    track: 'classical',
    ch: 6,
    slug: '06-elliptic-curves',
    def: 'Given generator G and public key Q = d·G on an elliptic curve, find the secret scalar d. This is the exact lock guarding Bitcoin’s signatures — and Shor’s target.',
  },
  {
    term: 'secp256k1',
    track: 'bitcoin',
    ch: 6,
    slug: '06-elliptic-curves',
    def: 'Bitcoin’s specific elliptic curve, y² = x³ + 7 over a 256-bit prime field. Offers ~128 bits of classical security with 32-byte private keys and 33-byte compressed public keys.',
  },

  // Chapter 7
  {
    term: 'Digital signature',
    track: 'classical',
    ch: 7,
    slug: '07-signatures',
    def: 'A cryptographic proof bound to a specific message: anyone with your public key can verify you signed it, but nobody without your private key can forge one.',
  },
  {
    term: 'ECDSA',
    abbr: 'Elliptic Curve Digital Signature Algorithm',
    track: 'bitcoin',
    ch: 7,
    slug: '07-signatures',
    def: 'Bitcoin’s original signature scheme (used in P2PK, P2PKH, P2WPKH). Secure classically, requires a fresh unpredictable nonce k per signature, vulnerable to Shor.',
  },
  {
    term: 'Schnorr signature (BIP-340)',
    track: 'bitcoin',
    ch: 7,
    slug: '07-signatures',
    def: 'Cleaner, linear 64-byte elliptic-curve signature activated with Taproot in 2021. Enables key aggregation and batch verification, but still relies on secp256k1 ECDLP.',
  },
  {
    term: 'Nonce reuse',
    track: 'classical',
    ch: 7,
    slug: '07-signatures',
    def: 'Signing two different messages with the same random number k in ECDSA or Schnorr immediately leaks your private key using plain high-school algebra — no quantum computer required.',
  },

  // Chapter 8
  {
    term: 'UTXO',
    abbr: 'Unspent Transaction Output',
    track: 'bitcoin',
    ch: 8,
    slug: '08-how-bitcoin-works',
    def: 'Bitcoin has no account balances — only individual "coins" (UTXOs) locked by spending scripts. Spending consumes whole UTXOs and creates new ones (including change).',
  },
  {
    term: 'Bitcoin Script',
    track: 'bitcoin',
    ch: 8,
    slug: '08-how-bitcoin-works',
    def: 'A small, intentionally non-Turing-complete stack language defining the conditions (like a valid signature or timelock) required to spend a UTXO.',
  },
  {
    term: 'P2PK / P2PKH / P2WPKH',
    track: 'bitcoin',
    ch: 8,
    slug: '08-how-bitcoin-works',
    def: 'P2PK puts the raw public key in the output (exposed at rest). P2PKH (1…) and SegWit P2WPKH (bc1q…) put HASH160(pubkey) in the output, hiding the key until first spend.',
  },
  {
    term: 'Taproot (P2TR)',
    track: 'bitcoin',
    ch: 8,
    slug: '08-how-bitcoin-works',
    def: 'SegWit v1 output (bc1p…) that embeds a tweaked secp256k1 public key directly on-chain for compact key-path spends — which also creates structural long exposure to a CRQC.',
  },
  {
    term: 'Mempool',
    track: 'bitcoin',
    ch: 8,
    slug: '08-how-bitcoin-works',
    def: 'Each node’s waiting room for valid, unconfirmed transactions. While a spend sits here waiting for a miner, its revealed public key is visible to the whole network.',
  },
  {
    term: 'HD wallet (BIP-32 / BIP-39)',
    track: 'bitcoin',
    ch: 8,
    slug: '08-how-bitcoin-works',
    def: 'Hierarchical Deterministic wallet: derives billions of fresh key pairs from one 12- or 24-word mnemonic seed, making single-use addresses effortless.',
  },
  {
    term: 'Proof of Work (PoW)',
    track: 'bitcoin',
    ch: 8,
    slug: '08-how-bitcoin-works',
    def: 'Miners compete to find a block header whose double-SHA-256 hash falls below a target. Governs block ordering (~10 min average) and is NOT broken by Shor’s algorithm.',
  },

  // Chapter 9
  {
    term: 'Qubit',
    track: 'quantum',
    ch: 9,
    slug: '09-quantum-computing',
    def: 'A quantum bit whose state is a complex-amplitude superposition α|0⟩ + β|1⟩ with |α|² + |β|² = 1. Collapses to a single classical 0 or 1 when measured.',
  },
  {
    term: 'Superposition & interference',
    track: 'quantum',
    ch: 9,
    slug: '09-quantum-computing',
    def: 'Quantum algorithms do not "try every answer in parallel and read the winner." They steer complex amplitudes so wrong answers cancel out (destructive interference) and right answers reinforce.',
  },
  {
    term: 'Entanglement',
    track: 'quantum',
    ch: 9,
    slug: '09-quantum-computing',
    def: 'A joint quantum state of multiple qubits that cannot be described independently. Essential for building quantum circuits, error correction, and Shor’s period-finding.',
  },
  {
    term: 'BQP',
    abbr: 'Bounded-Error Quantum Polynomial Time',
    track: 'quantum',
    ch: 9,
    slug: '09-quantum-computing',
    def: 'Problems solvable efficiently on a quantum computer with high probability. Contains factoring and discrete logs, but is NOT believed to contain all of NP.',
  },
  {
    term: 'Logical vs physical qubit',
    track: 'quantum',
    ch: 9,
    slug: '09-quantum-computing',
    def: 'Real physical qubits are noisy and lose coherence fast. Error-correction codes (like the surface code) bundle hundreds or thousands of physical qubits into one clean logical qubit.',
  },

  // Chapter 10
  {
    term: 'Shor’s algorithm',
    track: 'quantum',
    ch: 10,
    slug: '10-shor',
    def: 'A 1994 quantum algorithm that finds hidden periods in polynomial time, breaking RSA, Diffie–Hellman, ECDSA, and Schnorr once large fault-tolerant hardware exists.',
  },
  {
    term: 'Quantum Fourier Transform',
    abbr: 'QFT',
    track: 'quantum',
    ch: 10,
    slug: '10-shor',
    def: 'The interference engine inside Shor’s algorithm: converts a repeating pattern across an exponential superposition into sharp frequency peaks that reveal the hidden period.',
  },
  {
    term: 'Toffoli gate',
    track: 'quantum',
    ch: 10,
    slug: '10-shor',
    def: 'A reversible controlled-controlled-NOT gate used to build quantum arithmetic (like elliptic-curve addition). Expensive in error-corrected hardware, so researchers count Toffoli gates to estimate attack time.',
  },

  // Chapter 11
  {
    term: 'Grover’s algorithm',
    track: 'quantum',
    ch: 11,
    slug: '11-grover',
    def: 'A quantum search algorithm that finds a needle in an unstructured N-item haystack in ~√N steps instead of N — a quadratic speedup, not an exponential one.',
  },
  {
    term: 'Amplitude amplification',
    track: 'quantum',
    ch: 11,
    slug: '11-grover',
    def: 'The geometric rotation inside Grover’s algorithm that repeatedly boosts the probability amplitude of the marked answer. Still leaves SHA-256 preimage search at ~2¹²⁸ sequential steps.',
  },

  // Chapter 12
  {
    term: 'Post-quantum cryptography',
    abbr: 'PQC',
    track: 'pq',
    ch: 12,
    slug: '12-post-quantum',
    def: 'Classical algorithms running on ordinary computers that are designed to resist both classical and quantum attacks (using lattices, hashes, codes, or other hard problems).',
  },
  {
    term: 'Lattice & Learning With Errors (LWE)',
    track: 'pq',
    ch: 12,
    slug: '12-post-quantum',
    def: 'High-dimensional grids of points where adding tiny random noise makes solving linear equations (or finding the shortest vector) hard even for quantum computers. Underlies ML-KEM and ML-DSA.',
  },
  {
    term: 'Lamport & hash-based signatures',
    track: 'pq',
    ch: 12,
    slug: '12-post-quantum',
    def: 'Signatures built purely out of hash functions (from Lamport one-time keys up to Merkle trees and SLH-DSA / FIPS 205). Minimal math assumptions, larger signature sizes.',
  },
  {
    term: 'ML-KEM, ML-DSA, SLH-DSA & FN-DSA',
    track: 'pq',
    ch: 12,
    slug: '12-post-quantum',
    def: 'NIST’s post-quantum standards: ML-KEM (FIPS 203, encryption), ML-DSA (FIPS 204, lattice sigs), SLH-DSA (FIPS 205, hash sigs), and draft FN-DSA / Falcon (FIPS 206, compact NTRU lattice sigs).',
  },

  // Chapter 13
  {
    term: 'Long exposure vs short exposure',
    track: 'bitcoin',
    ch: 13,
    slug: '13-saving-bitcoin',
    def: 'Long exposure means a public key sits on-chain at rest (P2PK, P2TR, reused addresses). Short exposure means the key is hashed at rest and only exposed briefly in the mempool during a spend.',
  },
  {
    term: 'BIP-360 (P2MR)',
    track: 'pq',
    ch: 13,
    slug: '13-saving-bitcoin',
    def: 'Draft SegWit v2 output (bc1z…) like Taproot without the key-path spend. Eliminates long exposure of public keys on-chain, though it adds no post-quantum signature by itself.',
  },
  {
    term: 'BIP-361 (Legacy Signature Sunset)',
    track: 'bitcoin',
    ch: 13,
    slug: '13-saving-bitcoin',
    def: 'Draft migration plan proposing to stop sends to quantum-vulnerable outputs (Phase A, ~3 yr) and later restrict legacy ECDSA/Schnorr spends (Phase B, ~5 yr) — sparking the coin-freeze debate.',
  },
  {
    term: 'SHRINCS',
    track: 'pq',
    ch: 13,
    slug: '13-saving-bitcoin',
    def: 'Draft SHA-256-based Bitcoin signature hybrid combining compact stateful signatures (~0.5–4.6 KB) with a stateless fallback (~5.8 KB) and a 48-byte public key. Security proof still in progress.',
  },
];

const TRACK_LABELS = {
  classical: 'Classical',
  quantum: 'Quantum',
  pq: 'Post-quantum',
  bitcoin: 'Bitcoin',
};

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

let uid = 0;

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  const id = `wgloss${++uid}`;
  let query = '';
  let activeTrack = 'all';

  const searchInput = el('input', {
    type: 'search',
    id: `${id}-q`,
    placeholder: 'Search terms, e.g. Taproot, QFT, nonce, BIP-360, lattice…',
    'aria-label': 'Filter glossary terms',
    autocomplete: 'off',
  });
  const clearBtn = el('button', { type: 'button', class: 'btn', text: 'Clear' });
  clearBtn.hidden = true;

  const filters = [
    { key: 'all', label: `All (${TERMS.length})` },
    { key: 'classical', label: `Classical (${TERMS.filter((t) => t.track === 'classical').length})` },
    { key: 'bitcoin', label: `Bitcoin (${TERMS.filter((t) => t.track === 'bitcoin').length})` },
    { key: 'quantum', label: `Quantum (${TERMS.filter((t) => t.track === 'quantum').length})` },
    { key: 'pq', label: `Post-quantum (${TERMS.filter((t) => t.track === 'pq').length})` },
  ];

  const filterBar = el('div', { class: 'filters', role: 'group', 'aria-label': 'Filter glossary by track' });
  const filterBtns = filters.map((f) => {
    const b = el('button', {
      type: 'button',
      class: 'btn',
      'aria-pressed': String(f.key === activeTrack),
      text: f.label,
    });
    b.addEventListener('click', () => {
      activeTrack = f.key;
      filterBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(filters[i].key === activeTrack)));
      render();
    });
    filterBar.append(b);
    return b;
  });

  const countEl = el('p', { class: 'count', 'aria-live': 'polite' });
  const grid = el('div', { class: 'grid' });

  function render() {
    const q = query.trim().toLowerCase();
    clearBtn.hidden = q.length === 0;
    const matches = TERMS.filter((t) => {
      if (activeTrack !== 'all' && t.track !== activeTrack) return false;
      if (!q) return true;
      return (
        t.term.toLowerCase().includes(q)
        || (t.abbr && t.abbr.toLowerCase().includes(q))
        || t.def.toLowerCase().includes(q)
        || `chapter ${t.ch}`.includes(q)
        || `ch ${t.ch}`.includes(q)
      );
    });

    countEl.textContent = `Showing ${matches.length} of ${TERMS.length} terms${q ? ` matching "${query.trim()}"` : ''}.`;

    if (!matches.length) {
      grid.replaceChildren(el('div', { class: 'empty', text: 'No glossary terms match that filter. Try a broader word or reset to All.' }));
      return;
    }

    grid.replaceChildren(...matches.map((t) => {
      const headKids = [el('span', { class: 'term', text: t.term })];
      if (t.abbr) headKids.push(el('span', { class: 'abbr', text: `(${t.abbr})` }));

      return el('article', { class: `entry ${t.track}` },
        el('div', { class: 'entry-head' }, ...headKids),
        el('p', { class: 'def', text: t.def }),
        el('div', { class: 'entry-meta' },
          el('span', { class: `track-pill ${t.track}`, text: TRACK_LABELS[t.track] }),
          el('a', {
            class: 'ch-link',
            href: `../${t.slug}/`,
            text: `Ch ${t.ch} →`,
            title: `Jump to Chapter ${t.ch}`,
          })));
    }));
  }

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    render();
  });
  clearBtn.addEventListener('click', () => {
    query = '';
    searchInput.value = '';
    render();
    searchInput.focus();
  });

  const toolbar = el('div', { class: 'toolbar' },
    el('div', { class: 'search-row' },
      el('label', { class: 'visually-hidden', for: `${id}-q`, text: 'Search glossary' }),
      searchInput,
      clearBtn),
    filterBar);

  host.append(el('div', { class: 'w-glossary' }, toolbar, countEl, grid));
  render();
}
