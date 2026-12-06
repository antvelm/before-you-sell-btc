/**
 * Widget: bip-timeline. Filterable tracker of Bitcoin post-quantum upgrade proposals
 * (BIP-360, BIP-361, SHRINCS, Dec 2026 dev statement) and NIST post-quantum standards
 * (FIPS 203–206, HQC), loaded live from data/state-of-play.json.
 */

const STYLE_ID = 'w-biptime-style';
const DATA_URL = new URL('../../../data/state-of-play.json', import.meta.url);

const CSS = `
.w-biptime .filters {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem;
  margin-bottom: .85rem;
}
.w-biptime .filters .btn { font-size: .88rem; font-weight: 550; }
.w-biptime .filters .btn[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
  background: var(--bg-elev);
}
.w-biptime .list {
  display: grid;
  gap: .75rem;
}
.w-biptime .card {
  border: 1px solid var(--border);
  border-left: 4px solid var(--c-pq);
  border-radius: 8px;
  padding: .85rem 1rem;
  background: var(--bg);
}
.w-biptime .card.btc { border-left-color: var(--accent); }
.w-biptime .card.nist { border-left-color: var(--c-pq); }
.w-biptime .head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .35rem .55rem;
  margin-bottom: .35rem;
}
.w-biptime .id-pill {
  font-family: var(--font-mono);
  font-weight: 700;
  font-size: .84rem;
  padding: .1rem .5rem;
  border-radius: 6px;
  background: var(--bg-sunk);
  border: 1px solid var(--border);
}
.w-biptime .badge {
  font-size: .75rem;
  font-weight: 650;
  padding: .1rem .5rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  color: var(--fg-muted);
}
.w-biptime .badge.final { color: var(--c-pq); border-color: color-mix(in srgb, var(--c-pq) 45%, var(--border)); background: var(--c-pq-bg); }
.w-biptime .badge.draft { color: var(--c-classical); border-color: color-mix(in srgb, var(--c-classical) 45%, var(--border)); background: var(--c-classical-bg); }
.w-biptime .badge.pending { color: var(--c-quantum); border-color: color-mix(in srgb, var(--c-quantum) 45%, var(--border)); background: var(--c-quantum-bg); }
.w-biptime .badge.primary { color: var(--c-pq); border-color: color-mix(in srgb, var(--c-pq) 40%, var(--border)); }
.w-biptime .card h4 { margin: .15rem 0 .35rem; font-size: 1.02rem; }
.w-biptime .card p { margin: .3rem 0; font-size: .94rem; line-height: 1.5; }
.w-biptime .card .meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: .4rem 1rem;
  margin-top: .5rem;
  font-size: .85rem;
  color: var(--fg-muted);
}
.w-biptime .asof {
  font-size: .84rem;
  color: var(--fg-muted);
  margin: .8rem 0 0;
}
`;

const NIST_NOTES = {
  'FIPS 203': 'Lattice-based key-encapsulation mechanism (ML-KEM / Kyber). Protects encrypted connections (TLS, messaging) against harvest-now decrypt-later; Bitcoin does not use KEMs on-chain.',
  'FIPS 204': 'Lattice-based digital signature (ML-DSA / Dilithium). Named as a candidate in BIP-360, with signatures ~2.4–4.6 KB (vs 64 B Schnorr).',
  'FIPS 205': 'Stateless hash-based digital signature (SLH-DSA / SPHINCS+). Conservative security — relies only on hash functions like SHA-256 — at the cost of ~8 KB+ signatures.',
  'FIPS 206': 'NTRU-lattice digital signature (FN-DSA / Falcon). Smaller signatures (~666 B) than ML-DSA, but tricky floating-point signing; NIST published a fixed-point plan in Sep 2026.',
  'HQC': 'Code-based backup key-encapsulation mechanism selected by NIST so encryption does not depend solely on lattice hardness assumptions.',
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

function classifyStatus(statusText) {
  const s = (statusText || '').toLowerCase();
  if (s.includes('final')) return { cls: 'final', icon: '✓', isFinal: true };
  if (s.includes('statement')) return { cls: 'final', icon: '⚑', isFinal: true };
  if (s.includes('selected')) return { cls: 'pending', icon: '◔', isFinal: false };
  if (s.includes('not yet')) return { cls: 'pending', icon: '○', isFinal: false };
  return { cls: 'draft', icon: '◐', isFinal: false };
}

export async function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error(`Failed to load state-of-play.json (${res.status})`);
  const data = await res.json();

  const items = [
    ...(data.bitcoinProposals || []).map((p) => {
      const st = classifyStatus(p.status);
      return {
        group: 'btc',
        groupLabel: 'Bitcoin',
        id: p.id,
        name: p.name,
        status: p.status,
        statusCls: st.cls,
        statusIcon: st.icon,
        isFinal: st.isFinal,
        date: p.date || 'Active draft',
        summary: p.summary,
        source: p.source,
        confidence: p.confidence || 'primary',
      };
    }),
    ...(data.nistStandards || []).map((n) => {
      const st = classifyStatus(n.status);
      return {
        group: 'nist',
        groupLabel: 'NIST PQC',
        id: n.id,
        name: n.name,
        status: n.status,
        statusCls: st.cls,
        statusIcon: st.icon,
        isFinal: st.isFinal,
        date: n.date || 'TBD',
        summary: NIST_NOTES[n.id] || 'NIST post-quantum cryptography standard.',
        source: n.source,
        confidence: 'primary',
      };
    }),
  ];

  const filters = [
    { key: 'all', label: `All (${items.length})` },
    { key: 'btc', label: `Bitcoin proposals (${items.filter((i) => i.group === 'btc').length})` },
    { key: 'nist', label: `NIST standards (${items.filter((i) => i.group === 'nist').length})` },
    { key: 'final', label: 'Final / published' },
    { key: 'draft', label: 'Draft / pending' },
  ];

  let active = 'all';
  const filterBar = el('div', { class: 'filters', role: 'group', 'aria-label': 'Filter proposals and standards' });
  const listEl = el('div', { class: 'list' });
  const readout = el('p', { class: 'asof', 'aria-live': 'polite' });

  const filterBtns = filters.map((f) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(f.key === active), text: f.label });
    b.addEventListener('click', () => {
      active = f.key;
      filterBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(filters[i].key === active)));
      render();
    });
    filterBar.append(b);
    return b;
  });

  function render() {
    const shown = items.filter((it) => {
      if (active === 'all') return true;
      if (active === 'btc' || active === 'nist') return it.group === active;
      if (active === 'final') return it.isFinal;
      if (active === 'draft') return !it.isFinal;
      return true;
    });

    listEl.replaceChildren(...shown.map((it) => el('article', { class: `card ${it.group}` },
      el('div', { class: 'head' },
        el('span', { class: 'id-pill', text: it.id }),
        el('span', { class: 'badge', text: it.groupLabel }),
        el('span', { class: `badge ${it.statusCls}`, text: `${it.statusIcon} ${it.status}` }),
        el('span', { class: `badge ${it.confidence === 'primary' ? 'primary' : ''}`, text: `source: ${it.confidence}` })),
      el('h4', { text: it.name }),
      el('p', { text: it.summary }),
      el('div', { class: 'meta-row' },
        el('span', { text: `Date: ${it.date}` }),
        el('a', { href: it.source, rel: 'noopener', target: '_blank', text: 'Primary specification / announcement ↗' })))));

    readout.textContent = `Showing ${shown.length} of ${items.length} proposals and standards from data/state-of-play.json (as of ${data.asOf}).`;
  }

  host.append(el('div', { class: 'w-biptime' }, filterBar, listEl, readout));
  render();
}
