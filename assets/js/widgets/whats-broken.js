/**
 * Widget: whats-broken. Interactive breakdown of what quantum computers can and cannot break
 * in Bitcoin, backed by data/state-of-play.json. Toggle between today's hardware (2026) and a
 * future cryptographically relevant quantum computer (CRQC), and inspect any row for sources.
 */

const STYLE_ID = 'w-broken-style';
const DATA_URL = new URL('../../../data/state-of-play.json', import.meta.url);
const CSS = `
.w-broken .mode-bar { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .85rem; }
.w-broken .mode-bar .btn { font-size: .92rem; }
.w-broken .mode-bar .btn[aria-pressed="true"] {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
:root[data-theme="dark"] .w-broken .mode-bar .btn[aria-pressed="true"] { color: #1a1205; }
.w-broken .gap-box {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: .75rem;
  margin-bottom: .9rem;
  padding: .75rem .9rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
}
.w-broken .meter-label { display: flex; justify-content: space-between; gap: .5rem; font-size: .85rem; margin-bottom: .25rem; }
.w-broken .meter-track { height: .6rem; border-radius: 999px; background: var(--bg-sunk); border: 1px solid var(--border); overflow: hidden; }
.w-broken .meter-fill { height: 100%; border-radius: 999px; background: var(--c-quantum); }
.w-broken .meter-fill.danger { background: var(--c-danger); }
.w-broken .meter-note { font-size: .78rem; color: var(--fg-muted); margin: .25rem 0 0; }
.w-broken table.status-table { margin: 0; font-size: .92rem; }
.w-broken table.status-table tbody tr { cursor: pointer; }
.w-broken table.status-table tbody tr:hover { background: var(--bg-sunk); }
.w-broken table.status-table tbody tr[aria-selected="true"] {
  background: color-mix(in srgb, var(--accent) 10%, var(--bg-elev));
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.w-broken .pill {
  display: inline-block;
  font-size: .8rem;
  font-weight: 700;
  padding: .12rem .5rem;
  border-radius: 999px;
  white-space: nowrap;
  border: 1px solid currentColor;
}
.w-broken .pill.safe { color: var(--c-pq); background: var(--c-pq-bg); }
.w-broken .pill.warn { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--bg-elev)); }
.w-broken .pill.broken { color: var(--c-danger); background: var(--c-danger-bg); }
.w-broken .detail {
  margin-top: .8rem;
  padding: .85rem 1rem;
  border-radius: 8px;
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  font-size: .94rem;
}
.w-broken .detail h4 { margin: 0 0 .35rem; font-size: 1rem; }
.w-broken .detail p { margin: .35rem 0; }
.w-broken .detail .meta { font-size: .84rem; color: var(--fg-muted); }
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

export async function mount(host) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));

  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error(`Failed to load state-of-play.json (${res.status})`);
  const data = await res.json();

  const google = data.quantumResourceEstimates.find((e) => e.who.includes('Google') && e.target.includes('secp256k1'));
  const glassnode = data.exposedSupply.find((e) => e.who.includes('Glassnode'));
  const eccRecord = data.largestQuantumEccBreak;

  const rows = [
    {
      id: 'sig',
      piece: 'Signatures (ECDSA & Schnorr on secp256k1)',
      crypto: 'Elliptic-curve discrete log',
      today: { cls: 'safe', label: '✓ Safe today' },
      crqc: { cls: 'broken', label: '✗ Broken (Shor)' },
      why: 'Once a public key is known, Shor\'s algorithm recovers the private key in polynomial time instead of ~2¹²⁸ steps.',
      numbers: google
        ? `Google Quantum AI (${google.date}): ${google.logicalQubits} logical qubits (${google.physicalQubits}), runtime ${google.time}. Largest quantum ECC break so far: ${eccRecord.bits} bits (${eccRecord.date}, secondary report).`
        : 'Requires ~1,200+ error-corrected logical qubits.',
      source: google?.source,
      sourceLabel: 'Google Quantum AI paper (arXiv:2603.28846)',
      chapter: 'Chapters 6, 7 & 10',
    },
    {
      id: 'long',
      piece: 'Long-exposed coins (P2PK, P2TR, reused addresses)',
      crypto: 'Public key already on-chain',
      today: { cls: 'safe', label: '✓ Safe today' },
      crqc: { cls: 'broken', label: '✗ Highest risk' },
      why: 'These outputs already reveal their public key on the blockchain, giving a future attacker unlimited time offline to compute the private key.',
      numbers: glassnode
        ? `Glassnode (${glassnode.date}): ${glassnode.btc}.`
        : 'Roughly 6–7M BTC have public keys visible on-chain.',
      source: glassnode?.source,
      sourceLabel: 'Glassnode exposed-supply study',
      chapter: 'Chapters 8 & 13',
    },
    {
      id: 'fresh',
      piece: 'Fresh, unspent P2PKH / P2WPKH addresses',
      crypto: 'Public key hidden behind HASH160',
      today: { cls: 'safe', label: '✓ Safe today' },
      crqc: { cls: 'warn', label: '⚠ Spend-window risk' },
      why: 'At rest, only a hash of your public key is on-chain. Your public key is only revealed when you broadcast a spend, leaving a short mempool window (~10 min) for a fast quantum attacker to front-run it.',
      numbers: 'BIP-360 (P2MR) removes Taproot\'s long exposure; full protection during spends needs post-quantum signatures (e.g. SLH-DSA, ML-DSA, or SHRINCS).',
      source: data.bitcoinProposals.find((p) => p.id === 'BIP-360')?.source,
      sourceLabel: 'BIP-360 draft',
      chapter: 'Chapters 2, 8 & 13',
    },
    {
      id: 'hash',
      piece: 'SHA-256 mining, block hashes & Merkle trees',
      crypto: 'Cryptographic hashing',
      today: { cls: 'safe', label: '✓ Safe today' },
      crqc: { cls: 'safe', label: '✓ Mildly dented' },
      why: 'Shor\'s algorithm does not apply to hashes. Grover\'s algorithm gives at best a square-root speedup: 2²⁵⁶ drops to 2¹²⁸, still unimaginably unreachable, and Grover doesn\'t parallelize cleanly against ASIC farms.',
      numbers: 'Finding a SHA-256 preimage with Grover still needs ~2¹²⁸ sequential quantum evaluations.',
      source: null,
      sourceLabel: null,
      chapter: 'Chapters 2 & 11',
    },
    {
      id: 'pq',
      piece: 'Post-quantum signatures (ML-DSA, SLH-DSA, SHRINCS)',
      crypto: 'Lattices & hash trees',
      today: { cls: 'safe', label: '✓ Ready / drafting' },
      crqc: { cls: 'safe', label: '✓ Quantum-resistant' },
      why: 'Built on math problems with no known practical quantum shortcut. NIST finalized FIPS 203/204/205 in Aug 2024; Bitcoin developers are working on Script integration and signature-size trade-offs.',
      numbers: 'Trade-off: Schnorr is 64 bytes; hash-based signatures like SHRINCS (~0.5–5.8 KB) or SLH-DSA (~8 KB) are much larger, which affects block space.',
      source: data.bitcoinProposals.find((p) => p.id === 'SHRINCS')?.source,
      sourceLabel: 'SHRINCS draft specification',
      chapter: 'Chapters 12 & 13',
    },
  ];

  let era = 'crqc'; // start on CRQC so the contrast is immediately clear, with one-click toggle to Today
  let selectedIdx = 0;

  const btnToday = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Today (Dec 2026 hardware)' });
  const btnCrqc = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', text: 'Future CRQC (~1,200+ logical qubits)' });
  const modeBar = el('div', { class: 'mode-bar', role: 'group', 'aria-label': 'Hardware scenario' }, btnToday, btnCrqc);

  const gapBox = el('div', { class: 'gap-box' },
    el('div', {},
      el('div', { class: 'meter-label' }, el('strong', { text: 'Key size broken on quantum hardware' }), el('span', { class: 'mono', text: `${eccRecord.bits} / 256 bits` })),
      el('div', { class: 'meter-track', role: 'img', 'aria-label': `${eccRecord.bits} of 256 bits broken on quantum hardware` },
        el('div', { class: 'meter-fill', style: `width:${(eccRecord.bits / 256 * 100).toFixed(1)}%` })),
      el('p', { class: 'meter-note', text: `Record: ${eccRecord.bits}-bit toy key (${eccRecord.date}). Bitcoin uses 256-bit keys.` })),
    el('div', {},
      el('div', { class: 'meter-label' }, el('strong', { text: 'Error-corrected logical qubits' }), el('span', { class: 'mono', text: '~100 / ~1,200+' })),
      el('div', { class: 'meter-track', role: 'img', 'aria-label': 'Roughly 100 logical qubits today versus 1,200 or more needed' },
        el('div', { class: 'meter-fill danger', style: 'width:8.3%' })),
      el('p', { class: 'meter-note', text: 'Today: ~100 logical qubits at best. Needed: ~1,200–1,450 + tens of millions of Toffoli gates.' })));

  const tbody = el('tbody');
  const table = el('table', { class: 'status-table' },
    el('thead', {}, el('tr', {},
      el('th', { scope: 'col', text: 'Bitcoin component' }),
      el('th', { scope: 'col', text: 'Underlying math' }),
      el('th', { scope: 'col', text: 'Status' }))),
    tbody);
  const tableWrap = el('div', { class: 'table-wrap' }, table);
  const detail = el('div', { class: 'detail', 'aria-live': 'polite' });

  function renderTable() {
    tbody.replaceChildren(...rows.map((r, i) => {
      const st = era === 'today' ? r.today : r.crqc;
      const tr = el('tr', {
        tabindex: '0',
        'aria-selected': String(i === selectedIdx),
      },
      el('td', {}, el('strong', { text: r.piece })),
      el('td', { text: r.crypto }),
      el('td', {}, el('span', { class: `pill ${st.cls}`, text: st.label })));
      tr.addEventListener('click', () => { selectedIdx = i; render(); });
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectedIdx = i; render(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); selectedIdx = Math.min(rows.length - 1, i + 1); render(); tbody.children[selectedIdx].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); selectedIdx = Math.max(0, i - 1); render(); tbody.children[selectedIdx].focus(); }
      });
      return tr;
    }));
  }

  function renderDetail() {
    const r = rows[selectedIdx];
    const st = era === 'today' ? r.today : r.crqc;
    detail.replaceChildren(
      el('h4', { text: `${r.piece} — ${st.label}` }),
      el('p', { text: r.why }),
      el('p', {}, el('strong', { text: 'The numbers: ' }), r.numbers),
      el('p', { class: 'meta' },
        `Covered in ${r.chapter} · Data as of ${data.asOf}`,
        ...(r.source ? [' · ', el('a', { href: r.source, rel: 'noopener', target: '_blank', text: r.sourceLabel })] : [])));
  }

  function render() {
    btnToday.setAttribute('aria-pressed', String(era === 'today'));
    btnCrqc.setAttribute('aria-pressed', String(era === 'crqc'));
    renderTable();
    renderDetail();
  }

  btnToday.addEventListener('click', () => { era = 'today'; render(); });
  btnCrqc.addEventListener('click', () => { era = 'crqc'; render(); });

  host.append(el('div', { class: 'w-broken' }, modeBar, gapBox, tableWrap, detail));
  render();
}
