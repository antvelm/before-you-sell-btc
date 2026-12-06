/**
 * Widget: exposed-supply. Visualizes Bitcoin's quantum-exposed supply breakdown
 * using Glassnode's structural vs operational split and compares with Google Quantum AI's
 * estimate, loaded live from data/state-of-play.json.
 */

const STYLE_ID = 'w-exposed-style';
const DATA_URL = new URL('../../../data/state-of-play.json', import.meta.url);

const CSS = `
.w-exposed .summary-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: .6rem;
  margin-bottom: .9rem;
}
.w-exposed .stat-box {
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .6rem .8rem;
}
.w-exposed .stat-box .num {
  font-family: var(--font-mono);
  font-size: 1.35rem;
  font-weight: 700;
  line-height: 1.2;
}
.w-exposed .stat-box .lbl {
  font-size: .84rem;
  color: var(--fg-muted);
  margin-top: .15rem;
}
.w-exposed .bar-wrap {
  display: flex;
  width: 100%;
  min-height: 3.1rem;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--bg-sunk);
  margin-bottom: .75rem;
}
.w-exposed .seg {
  appearance: none;
  border: 0;
  padding: .45rem .35rem;
  min-height: 3.1rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: .1rem;
  font-family: var(--font-ui);
  font-weight: 700;
  font-size: .82rem;
  color: #fff;
  position: relative;
  transition: filter .15s ease, transform .15s ease;
}
.w-exposed .seg:hover { filter: brightness(1.08); }
.w-exposed .seg:focus-visible { outline: 3px solid var(--accent); outline-offset: -3px; z-index: 2; }
.w-exposed .seg[aria-pressed="true"] {
  box-shadow: inset 0 0 0 3px var(--fg);
  z-index: 1;
}
.w-exposed .seg.structural {
  background: repeating-linear-gradient(
    -45deg,
    var(--c-danger),
    var(--c-danger) 8px,
    color-mix(in srgb, var(--c-danger) 82%, #000) 8px,
    color-mix(in srgb, var(--c-danger) 82%, #000) 16px
  );
}
.w-exposed .seg.operational {
  background: repeating-linear-gradient(
    90deg,
    var(--accent),
    var(--accent) 6px,
    color-mix(in srgb, var(--accent) 85%, #000) 6px,
    color-mix(in srgb, var(--accent) 85%, #000) 12px
  );
  color: #fff;
}
:root[data-theme="dark"] .w-exposed .seg.operational { color: #161106; }
:root[data-theme="dark"] .w-exposed .seg.hashed { color: #061b13; }
:root[data-theme="dark"] .w-exposed .seg.structural { color: #1a0606; }
.w-exposed .seg.hashed {
  background: var(--c-pq);
}
.w-exposed .seg .seg-pct { font-family: var(--font-mono); font-size: .78rem; opacity: .95; }

.w-exposed .seg-btns {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem;
  margin-bottom: .9rem;
}
.w-exposed .seg-btns .btn {
  font-size: .88rem;
  display: inline-flex;
  align-items: center;
  gap: .4rem;
}
.w-exposed .seg-btns .btn[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
  background: var(--bg-elev);
}
.w-exposed .swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.15rem;
  height: 1.15rem;
  border-radius: 4px;
  font-size: .72rem;
  font-weight: 800;
  color: #fff;
  flex-shrink: 0;
}
.w-exposed .swatch.structural { background: var(--c-danger); }
.w-exposed .swatch.operational { background: var(--accent); }
.w-exposed .swatch.hashed { background: var(--c-pq); }
:root[data-theme="dark"] .w-exposed .swatch { color: #111; }

.w-exposed .detail {
  border: 1px solid var(--border);
  border-left: 4px solid var(--c-danger);
  border-radius: 8px;
  padding: .9rem 1rem;
  background: var(--bg);
}
.w-exposed .detail.operational { border-left-color: var(--accent); }
.w-exposed .detail.hashed { border-left-color: var(--c-pq); }
.w-exposed .detail h4 { margin: 0 0 .35rem; font-size: 1.05rem; }
.w-exposed .detail p { margin: .4rem 0; font-size: .95rem; line-height: 1.55; }
.w-exposed .chips {
  display: flex;
  flex-wrap: wrap;
  gap: .4rem;
  margin: .55rem 0;
}
.w-exposed .chip {
  font-family: var(--font-mono);
  font-size: .8rem;
  padding: .15rem .5rem;
  border-radius: 6px;
  background: var(--bg-sunk);
  border: 1px solid var(--border);
}

.w-exposed .sources-box {
  margin-top: 1rem;
  padding-top: .8rem;
  border-top: 1px dashed var(--border);
}
.w-exposed .sources-box h5 {
  margin: 0 0 .5rem;
  font-size: .86rem;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--fg-muted);
}
.w-exposed .src-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: .6rem;
}
.w-exposed .src-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .65rem .8rem;
  background: var(--bg-sunk);
  font-size: .88rem;
}
.w-exposed .src-card .src-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .35rem .55rem;
  margin-bottom: .3rem;
}
.w-exposed .badge {
  font-size: .74rem;
  font-weight: 650;
  padding: .08rem .45rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  color: var(--fg-muted);
  background: var(--bg-elev);
}
.w-exposed .badge.primary {
  color: var(--c-pq);
  border-color: color-mix(in srgb, var(--c-pq) 45%, var(--border));
}
.w-exposed .asof {
  font-size: .84rem;
  color: var(--fg-muted);
  margin: .75rem 0 0;
}
@media (max-width: 520px) {
  .w-exposed .seg .seg-name { display: none; }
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

const SEGMENTS = [
  {
    key: 'structural',
    symbol: '▲',
    short: 'Structural',
    title: 'Structural exposure — 1.92M BTC (9.6% of supply)',
    btc: 1.92,
    pct: 9.6,
    riskLabel: 'Exposed at rest (long exposure)',
    types: ['P2PK (~1.7M+ BTC)', 'P2TR / Taproot (bc1p…)', 'Bare multisig'],
    why: 'The output script puts a raw or tweaked secp256k1 public key directly on the blockchain the moment you receive coins — even if you have never spent a single satoshi from that output.',
    action: 'Includes early Satoshi-era P2PK coinbases (which may be lost forever) alongside modern Taproot outputs. Moving active Taproot coins to a hashed output (like fresh P2WPKH) or a future BIP-360 P2MR output removes long exposure, though no CRQC exists today.',
  },
  {
    key: 'operational',
    symbol: '●',
    short: 'Reused',
    title: 'Operational exposure (reused addresses) — 4.12M BTC (20.6% of supply)',
    btc: 4.12,
    pct: 20.6,
    riskLabel: 'Exposed at rest due to reuse (long exposure)',
    types: ['Reused P2PKH (1…)', 'Reused P2WPKH (bc1q…)', 'Reused P2SH / P2WSH'],
    why: 'These output types were designed to hide your public key behind a hash (HASH160 or SHA-256). They stay hidden until the first spend — after which your public key is permanently recorded on-chain. Receiving more BTC to the same address (or leaving change there) leaves those funds sitting in plain sight.',
    action: 'This is the largest slice of exposed coins — more than twice the structural slice — and it requires zero protocol change to avoid. Sweeping to a fresh, single-use hashed address immediately hides the new public key behind a hash again.',
  },
  {
    key: 'hashed',
    symbol: '■',
    short: 'Hashed at rest',
    title: 'Unspent hashed outputs — ~13.96M BTC (69.8% of supply)',
    btc: 13.96,
    pct: 69.8,
    riskLabel: 'Hidden behind a hash at rest (short exposure only when spent)',
    types: ['Fresh P2WPKH (bc1q…)', 'Fresh P2PKH (1…)', 'Fresh P2SH / P2WSH'],
    why: 'Only a hash of the public key (or script) appears on-chain. Shor’s algorithm does not invert SHA-256 or RIPEMD-160, and Grover’s quadratic speedup still leaves 256-bit hashes astronomically out of reach.',
    action: 'Not immune forever: the moment you broadcast a transaction spending these coins, your public key enters the mempool ("short exposure"). Once fast quantum hardware exists, that spend window becomes a race against block confirmation (covered in Lesson 4).',
  },
];

export async function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error(`Failed to load state-of-play.json (${res.status})`);
  const data = await res.json();

  let active = 'structural';

  const summaryRow = el('div', { class: 'summary-row' },
    el('div', { class: 'stat-box' },
      el('div', { class: 'num t-danger', text: '6.04M BTC' }),
      el('div', { class: 'lbl', text: 'Exposed at rest (30.2%, Glassnode)' })),
    el('div', { class: 'stat-box' },
      el('div', { class: 'num', text: '≈ 6.9M BTC' }),
      el('div', { class: 'lbl', text: 'Google Quantum AI estimate (>1.7M P2PK)' })),
    el('div', { class: 'stat-box' },
      el('div', { class: 'num t-pq', text: '≈ 13.96M BTC' }),
      el('div', { class: 'lbl', text: 'Hashed at rest (69.8%, Glassnode)' })),
  );

  const barWrap = el('div', { class: 'bar-wrap', role: 'group', 'aria-label': 'Proportional breakdown of Bitcoin supply by public-key exposure' });
  const btnRow = el('div', { class: 'seg-btns', role: 'group', 'aria-label': 'Inspect supply category' });
  const detailBox = el('div', { class: 'detail', 'aria-live': 'polite' });

  const barBtns = [];
  const pillBtns = [];

  for (const s of SEGMENTS) {
    const barBtn = el('button', {
      type: 'button',
      class: `seg ${s.key}`,
      style: `flex: ${s.pct} 1 0;`,
      'aria-pressed': String(s.key === active),
      'aria-label': `${s.short}: ${s.btc} million BTC, ${s.pct} percent of supply`,
    },
      el('span', { class: 'seg-name', text: `${s.symbol} ${s.short}` }),
      el('span', { class: 'seg-pct', text: `${s.pct}%` }));

    const pillBtn = el('button', {
      type: 'button',
      class: 'btn',
      'aria-pressed': String(s.key === active),
    },
      el('span', { class: `swatch ${s.key}`, 'aria-hidden': 'true', text: s.symbol }),
      el('span', { text: `${s.short} (${s.btc}M)` }));

    const select = () => {
      active = s.key;
      render();
    };
    barBtn.addEventListener('click', select);
    pillBtn.addEventListener('click', select);

    barBtns.push([s.key, barBtn]);
    pillBtns.push([s.key, pillBtn]);
    barWrap.append(barBtn);
    btnRow.append(pillBtn);
  }

  function render() {
    for (const [k, b] of barBtns) b.setAttribute('aria-pressed', String(k === active));
    for (const [k, b] of pillBtns) b.setAttribute('aria-pressed', String(k === active));

    const seg = SEGMENTS.find((x) => x.key === active);
    detailBox.className = `detail ${seg.key}`;
    detailBox.replaceChildren(
      el('h4', { text: `${seg.symbol} ${seg.title}` }),
      el('p', {}, el('strong', { text: 'Exposure profile: ' }), seg.riskLabel),
      el('div', { class: 'chips', 'aria-label': 'Included output types' },
        ...seg.types.map((t) => el('span', { class: 'chip', text: t }))),
      el('p', {}, el('strong', { text: 'Why: ' }), seg.why),
      el('p', {}, el('strong', { text: 'What changes it: ' }), seg.action),
    );
  }

  const srcGrid = el('div', { class: 'src-grid' });
  for (const item of data.exposedSupply || []) {
    srcGrid.append(
      el('article', { class: 'src-card' },
        el('div', { class: 'src-head' },
          el('strong', { text: item.who }),
          el('span', { class: 'badge', text: item.date }),
          el('span', { class: `badge ${item.confidence === 'primary' ? 'primary' : ''}`, text: `source: ${item.confidence}` })),
        el('div', { text: item.btc }),
        el('div', { style: 'margin-top:.35rem;' },
          el('a', { href: item.source, rel: 'noopener', target: '_blank', text: 'Read primary source ↗' }))),
    );
  }

  const sourcesBox = el('div', { class: 'sources-box' },
    el('h5', { text: 'Primary estimates loaded from state-of-play.json' }),
    srcGrid,
    el('p', { class: 'asof', text: `Data snapshot as of ${data.asOf}. Percentages use ~20.0M circulating supply from Glassnode's May 2026 baseline.` }),
  );

  host.append(el('div', { class: 'w-exposed' }, summaryRow, barWrap, btnRow, detailBox, sourcesBox));
  render();
}
