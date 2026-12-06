/**
 * Widget: scare-decoded. Decodes the December 2026 "quantum scare" from data/state-of-play.json.
 * Separates headline panic from what each announcement actually said, with primary source links
 * and an as-of date.
 */

const STYLE_ID = 'w-scare-style';
const DATA_URL = new URL('../../../data/state-of-play.json', import.meta.url);
const CSS = `
.w-scare .filters { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .75rem; }
.w-scare .filters .btn { font-size: .9rem; font-weight: 550; }
.w-scare .filters .btn[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--bg-elev); }
.w-scare .cards { display: grid; gap: .75rem; }
.w-scare .card {
  border: 1px solid var(--border);
  border-left: 4px solid var(--c-classical);
  border-radius: 8px;
  padding: .8rem 1rem;
  background: var(--bg);
}
.w-scare .card.quantum { border-left-color: var(--c-quantum); }
.w-scare .card.pq { border-left-color: var(--c-pq); }
.w-scare .card.danger { border-left-color: var(--c-danger); }
.w-scare .card-head { display: flex; flex-wrap: wrap; gap: .4rem .7rem; align-items: center; margin-bottom: .4rem; font-size: .88rem; }
.w-scare .date { font-family: var(--font-mono); font-weight: 700; color: var(--fg); }
.w-scare .badge { font-size: .75rem; font-weight: 650; padding: .1rem .5rem; border-radius: 999px; border: 1px solid var(--border); color: var(--fg-muted); }
.w-scare .badge.none { color: var(--c-pq); border-color: color-mix(in srgb, var(--c-pq) 45%, var(--border)); }
.w-scare .badge.plan { color: var(--c-classical); border-color: color-mix(in srgb, var(--c-classical) 45%, var(--border)); }
.w-scare .card h4 { margin: .1rem 0 .4rem; font-size: 1.02rem; }
.w-scare .card p { margin: .35rem 0; font-size: .95rem; line-height: 1.5; }
.w-scare .card .reality { background: var(--bg-sunk); border-radius: 6px; padding: .5rem .7rem; margin-top: .45rem; }
.w-scare .card .src { font-size: .85rem; color: var(--fg-muted); margin-top: .45rem; }
.w-scare .asof { font-size: .84rem; color: var(--fg-muted); margin: .75rem 0 0; }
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

  const devStmt = data.bitcoinProposals.find((p) => p.id === 'dev-statement-2026-12');
  const googlePaper = data.quantumResourceEstimates.find((e) => e.target.includes('secp256k1') && e.who.includes('Google'));

  const items = [
    {
      id: 'lattice',
      category: 'scare',
      track: 'quantum',
      date: data.december2026Scare[0].date,
      title: 'Anthropic publishes a quantum algorithm against structured lattices',
      verdict: 'Not secp256k1 · "Galactic"',
      verdictClass: 'none',
      what: data.december2026Scare[0].event,
      reality: data.december2026Scare[0].reality,
      source: data.december2026Scare[0].source,
      sourceLabel: 'CIRG technical statement',
      confidence: data.december2026Scare[0].confidence,
    },
    {
      id: 'nsa',
      category: 'scare',
      track: 'classical',
      date: data.december2026Scare[1].date,
      title: 'Joint ONCD / NSA / CISA statement on AI-assisted math & PQC',
      verdict: 'No immediate threat named',
      verdictClass: 'plan',
      what: data.december2026Scare[1].event,
      reality: data.december2026Scare[1].reality,
      source: data.december2026Scare[1].source,
      sourceLabel: 'CISA joint statement',
      confidence: data.december2026Scare[1].confidence,
    },
    ...(devStmt ? [{
      id: 'devs',
      category: 'bitcoin',
      track: 'pq',
      date: devStmt.date || '2026-12-03',
      title: 'Nine Bitcoin developers prioritize post-quantum signatures',
      verdict: 'Proactive · No concrete attack',
      verdictClass: 'plan',
      what: devStmt.summary,
      reality: 'Developers explicitly note they are "not aware of any concrete attacks" — they want a clean upgrade path ready years before hardware catches up.',
      source: devStmt.source,
      sourceLabel: 'Delving Bitcoin joint statement',
      confidence: devStmt.confidence,
    }] : []),
    ...(googlePaper ? [{
      id: 'google',
      category: 'bitcoin',
      track: 'danger',
      date: googlePaper.date,
      title: 'Earlier driver: Google Quantum AI cuts secp256k1 resource estimate',
      verdict: 'Real future target · Hardware far off',
      verdictClass: 'plan',
      what: `Estimated ${googlePaper.logicalQubits} logical qubits (${googlePaper.physicalQubits}) could break a Bitcoin key in ${googlePaper.time}.`,
      reality: `This is why engineers take migration seriously — yet today's hardware is around ~100 logical qubits and the largest quantum ECC break is ${data.largestQuantumEccBreak.bits} bits (Bitcoin uses 256).`,
      source: googlePaper.source,
      sourceLabel: 'arXiv:2603.28846',
      confidence: googlePaper.confidence,
    }] : []),
  ];

  const filters = [
    { key: 'all', label: 'All events (4)' },
    { key: 'scare', label: 'Dec 2026 headlines' },
    { key: 'bitcoin', label: 'Bitcoin-specific' },
  ];
  let active = 'all';

  const filterBar = el('div', { class: 'filters', role: 'group', 'aria-label': 'Filter events' });
  const cardsEl = el('div', { class: 'cards' });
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
    const shown = active === 'all' ? items : items.filter((it) => it.category === active);
    cardsEl.replaceChildren(...shown.map((it) => {
      const link = el('a', { href: it.source, rel: 'noopener', target: '_blank', text: it.sourceLabel });
      return el('article', { class: `card ${it.track}` },
        el('div', { class: 'card-head' },
          el('span', { class: 'date', text: it.date }),
          el('span', { class: `badge ${it.verdictClass}`, text: it.verdict }),
          el('span', { class: 'badge', text: `source: ${it.confidence}` })),
        el('h4', { text: it.title }),
        el('p', {}, el('strong', { text: 'What happened: ' }), it.what),
        el('p', { class: 'reality' }, el('strong', { text: 'What it actually means: ' }), it.reality),
        el('p', { class: 'src' }, 'Source: ', link));
    }));
    readout.textContent = `Showing ${shown.length} of ${items.length} dated events from data/state-of-play.json (as of ${data.asOf}).`;
  }

  host.append(el('div', { class: 'w-scare' }, filterBar, cardsEl, readout));
  render();
}
