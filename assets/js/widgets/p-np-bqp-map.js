/**
 * Widget: p-np-bqp-map. Interactive complexity-class map (P, NP, NP-complete, BQP, PSPACE)
 * with clickable problem cards showing why BQP breaks factoring & discrete log without
 * being believed to contain NP-complete or breaking SHA-256.
 */

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-pnpbqp-style';
const CSS = `
.w-map .layout { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
.w-map svg { width: 100%; height: auto; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; }
.w-map .reg-pspace { fill: var(--bg-sunk); stroke: var(--border); stroke-width: 1.5; }
.w-map .reg-np { fill: color-mix(in srgb, var(--c-classical-bg) 85%, transparent); stroke: var(--c-classical); stroke-width: 2; }
.w-map .reg-npc { fill: color-mix(in srgb, var(--c-danger-bg) 82%, transparent); stroke: var(--c-danger); stroke-width: 2; stroke-dasharray: 5 4; }
.w-map .reg-bqp { fill: color-mix(in srgb, var(--c-quantum-bg) 78%, transparent); stroke: var(--c-quantum); stroke-width: 2.5; }
.w-map .reg-p { fill: color-mix(in srgb, var(--c-pq-bg) 90%, transparent); stroke: var(--c-pq); stroke-width: 2; }
.w-map .reg-lbl { font-family: var(--font-ui); font-weight: 700; font-size: 13px; fill: var(--fg); }
.w-map .reg-sub { font-family: var(--font-ui); font-size: 10.5px; fill: var(--fg-muted); }
.w-map .pt-btn { cursor: pointer; }
.w-map .pt-dot { stroke: var(--bg-elev); stroke-width: 2; transition: r .15s ease; }
.w-map .pt-ring { fill: none; stroke: var(--accent); stroke-width: 2.5; }
.w-map .pt-txt { font-family: var(--font-ui); font-size: 11px; font-weight: 650; fill: var(--fg); }
.w-map .cards { display: flex; flex-wrap: wrap; gap: .45rem; margin-bottom: .75rem; }
.w-map .prob-btn { font-size: .88rem; min-height: 2.75rem; padding: .35rem .7rem; text-align: left; }
.w-map .prob-btn[aria-pressed="true"] { border-color: var(--accent); background: var(--bg-elev); box-shadow: inset 0 0 0 1.5px var(--accent); }
.w-map .detail { background: var(--bg); border: 1px solid var(--border); border-left: 4px solid var(--c-quantum); border-radius: 8px; padding: .8rem .95rem; }
.w-map .detail.cls-p { border-left-color: var(--c-pq); }
.w-map .detail.cls-bqp { border-left-color: var(--c-quantum); }
.w-map .detail.cls-np { border-left-color: var(--c-classical); }
.w-map .detail.cls-npc { border-left-color: var(--c-danger); }
.w-map .detail h4 { margin: 0 0 .35rem; font-size: 1.05rem; }
.w-map .detail .cls-tag { display: inline-block; font-family: var(--font-mono); font-size: .78rem; font-weight: 700; padding: .12rem .5rem; border-radius: 999px; border: 1px solid var(--border); margin-bottom: .5rem; }
.w-map .detail dl { margin: .45rem 0 0; display: grid; grid-template-columns: auto 1fr; gap: .3rem .75rem; font-size: .92rem; }
.w-map .detail dt { color: var(--fg-muted); font-weight: 650; }
.w-map .detail dd { margin: 0; }
.w-map .caveat { font-size: .84rem; color: var(--fg-muted); margin: .6rem 0 0; }
@media (max-width: 740px) { .w-map .layout { grid-template-columns: 1fr; } }
`;

let uid = 0;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

function svg(tag, attrs = {}) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

const PROBLEMS = [
  {
    id: 'sort',
    name: 'Sorting a list',
    short: 'Sorting',
    cls: 'P (inside both NP and BQP)',
    clsStyle: 'cls-p',
    color: 'var(--c-pq)',
    x: 185,
    y: 205,
    classical: 'Fast: O(n log n) comparisons.',
    quantum: 'No exponential speedup needed — already easy classically.',
    summary: 'Everything in P is automatically in BQP: a quantum computer can simulate any classical circuit without overhead.',
    btc: 'Everyday node operations (sorting transactions, checking block structure) stay classical.',
  },
  {
    id: 'factor',
    name: 'Integer factoring (RSA)',
    short: 'Factoring',
    cls: 'NP ∩ BQP (believed outside P)',
    clsStyle: 'cls-bqp',
    color: 'var(--c-quantum)',
    x: 208,
    y: 148,
    classical: 'Sub-exponential (GNFS): infeasible for 2048-bit numbers.',
    quantum: 'Polynomial time via Shor’s algorithm (period finding + QFT).',
    summary: 'Factoring has deep algebraic periodicity that interference can amplify. It is NOT thought to be NP-complete.',
    btc: 'Bitcoin does not use RSA — HTTPS, SSH, and PGP keys do.',
  },
  {
    id: 'dlog',
    name: 'Discrete log / secp256k1',
    short: 'Discrete log',
    cls: 'NP ∩ BQP (believed outside P)',
    clsStyle: 'cls-bqp',
    color: 'var(--c-quantum)',
    x: 162,
    y: 146,
    classical: 'Exponential on elliptic curves: ~2¹²⁸ steps for 256-bit keys.',
    quantum: 'Polynomial time via Shor’s algorithm (2-D hidden period).',
    summary: 'Just like factoring, the elliptic-curve discrete log hides a clean periodic structure inside a commutative group.',
    btc: 'Direct hit on Bitcoin’s ECDSA and Schnorr signatures whenever a public key is exposed on-chain.',
  },
  {
    id: 'sha256',
    name: 'SHA-256 preimage',
    short: 'SHA-256',
    cls: 'NP (search) — believed outside BQP',
    clsStyle: 'cls-np',
    color: 'var(--c-classical)',
    x: 105,
    y: 136,
    classical: 'Brute force: ~2²⁵⁶ hash evaluations.',
    quantum: 'Grover search: ~2¹²⁸ evaluations (only a square-root speedup!).',
    summary: 'A good hash function destroys algebraic structure, leaving only unstructured search — where quantum computers cannot beat √N.',
    btc: 'Bitcoin mining and P2PKH/P2WPKH address hashes remain strong against quantum computers (Chapter 11).',
  },
  {
    id: 'sat',
    name: '3-SAT',
    short: '3-SAT',
    cls: 'NP-complete (believed outside BQP)',
    clsStyle: 'cls-npc',
    color: 'var(--c-danger)',
    x: 112,
    y: 78,
    classical: 'Exponential in the worst case (no polynomial algorithm known).',
    quantum: 'No exponential speedup known; Grover gives at most √N.',
    summary: 'The canonical NP-complete problem. Most complexity theorists strongly believe NP-complete problems are NOT in BQP.',
    btc: 'Debunks the myth that “quantum computers try every solution at once and solve all hard math.”',
  },
  {
    id: 'tsp',
    name: 'Travelling Salesperson (TSP)',
    short: 'TSP',
    cls: 'NP-complete (believed outside BQP)',
    clsStyle: 'cls-npc',
    color: 'var(--c-danger)',
    x: 192,
    y: 78,
    classical: 'Exponential worst case (O(n² 2ⁿ) dynamic programming).',
    quantum: 'At most modest polynomial / quadratic speedups over brute force.',
    summary: 'Another NP-complete problem often cited in hype articles. Quantum hardware does not make worst-case routing easy.',
    btc: 'Good sanity check when reading quantum headlines: ask whether the problem has hidden periodic structure.',
  },
  {
    id: 'chem',
    name: 'Quantum chemistry simulation',
    short: 'Quantum chem',
    cls: 'BQP (believed outside NP!)',
    clsStyle: 'cls-bqp',
    color: 'var(--c-quantum)',
    x: 312,
    y: 168,
    classical: 'Exponential in the number of entangled electrons/orbitals.',
    quantum: 'Native polynomial-time simulation on a quantum processor.',
    summary: 'Richard Feynman’s 1981 motivation: simulating quantum mechanics with quantum hardware sits in BQP — and may not even be in NP.',
    btc: 'Not a threat to cryptography; likely the main positive scientific payoff of fault-tolerant quantum machines.',
  },
];

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wmap${++uid}`;
  let activeId = 'dlog';

  // ---------- SVG Euler / Venn diagram ----------
  const mapSvg = svg('svg', { viewBox: '0 0 400 280', role: 'img', 'aria-labelledby': `${id}-title` });
  const mapTitle = svg('title', { id: `${id}-title` });
  mapTitle.textContent =
    'Conjectured map of complexity classes inside PSPACE: P sits inside the overlap of NP and BQP; Factoring and Discrete Log sit in NP intersect BQP; SHA-256 sits in NP outside BQP; 3-SAT and TSP sit in NP-complete outside BQP; Quantum chemistry sits in BQP outside NP.';

  const pspace = svg('rect', { class: 'reg-pspace', x: 10, y: 10, width: 380, height: 260, rx: 14 });
  const pspaceLbl = svg('text', { class: 'reg-sub', x: 24, y: 28 });
  pspaceLbl.textContent = 'PSPACE (solvable with polynomial memory)';

  // NP ellipse (left-center)
  const npEll = svg('ellipse', { class: 'reg-np', cx: 158, cy: 150, rx: 112, ry: 104 });
  const npLbl = svg('text', { class: 'reg-lbl', x: 64, y: 214 });
  npLbl.textContent = 'NP';

  // NP-complete cap at top of NP (outside BQP!)
  const npcEll = svg('ellipse', { class: 'reg-npc', cx: 154, cy: 78, rx: 78, ry: 27 });
  const npcLbl = svg('text', { class: 'reg-lbl', x: 154, y: 63, 'text-anchor': 'middle' });
  npcLbl.textContent = 'NP-complete';

  // BQP ellipse (right-center, overlapping P + factoring/dlog, avoiding NP-complete, extending outside NP)
  const bqpEll = svg('ellipse', { class: 'reg-bqp', cx: 248, cy: 175, rx: 122, ry: 68 });
  const bqpLbl = svg('text', { class: 'reg-lbl', x: 325, y: 128, 'text-anchor': 'middle' });
  bqpLbl.textContent = 'BQP';
  const bqpSub = svg('text', { class: 'reg-sub', x: 325, y: 141, 'text-anchor': 'middle' });
  bqpSub.textContent = '(quantum poly-time)';

  // P ellipse inside NP ∩ BQP
  const pEll = svg('ellipse', { class: 'reg-p', cx: 185, cy: 205, rx: 52, ry: 28 });
  const pLbl = svg('text', { class: 'reg-lbl', x: 145, y: 209 });
  pLbl.textContent = 'P';

  const conjNote = svg('text', { class: 'reg-sub', x: 200, y: 262, 'text-anchor': 'middle' });
  conjNote.textContent = 'Standard conjectured picture (exact separations unproven)';

  mapSvg.append(mapTitle, pspace, pspaceLbl, npEll, bqpEll, npcEll, pEll, npLbl, npcLbl, bqpLbl, bqpSub, pLbl, conjNote);

  const ptElements = new Map();
  for (const p of PROBLEMS) {
    const g = svg('g', {
      class: 'pt-btn',
      tabindex: '0',
      role: 'button',
      'aria-label': `Inspect ${p.name}`,
    });
    const ring = svg('circle', { class: 'pt-ring', cx: p.x, cy: p.y, r: 10, opacity: '0' });
    const dot = svg('circle', { class: 'pt-dot', cx: p.x, cy: p.y, r: 5.5, fill: p.color });
    const txt = svg('text', { class: 'pt-txt', x: p.x, y: p.y + 16, 'text-anchor': 'middle' });
    txt.textContent = p.short;
    g.append(ring, dot, txt);
    const select = () => {
      activeId = p.id;
      render();
    };
    g.addEventListener('click', select);
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        select();
      }
    });
    mapSvg.append(g);
    ptElements.set(p.id, { ring, dot });
  }

  // ---------- Problem cards & detail panel ----------
  const cardBtns = PROBLEMS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn prob-btn', text: p.name, 'aria-pressed': String(p.id === activeId) });
    b.addEventListener('click', () => {
      activeId = p.id;
      render();
    });
    return b;
  });
  const cardsRow = el('div', { class: 'cards', role: 'group', 'aria-label': 'Choose a computational problem' }, ...cardBtns);

  const detail = el('div', { class: 'detail', 'aria-live': 'polite' });
  const rightCol = el('div', {}, cardsRow, detail);
  const layout = el('div', { class: 'layout' }, mapSvg, rightCol);
  const caveat = el('p', {
    class: 'caveat',
    text: 'Note: computer scientists have proven P ⊆ BQP ⊆ PSPACE, while P ≠ NP and NP-complete ⊈ BQP are widely believed conjectures backed by strong oracle lower bounds (like BBBV).',
  });

  host.append(el('div', { class: 'w-map' }, layout, caveat));

  function render() {
    const p = PROBLEMS.find((item) => item.id === activeId) || PROBLEMS[0];
    cardBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(PROBLEMS[i].id === p.id)));
    for (const item of PROBLEMS) {
      const { ring, dot } = ptElements.get(item.id);
      const on = item.id === p.id;
      ring.setAttribute('opacity', on ? '1' : '0');
      dot.setAttribute('r', on ? '7' : '5.5');
    }

    detail.className = `detail ${p.clsStyle}`;
    detail.replaceChildren(
      el('h4', { text: p.name }),
      el('span', { class: 'cls-tag', text: p.cls }),
      el('p', { text: p.summary }),
      el(
        'dl',
        {},
        el('dt', { text: 'Classical:' }),
        el('dd', { text: p.classical }),
        el('dt', { text: 'Quantum:' }),
        el('dd', { text: p.quantum }),
        el('dt', { text: 'Bitcoin:' }),
        el('dd', { text: p.btc }),
      ),
    );
  }

  render();
}
