/**
 * Widget: btc-crypto-map. Interactive map of every cryptographic primitive in Bitcoin,
 * highlighting which ones Shor's algorithm breaks vs which survive into the quantum chapters.
 */

const STYLE_ID = 'w-cmap-style';
const CSS = `
.w-cmap .filters { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .75rem; }
.w-cmap .filters button[aria-pressed="true"] {
  background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical);
}
.w-cmap .filters button[aria-pressed="true"].f-broken {
  background: var(--c-danger-bg); border-color: var(--c-danger); color: var(--c-danger);
}
.w-cmap .filters button[aria-pressed="true"].f-safe {
  background: var(--c-pq-bg); border-color: var(--c-pq); color: var(--c-pq);
}
.w-cmap .grid {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .65rem;
}
.w-cmap .card {
  text-align: left; font: inherit; color: var(--fg);
  border: 1px solid var(--border); border-radius: 8px; padding: .7rem .8rem;
  background: var(--bg); cursor: pointer;
  display: flex; flex-direction: column; gap: .35rem; min-height: 5.5rem;
}
.w-cmap .card:hover { border-color: var(--fg-muted); }
.w-cmap .card.broken { border-top: 4px solid var(--c-danger); }
.w-cmap .card.safe { border-top: 4px solid var(--c-pq); }
.w-cmap .card[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent);
}
.w-cmap .card .name { font-weight: 700; font-size: .95rem; }
.w-cmap .card .where { font-size: .82rem; color: var(--fg-muted); }
.w-cmap .pill {
  display: inline-block; width: fit-content; margin-top: auto;
  font-size: .74rem; font-weight: 700; padding: .12rem .45rem; border-radius: 999px;
}
.w-cmap .pill.broken {
  background: var(--c-danger-bg); color: var(--c-danger);
  border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent);
}
.w-cmap .pill.safe {
  background: var(--c-pq-bg); color: var(--c-pq);
  border: 1px solid color-mix(in srgb, var(--c-pq) 45%, transparent);
}
.w-cmap .detail {
  margin-top: .85rem; padding: .85rem 1rem; border-radius: 8px;
  border: 2px solid var(--border); background: var(--bg);
}
.w-cmap .detail.broken { border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-cmap .detail.safe { border-color: var(--c-pq); background: var(--c-pq-bg); }
.w-cmap .detail h3 { margin: 0 0 .45rem; font-size: 1.05rem; }
.w-cmap .detail dl {
  margin: 0; display: grid; grid-template-columns: auto 1fr; gap: .35rem .85rem; font-size: .9rem;
}
.w-cmap .detail dt { font-weight: 700; color: var(--fg); white-space: nowrap; }
.w-cmap .detail dd { margin: 0; color: var(--fg); }
@media (max-width: 720px) {
  .w-cmap .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 480px) {
  .w-cmap .grid { grid-template-columns: 1fr; }
  .w-cmap .detail dl { grid-template-columns: 1fr; gap: .15rem; }
  .w-cmap .detail dt { margin-top: .35rem; }
}
`;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

const PRIMITIVES = [
  {
    id: 'ecdsa',
    name: 'ECDSA on secp256k1',
    where: 'Spending P2PK, P2PKH (1…) & P2WPKH (bc1q…)',
    status: 'broken',
    badge: '✗ Broken by Shor',
    math: 'Elliptic-curve discrete logarithm: given Q = d·G, find d.',
    classical: '~2¹²⁸ curve operations (Pollard rho) — impossible classically.',
    quantum: 'Shor\'s algorithm solves ECDLP in polynomial time (~2,330 logical qubits). Once a public key Q is visible, a sufficiently large fault-tolerant quantum computer can compute d and forge spending signatures.',
    btc: 'Fresh P2PKH/P2WPKH addresses hide Q behind HASH160 until spent (short mempool window). Reused addresses and 2009 P2PK outputs expose Q permanently.',
  },
  {
    id: 'schnorr',
    name: 'BIP-340 Schnorr & Taproot',
    where: 'Spending P2TR (bc1p…), MuSig2 multisig',
    status: 'broken',
    badge: '✗ Broken by Shor',
    math: 'Same secp256k1 elliptic-curve discrete logarithm as ECDSA (s = k + e·d).',
    classical: '~2¹²⁸ curve operations — rock-solid classically.',
    quantum: 'Broken by Shor\'s algorithm just like ECDSA. Because a Taproot bc1p… output places the 32-byte tweaked public key directly on chain, it is exposed at rest from the moment coins arrive.',
    btc: 'Taproot is wonderful for fees and privacy today, not a quantum shield. Post-quantum upgrades (chapter 13) will introduce a new SegWit witness version with PQ signatures.',
  },
  {
    id: 'pow',
    name: 'SHA-256d Proof of Work',
    where: 'Block header mining & chain history',
    status: 'safe',
    badge: '✓ Survives (Grover only)',
    math: 'Preimage search: find a header nonce with SHA-256d(header) < target.',
    classical: '~2⁷⁹–2⁸⁰ hashes per block today across global ASIC farms.',
    quantum: 'Shor\'s algorithm does NOT apply to hashes. Grover\'s algorithm gives at most a quadratic speedup (√N), which after error-correction overhead is widely expected to lag behind specialized classical ASICs for the foreseeable future — and difficulty simply adjusts.',
    btc: 'A quantum computer cannot cheaply rewrite Bitcoin\'s past blocks or counterfeit coins out of thin air.',
  },
  {
    id: 'merkle',
    name: 'SHA-256d Merkle Trees & txids',
    where: 'Block transaction commitment & SPV proofs',
    status: 'safe',
    badge: '✓ Survives',
    math: 'Collision & second-preimage resistance of 256-bit double SHA-256.',
    classical: '2¹²⁸ collision work, 2²⁵⁶ preimage work.',
    quantum: 'Grover cuts preimage to 2¹²⁸ (still astronomically unbreakable) and quantum collision search sits around 2⁸⁵–2¹²⁸ with huge memory costs.',
    btc: 'Block integrity, transaction IDs, and light-wallet SPV proofs stay intact in a post-quantum world.',
  },
  {
    id: 'hash160',
    name: 'HASH160 (SHA-256 + RIPEMD-160)',
    where: 'Address commitment in P2PKH (1…) & P2WPKH (bc1q…)',
    status: 'safe',
    badge: '✓ Survives (shield at rest)',
    math: '160-bit one-way hash RIPEMD-160(SHA-256(pubkey)).',
    classical: '2¹⁶⁰ preimage work to find any public key matching your address.',
    quantum: 'Grover reduces preimage work to ~2⁸⁰ sequential hash evaluations — still completely infeasible in practice, because Grover cannot be cheaply parallelized the way classical mining can.',
    btc: 'This is the "hash shield" keeping unspent, never-reused P2PKH and P2WPKH coins invisible to Shor\'s algorithm while they sit untouched.',
  },
  {
    id: 'hmac',
    name: 'HMAC-SHA256 (BIP-32 & RFC 6979)',
    where: '12/24-word HD wallet trees & deterministic nonces',
    status: 'safe',
    badge: '✓ Survives (symmetric)',
    math: 'Keyed hash function built from SHA-256 (no algebraic group structure).',
    classical: '2²⁵⁶ key recovery work.',
    quantum: 'Symmetric hash construction — immune to Shor\'s algorithm; Grover leaves 128 bits of post-quantum security.',
    btc: 'Your 12/24-word seed phrase format and RFC 6979 nonces survive quantum computers fine — only the elliptic-curve signature layer underneath needs replacing.',
  },
];

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  const state = { filter: 'all', selected: 'ecdsa' };

  const filterBtns = [
    ['all', 'All 6 primitives', ''],
    ['broken', '✗ Broken by Shor (2)', 'f-broken'],
    ['safe', '✓ Survives quantum (4)', 'f-safe'],
  ].map(([key, label, cls]) => {
    const b = el('button', {
      type: 'button', class: `btn ${cls}`.trim(),
      'aria-pressed': String(key === 'all'), text: label,
    });
    b.addEventListener('click', () => {
      state.filter = key;
      filterBtns.forEach(([k, btn]) => btn.setAttribute('aria-pressed', String(k === key)));
      const visible = visiblePrimitives();
      if (!visible.some((p) => p.id === state.selected)) state.selected = visible[0].id;
      render();
    });
    return [key, b];
  });

  const gridEl = el('div', { class: 'grid', role: 'group', 'aria-label': 'Bitcoin cryptographic primitives' });
  const detailEl = el('div', { class: 'detail', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-cmap' },
    el('div', { class: 'filters', role: 'group', 'aria-label': 'Filter by quantum impact' }, ...filterBtns.map(([, b]) => b)),
    gridEl,
    detailEl));

  const visiblePrimitives = () =>
    state.filter === 'all' ? PRIMITIVES : PRIMITIVES.filter((p) => p.status === state.filter);

  function render() {
    const items = visiblePrimitives();
    gridEl.replaceChildren(...items.map((p) => {
      const btn = el('button', {
        type: 'button',
        class: `card ${p.status}`,
        'aria-pressed': String(p.id === state.selected),
      },
      el('span', { class: 'name', text: p.name }),
      el('span', { class: 'where', text: p.where }),
      el('span', { class: `pill ${p.status}`, text: p.badge }));
      btn.addEventListener('click', () => {
        state.selected = p.id;
        render();
      });
      return btn;
    }));

    const cur = PRIMITIVES.find((p) => p.id === state.selected) || items[0];
    detailEl.className = `detail ${cur.status}`;
    detailEl.replaceChildren(
      el('h3', { text: `${cur.name} — ${cur.badge}` }),
      el('dl', {},
        el('dt', { text: 'Underlying math' }), el('dd', { text: cur.math }),
        el('dt', { text: 'Where in Bitcoin' }), el('dd', { text: cur.where }),
        el('dt', { text: 'Classical security' }), el('dd', { text: cur.classical }),
        el('dt', { text: 'Quantum impact' }), el('dd', { text: cur.quantum }),
        el('dt', { text: 'For your BTC' }), el('dd', { text: cur.btc })));
  }

  render();
}
