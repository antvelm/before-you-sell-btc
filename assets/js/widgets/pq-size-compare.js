/**
 * Widget: pq-size-compare. Interactive comparison chart & table of Bitcoin's current signatures
 * (ECDSA, Schnorr) against post-quantum candidates: NIST FIPS 204 ML-DSA-44/65, FN-DSA-512
 * (Falcon), FIPS 205 SLH-DSA-128s, and SHRINCS (stateful & stateless fallback).
 * Compares public key bytes, signature bytes, Bitcoin 4 MWU block throughput, and math assumptions.
 */

const STYLE_ID = 'w-pqcmp-style';
const CSS = `
.w-pqcmp .controls .btn[aria-pressed="true"] {
  background: var(--c-pq);
  border-color: var(--c-pq);
  color: #fff;
}
:root[data-theme="dark"] .w-pqcmp .controls .btn[aria-pressed="true"] { color: #062117; }
.w-pqcmp .bars-box {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
  margin: .75rem 0;
}
.w-pqcmp .bar-item { margin: .5rem 0; }
.w-pqcmp .bar-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: .25rem .6rem;
  font-size: .88rem;
  margin-bottom: .2rem;
}
.w-pqcmp .track {
  height: 1.15rem;
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
  display: flex;
}
.w-pqcmp .seg-pk { height: 100%; background: var(--c-classical); opacity: .75; }
.w-pqcmp .seg-sig { height: 100%; background: var(--c-pq); }
.w-pqcmp .seg-sig.ecc { background: var(--c-danger); }
.w-pqcmp .seg-sig.hash { background: var(--c-quantum); }
.w-pqcmp .seg-tps { height: 100%; background: var(--accent); }
.w-pqcmp .legend { display: flex; flex-wrap: wrap; gap: .35rem .9rem; font-size: .8rem; color: var(--fg-muted); margin-top: .5rem; }
.w-pqcmp .swatch { display: inline-block; width: .85em; height: .85em; border-radius: 2px; vertical-align: -.1em; margin-right: .25rem; }
.w-pqcmp table.cmp-tbl { margin: .5rem 0; font-size: .88rem; }
.w-pqcmp table.cmp-tbl tbody tr { cursor: pointer; }
.w-pqcmp table.cmp-tbl tbody tr:hover { background: var(--bg-sunk); }
.w-pqcmp table.cmp-tbl tbody tr[aria-selected="true"] {
  background: color-mix(in srgb, var(--c-pq) 12%, var(--bg-elev));
  outline: 2px solid var(--c-pq);
  outline-offset: -2px;
}
.w-pqcmp .pill {
  display: inline-block;
  font-size: .76rem;
  font-weight: 700;
  padding: .1rem .45rem;
  border-radius: 999px;
  border: 1px solid currentColor;
  white-space: nowrap;
}
.w-pqcmp .pill.ecc { color: var(--c-danger); background: var(--c-danger-bg); }
.w-pqcmp .pill.lattice { color: var(--c-pq); background: var(--c-pq-bg); }
.w-pqcmp .pill.hash { color: var(--c-quantum); background: var(--c-quantum-bg); }
.w-pqcmp .detail {
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
  margin-top: .65rem;
  font-size: .92rem;
}
.w-pqcmp .detail h4 { margin: 0 0 .3rem; font-size: .98rem; }
.w-pqcmp .detail p { margin: .25rem 0; }
.w-pqcmp .foot { font-size: .82rem; color: var(--fg-muted); margin-top: .5rem; }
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

const SCHEMES = [
  {
    id: 'schnorr',
    name: 'Schnorr (BIP-340)',
    family: 'ecc',
    familyLabel: '✗ Elliptic curve',
    status: 'Active in Bitcoin (Taproot)',
    pk: 32,
    sig: 64,
    pkInWitness: false, // P2TR key-path places the 32B pubkey in the output, not the witness
    note: 'Current gold standard for Bitcoin compactness: 32-byte key + 64-byte signature, supports key aggregation (MuSig2). Vulnerable to Shor\'s algorithm once a fault-tolerant quantum computer exists.',
  },
  {
    id: 'ecdsa',
    name: 'ECDSA (secp256k1)',
    family: 'ecc',
    familyLabel: '✗ Elliptic curve',
    status: 'Active in Bitcoin (Legacy / SegWit v0)',
    pk: 33,
    sig: 72,
    pkInWitness: true,
    note: 'Bitcoin\'s original signature scheme (33 B compressed pubkey + ~71–72 B DER signature). Equally broken by Shor\'s algorithm on a CRQC.',
  },
  {
    id: 'shrincs-st',
    name: 'SHRINCS (stateful path)',
    family: 'hash',
    familyLabel: '✓ Hash-based (SHA-256)',
    status: 'Bitcoin research draft',
    pk: 48,
    sig: 500,
    pkInWitness: true,
    note: 'Bitcoin-specific stateful/stateless hybrid built purely on SHA-256. First spend from a wallet state is ~500 bytes (rising up to ~4.6 KB on later spends). Tiny 48-byte public key, conservative hash-only math.',
  },
  {
    id: 'fndsa512',
    name: 'FN-DSA-512 (Falcon)',
    family: 'lattice',
    familyLabel: '✓ Lattice (NTRU)',
    status: 'NIST draft (FIPS 206 pending)',
    pk: 897,
    sig: 666,
    pkInWitness: true,
    note: 'Smallest standardized lattice signature (666 B sig + 897 B pk = 1,563 B). Catch: signing requires tricky floating-point Gaussian sampling that is hard to implement side-channel-safely on hardware wallets.',
  },
  {
    id: 'mldsa44',
    name: 'ML-DSA-44 (FIPS 204)',
    family: 'lattice',
    familyLabel: '✓ Lattice (Module-LWE/SIS)',
    status: 'NIST Final (Aug 2024, Level 2)',
    pk: 1312,
    sig: 2420,
    pkInWitness: true,
    note: 'Formerly Dilithium2. Fast integer-only signing and verification, straightforward for hardware wallets, NIST-standardized. Trade-off: 3,732 bytes of witness per input (~38× larger than Schnorr).',
  },
  {
    id: 'mldsa65',
    name: 'ML-DSA-65 (FIPS 204)',
    family: 'lattice',
    familyLabel: '✓ Lattice (Module-LWE/SIS)',
    status: 'NIST Final (Aug 2024, Level 3)',
    pk: 1952,
    sig: 3309,
    pkInWitness: true,
    note: 'Formerly Dilithium3 — higher security margin (NIST Level 3), preferred by many government profiles, at 5,261 bytes of key + signature per input.',
  },
  {
    id: 'shrincs-sl',
    name: 'SHRINCS (stateless fallback)',
    family: 'hash',
    familyLabel: '✓ Hash-based (SHA-256)',
    status: 'Bitcoin research draft',
    pk: 48,
    sig: 5800,
    pkInWitness: true,
    note: 'If a SHRINCS wallet restores from seed without state (or reuses a backup), it safely falls back to a stateless ~5.8 KB signature — avoiding catastrophic one-time key reuse while keeping hash-only assumptions.',
  },
  {
    id: 'slhdsa128s',
    name: 'SLH-DSA-128s (FIPS 205)',
    family: 'hash',
    familyLabel: '✓ Hash-based (stateless)',
    status: 'NIST Final (Aug 2024, Level 1)',
    pk: 32,
    sig: 7856,
    pkInWitness: true,
    note: 'Formerly SPHINCS+. Most conservative security assumption in all of PQC — relies ONLY on hash functions, zero lattice assumptions, tiny 32-byte public key, completely stateless. Heavyweight 7,856-byte signatures shrink block throughput ~16×.',
  },
];

/**
 * Estimate Bitcoin transaction size (vbytes) and max throughput in a 1,000,000 vbyte (4 MWU) block,
 * assuming standard 75% SegWit witness discount (1 WU per witness byte, 4 WU per base byte).
 */
function blockStats(scheme, inputs = 1) {
  const baseBytes = inputs === 1 ? 110 : 151; // 1-in 2-out or 2-in 2-out non-witness bytes
  const witPerIn = (scheme.pkInWitness ? scheme.pk : 0) + scheme.sig + 4;
  const vbytes = baseBytes + (inputs * witPerIn) / 4;
  const txPerBlock = Math.floor(1_000_000 / vbytes);
  const tps = txPerBlock / 600;
  return { vbytes: Math.round(vbytes), txPerBlock, tps, totalBytes: scheme.pk + scheme.sig };
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  let metric = 'total'; // 'total' | 'sig' | 'pk' | 'tps'
  let scale = 'linear'; // 'linear' | 'log'
  let filter = 'all';   // 'all' | 'ecc' | 'lattice' | 'hash'
  let inputs = 1;       // 1 or 2 inputs per tx
  let selectedId = 'mldsa44';

  const makeGroup = (items, getActive, setActive, ariaLabel) => {
    const btns = items.map(({ key, label }) => {
      const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(getActive() === key), text: label });
      b.addEventListener('click', () => { setActive(key); render(); });
      return { key, b };
    });
    return {
      el: el('div', { class: 'controls', role: 'group', 'aria-label': ariaLabel }, ...btns.map((x) => x.b)),
      sync: () => btns.forEach(({ key, b }) => b.setAttribute('aria-pressed', String(getActive() === key))),
    };
  };

  const gMetric = makeGroup([
    { key: 'total', label: 'Key + Signature (bytes)' },
    { key: 'sig', label: 'Signature only' },
    { key: 'pk', label: 'Public key only' },
    { key: 'tps', label: 'Est. Bitcoin TPS' },
  ], () => metric, (v) => { metric = v; }, 'Comparison metric');

  const gOpts = makeGroup([
    { key: 'linear', label: 'Linear scale' },
    { key: 'log', label: 'Log scale' },
  ], () => scale, (v) => { scale = v; }, 'Chart scale');

  const gFilter = makeGroup([
    { key: 'all', label: 'All schemes' },
    { key: 'ecc', label: 'Elliptic curve' },
    { key: 'lattice', label: 'Lattice' },
    { key: 'hash', label: 'Hash-based' },
  ], () => filter, (v) => { filter = v; }, 'Filter by math assumption');

  const txToggle = el('button', { type: 'button', class: 'btn', text: 'Tx model: 1-in, 2-out' });
  txToggle.addEventListener('click', () => {
    inputs = inputs === 1 ? 2 : 1;
    txToggle.textContent = `Tx model: ${inputs}-in, 2-out`;
    render();
  });

  const row2 = el('div', { class: 'controls' }, gOpts.el, txToggle);

  const barsBox = el('div', { class: 'bars-box' });
  const tbody = el('tbody');
  const table = el('table', { class: 'cmp-tbl' },
    el('thead', {}, el('tr', {},
      el('th', { scope: 'col', text: 'Scheme' }),
      el('th', { scope: 'col', text: 'Assumption' }),
      el('th', { scope: 'col', text: 'Pubkey' }),
      el('th', { scope: 'col', text: 'Signature' }),
      el('th', { scope: 'col', text: 'Est. tx/block' }),
      el('th', { scope: 'col', text: 'Est. TPS' }))),
    tbody);
  const tableWrap = el('div', { class: 'table-wrap' }, table);
  const detail = el('div', { class: 'detail', 'aria-live': 'polite' });
  const foot = el('p', {
    class: 'foot',
    text: 'Throughput model: 4,000,000 weight units (1,000,000 vbytes) per 10-minute block with SegWit\'s 75% witness discount (1 WU/witness byte, 4 WU/base byte). Real-world mixed blocks vary.',
  });

  host.append(el('div', { class: 'w-pqcmp' }, gMetric.el, row2, gFilter.el, barsBox, tableWrap, detail, foot));

  function visibleSchemes() {
    return filter === 'all' ? SCHEMES : SCHEMES.filter((s) => s.family === filter);
  }

  function pctOf(val, maxVal) {
    if (val <= 0 || maxVal <= 0) return 0;
    if (scale === 'log') {
      return (Math.log10(val + 1) / Math.log10(maxVal + 1)) * 100;
    }
    return (val / maxVal) * 100;
  }

  function render() {
    gMetric.sync();
    gOpts.sync();
    gFilter.sync();

    const list = visibleSchemes();
    if (!list.some((s) => s.id === selectedId) && list.length) selectedId = list[0].id;

    // Determine max for scaling
    const vals = list.map((s) => {
      const st = blockStats(s, inputs);
      if (metric === 'total') return s.pk + s.sig;
      if (metric === 'sig') return s.sig;
      if (metric === 'pk') return s.pk;
      return st.tps;
    });
    const maxVal = Math.max(...vals, 1);

    // Render bars
    const barItems = list.map((s) => {
      const st = blockStats(s, inputs);
      let labelVal = '';
      const segs = [];
      if (metric === 'total') {
        const tot = s.pk + s.sig;
        const wTot = Math.max(1.5, pctOf(tot, maxVal));
        const pkShare = (s.pk / tot) * wTot;
        const sigShare = (s.sig / tot) * wTot;
        labelVal = `${tot.toLocaleString('en-US')} B (${s.pk.toLocaleString('en-US')} pk + ${s.sig.toLocaleString('en-US')} sig)`;
        segs.push(
          el('div', { class: 'seg-pk', style: `width:${pkShare.toFixed(2)}%` }),
          el('div', { class: `seg-sig ${s.family}`, style: `width:${sigShare.toFixed(2)}%` }),
        );
      } else if (metric === 'sig') {
        const w = Math.max(1.5, pctOf(s.sig, maxVal));
        labelVal = `${s.sig.toLocaleString('en-US')} B (${(s.sig / 64).toFixed(1)}× Schnorr)`;
        segs.push(el('div', { class: `seg-sig ${s.family}`, style: `width:${w.toFixed(2)}%` }));
      } else if (metric === 'pk') {
        const w = Math.max(1.5, pctOf(s.pk, maxVal));
        labelVal = `${s.pk.toLocaleString('en-US')} B`;
        segs.push(el('div', { class: 'seg-pk', style: `width:${w.toFixed(2)}%` }));
      } else {
        const w = Math.max(2, pctOf(st.tps, maxVal));
        labelVal = `${st.tps.toFixed(1)} TPS (~${st.txPerBlock.toLocaleString('en-US')} tx/block · ${st.vbytes} vB/tx)`;
        segs.push(el('div', { class: 'seg-tps', style: `width:${w.toFixed(2)}%` }));
      }

      return el('div', { class: 'bar-item' },
        el('div', { class: 'bar-head' },
          el('strong', { text: s.name }),
          el('span', { class: 'mono', text: labelVal })),
        el('div', { class: 'track', role: 'img', 'aria-label': `${s.name}: ${labelVal}` }, ...segs));
    });

    const legend = el('div', { class: 'legend' });
    legend.innerHTML = metric === 'tps'
      ? '<span><span class="swatch" style="background:var(--accent)"></span>Higher TPS = more transactions fit in a 4 MWU Bitcoin block</span>'
      : '<span><span class="swatch" style="background:var(--c-classical);opacity:.75"></span>Public key</span>'
        + '<span><span class="swatch" style="background:var(--c-danger)"></span>Elliptic curve sig (broken by Shor)</span>'
        + '<span><span class="swatch" style="background:var(--c-pq)"></span>Lattice sig</span>'
        + '<span><span class="swatch" style="background:var(--c-quantum)"></span>Hash-based sig</span>';

    barsBox.replaceChildren(...barItems, legend);

    // Render table
    tbody.replaceChildren(...list.map((s, idx) => {
      const st = blockStats(s, inputs);
      const tr = el('tr', {
        tabindex: '0',
        'aria-selected': String(s.id === selectedId),
      },
      el('td', {}, el('strong', { text: s.name })),
      el('td', {}, el('span', { class: `pill ${s.family}`, text: s.familyLabel })),
      el('td', { class: 'mono', text: `${s.pk.toLocaleString('en-US')} B` }),
      el('td', { class: 'mono', text: `${s.sig.toLocaleString('en-US')} B` }),
      el('td', { class: 'mono', text: st.txPerBlock.toLocaleString('en-US') }),
      el('td', { class: 'mono', text: st.tps.toFixed(1) }));

      tr.addEventListener('click', () => { selectedId = s.id; render(); });
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectedId = s.id; render(); }
        else if (e.key === 'ArrowDown') {
          e.preventDefault();
          const next = Math.min(list.length - 1, idx + 1);
          selectedId = list[next].id; render(); tbody.children[next].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prev = Math.max(0, idx - 1);
          selectedId = list[prev].id; render(); tbody.children[prev].focus();
        }
      });
      return tr;
    }));

    // Render selected scheme detail
    const sel = list.find((s) => s.id === selectedId) || list[0];
    if (sel) {
      const st = blockStats(sel, inputs);
      const schnorrSt = blockStats(SCHEMES[0], inputs);
      const drop = (schnorrSt.tps / st.tps).toFixed(1);
      detail.replaceChildren(
        el('h4', { text: `${sel.name} — ${sel.status}` }),
        el('p', { text: sel.note }),
        el('p', {},
          el('strong', { text: 'Block-space impact: ' }),
          `A ${inputs}-in, 2-out spend is ~${st.vbytes} vB (~${st.txPerBlock.toLocaleString('en-US')} tx/block, ~${st.tps.toFixed(1)} TPS) — `
          + (sel.id === 'schnorr' ? 'the current baseline.' : `roughly ${drop}× lower throughput than Schnorr P2TR under current block weight rules.`)));
    }
  }

  render();
}
