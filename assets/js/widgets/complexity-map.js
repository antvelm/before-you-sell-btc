/**
 * Widget: complexity-map. Interactive map of P, NP-intermediate, NP-complete, and NP.
 * Shows clickable/keyboard-focusable problem cards, explains worst-case vs. average-case
 * hardness for cryptography, and includes a "What if P = NP?" collapse toggle.
 */

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-cmap-style';
const CSS = `
.w-cmap { display: grid; gap: .9rem; }
.w-cmap .toolbar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
.w-cmap .toolbar button[aria-pressed="true"] {
  background: var(--c-danger-bg); border-color: var(--c-danger); color: var(--c-danger);
}
.w-cmap .layout { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
.w-cmap svg { width: 100%; height: auto; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; }
.w-cmap .region { transition: opacity .2s ease; }
.w-cmap .r-np { fill: var(--bg-sunk); stroke: var(--fg-muted); stroke-width: 2; }
.w-cmap .r-p { fill: var(--c-classical-bg); stroke: var(--c-classical); stroke-width: 2.5; }
.w-cmap .r-npi { fill: var(--c-quantum-bg); stroke: var(--c-quantum); stroke-width: 2.5; stroke-dasharray: 7 4; }
.w-cmap .r-npc { fill: var(--c-danger-bg); stroke: var(--c-danger); stroke-width: 2.5; stroke-dasharray: 3 3; }
.w-cmap .r-collapsed { fill: var(--c-danger-bg); stroke: var(--c-danger); stroke-width: 3; }
.w-cmap .r-label { font-family: var(--font-ui); font-weight: 700; fill: var(--fg); font-size: 13px; text-anchor: middle; }
.w-cmap .r-sub { font-family: var(--font-ui); fill: var(--fg-muted); font-size: 11px; text-anchor: middle; }
.w-cmap .dot-btn { cursor: pointer; }
.w-cmap .dot-btn circle { stroke: var(--bg-elev); stroke-width: 2; }
.w-cmap .dot-btn.active circle { stroke: var(--accent); stroke-width: 3.5; }
.w-cmap .dot-btn text { font-family: var(--font-ui); font-size: 11px; font-weight: 650; fill: var(--fg); }
.w-cmap .chips { display: flex; flex-wrap: wrap; gap: .4rem; }
.w-cmap .pchip {
  font: inherit; font-size: .88rem; font-weight: 600; min-height: 2.75rem; padding: .3rem .65rem;
  border-radius: 8px; border: 1px solid var(--border); background: var(--bg); color: var(--fg);
  cursor: pointer; display: inline-flex; align-items: center; gap: .35rem;
}
.w-cmap .pchip[aria-pressed="true"] {
  border-width: 2px; border-color: var(--accent); background: var(--bg-sunk);
}
.w-cmap .pill {
  font-family: var(--font-mono); font-size: .72rem; font-weight: 700;
  padding: .08rem .35rem; border-radius: 4px; border: 1px solid currentColor;
}
.w-cmap .pill.p { color: var(--c-classical); background: var(--c-classical-bg); }
.w-cmap .pill.npi { color: var(--c-quantum); background: var(--c-quantum-bg); }
.w-cmap .pill.npc { color: var(--c-danger); background: var(--c-danger-bg); }
.w-cmap .inspector {
  border: 1px solid var(--border); border-radius: 8px; padding: .9rem;
  background: var(--bg); display: grid; gap: .55rem;
}
.w-cmap .inspector h4 { margin: 0; font-size: 1.08rem; display: flex; align-items: center; gap: .45rem; flex-wrap: wrap; }
.w-cmap .inspector p { margin: 0; font-size: .94rem; }
.w-cmap .inspector dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: .25rem .65rem; font-size: .88rem; }
.w-cmap .inspector dt { color: var(--fg-muted); font-weight: 600; }
.w-cmap .inspector dd { margin: 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
.w-cmap .crypto-box {
  border-radius: 6px; padding: .55rem .7rem; font-size: .9rem;
  background: var(--bg-sunk); border-left: 4px solid var(--accent);
}
.w-cmap .collapse-banner {
  border-radius: 8px; padding: .6rem .85rem; font-size: .92rem; font-weight: 600;
  background: var(--c-danger-bg); border: 1px solid var(--c-danger); color: var(--c-danger);
}
@media (max-width: 720px) {
  .w-cmap .layout { grid-template-columns: 1fr; }
}
`;

const PROBLEMS = [
  {
    id: 'gcd',
    name: 'Multiplication & GCD',
    zone: 'p',
    badge: 'P',
    cx: 120, cy: 236,
    summary: 'Given two 2048-bit numbers, multiply them or compute their greatest common divisor with Euclid’s algorithm.',
    verify: 'O(n²) or faster',
    classical: 'Polynomial — microseconds',
    quantum: 'Polynomial (no speedup needed)',
    crypto: 'Essential building block, NOT a hard problem. Cryptography needs operations in P for honest users (signing, verifying, multiplying p × q).',
  },
  {
    id: 'primality',
    name: 'Primality Testing',
    zone: 'p',
    badge: 'P',
    cx: 225, cy: 248,
    summary: 'Is this 300-digit number prime? Miller–Rabin answers in milliseconds; AKS proved it is strictly in P (2002).',
    verify: 'Polynomial (AKS / Miller–Rabin)',
    classical: 'Polynomial — milliseconds',
    quantum: 'Polynomial',
    crypto: 'Checking primality is easy, while finding the factors of a composite number is hard! That asymmetry lets Alice generate RSA primes fast.',
  },
  {
    id: 'factoring',
    name: 'Integer Factoring (RSA)',
    zone: 'npi',
    badge: 'NP-int',
    cx: 126, cy: 152,
    summary: 'Given N = p × q, recover the secret primes p and q. Believed to sit between P and NP-complete.',
    verify: '1 multiplication: O(n²)',
    classical: 'Sub-exponential (GNFS)',
    quantum: 'Polynomial! O(n³) via Shor',
    crypto: 'Average-case hard for random primes AND has rich algebraic structure (a trapdoor). That same structure lets Shor’s quantum algorithm break it.',
  },
  {
    id: 'dlog',
    name: 'Discrete Log / ECC (Bitcoin)',
    zone: 'npi',
    badge: 'NP-int',
    cx: 232, cy: 158,
    summary: 'Given a public key Q = k·G on secp256k1, find the 256-bit private key k. Backbone of Bitcoin signatures.',
    verify: '1 scalar multiply: ~1 ms',
    classical: 'Exponential on ECC: ~2^(n/2)',
    quantum: 'Polynomial! O(n³) via Shor',
    crypto: 'Random keys are hard on average (random self-reducibility!), which is why Bitcoin can safely pick keys at random — and why Shor’s algorithm targets it too.',
  },
  {
    id: 'subset',
    name: 'Subset Sum',
    zone: 'npc',
    badge: 'NP-C',
    cx: 128, cy: 76,
    summary: 'Given a list of integers and a target T, does some subset add up to T? Classic NP-complete puzzle.',
    verify: 'Add the chosen subset: O(n)',
    classical: 'Exponential in worst case',
    quantum: 'Still exponential (~2^(n/2) Grover)',
    crypto: 'Worst-case hard, NOT automatically safe for crypto! Early knapsack cryptosystems (Merkle–Hellman, 1978) added trapdoors that made typical keys easy to break.',
  },
  {
    id: 'sat',
    name: '3-SAT / Graph Coloring',
    zone: 'npc',
    badge: 'NP-C',
    cx: 236, cy: 80,
    summary: 'Find true/false assignments satisfying a Boolean formula. If ANY NP-complete problem enters P, ALL of NP collapses into P.',
    verify: 'Plug in values & evaluate: O(n)',
    classical: 'Exponential in worst case',
    quantum: 'Believed still exponential',
    crypto: 'Modern SAT solvers crush huge random instances in seconds! Cryptography needs average-case hardness (hard for almost every random key), not just worst-case traps.',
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
function svg(tag, attrs = {}) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  let selectedId = 'dlog';
  let collapsed = false;

  const collapseBtn = el('button', {
    type: 'button',
    class: 'btn',
    'aria-pressed': 'false',
    text: 'Toggle: What if P = NP?',
  });
  const collapseBanner = el('div', { class: 'collapse-banner', hidden: '' },
    '⚠ If P = NP: all three zones collapse into one! Every problem with an easy verifier becomes easy to solve — RSA, Bitcoin signatures, and all public-key cryptography break completely.');
  const toolbar = el('div', { class: 'toolbar' }, collapseBtn);

  // ---------- SVG diagram ----------
  const svgEl = svg('svg', { viewBox: '0 0 360 300', role: 'img', 'aria-label': 'Map of complexity classes P, NP-intermediate, and NP-complete inside NP' });

  const normalGroup = svg('g', { class: 'region' });
  normalGroup.append(
    // Outer NP
    svg('ellipse', { class: 'r-np', cx: 180, cy: 150, rx: 164, ry: 138 }),
    Object.assign(svg('text', { class: 'r-label', x: 312, y: 34 }), { textContent: 'NP' }),
    // NP-complete top dome
    svg('ellipse', { class: 'r-npc', cx: 180, cy: 76, rx: 112, ry: 44 }),
    Object.assign(svg('text', { class: 'r-label', x: 180, y: 52 }), { textContent: 'NP-complete' }),
    // NP-intermediate middle band
    svg('ellipse', { class: 'r-npi', cx: 180, cy: 155, rx: 122, ry: 34 }),
    Object.assign(svg('text', { class: 'r-label', x: 180, y: 136 }), { textContent: 'NP-intermediate (crypto lives here)' }),
    // P bottom
    svg('ellipse', { class: 'r-p', cx: 180, cy: 238, rx: 112, ry: 42 }),
    Object.assign(svg('text', { class: 'r-label', x: 180, y: 215 }), { textContent: 'P (fast to solve)' }),
  );

  const collapsedGroup = svg('g', { class: 'region', style: 'display:none' });
  collapsedGroup.append(
    svg('ellipse', { class: 'r-collapsed', cx: 180, cy: 150, rx: 154, ry: 126 }),
    Object.assign(svg('text', { class: 'r-label', x: 180, y: 46 }), { textContent: 'P = NP = NP-complete' }),
    Object.assign(svg('text', { class: 'r-sub', x: 180, y: 64 }), { textContent: 'Every verifiable puzzle is fast to solve — crypto collapses' }),
  );

  const dotsGroup = svg('g');
  const dotEls = new Map();
  const zoneColor = { p: 'var(--c-classical)', npi: 'var(--c-quantum)', npc: 'var(--c-danger)' };

  for (const p of PROBLEMS) {
    const g = svg('g', { class: 'dot-btn', 'data-id': p.id });
    const c = svg('circle', { cx: p.cx, cy: p.cy, r: 8, fill: zoneColor[p.zone] });
    const lbl = svg('text', { x: p.cx, y: p.cy + 20, 'text-anchor': 'middle' });
    lbl.textContent = p.name.split(' (')[0];
    g.append(c, lbl);
    g.addEventListener('click', () => select(p.id));
    dotsGroup.append(g);
    dotEls.set(p.id, g);
  }
  svgEl.append(normalGroup, collapsedGroup, dotsGroup);

  // ---------- keyboard-friendly chip buttons ----------
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Select a problem to inspect' });
  const chipEls = new Map();
  for (const p of PROBLEMS) {
    const pill = el('span', { class: `pill ${p.zone}`, text: p.badge });
    const btn = el('button', { type: 'button', class: 'pchip', 'aria-pressed': 'false' }, pill, p.name);
    btn.addEventListener('click', () => select(p.id));
    chips.append(btn);
    chipEls.set(p.id, btn);
  }

  // ---------- inspector ----------
  const inspTitle = el('h4');
  const inspDesc = el('p');
  const ddVerify = el('dd');
  const ddClassical = el('dd');
  const ddQuantum = el('dd');
  const inspDl = el('dl', {},
    el('dt', { text: 'Verify witness' }), ddVerify,
    el('dt', { text: 'Classical solve' }), ddClassical,
    el('dt', { text: 'Quantum solve' }), ddQuantum);
  const cryptoBox = el('div', { class: 'crypto-box' });
  const inspector = el('div', { class: 'inspector', 'aria-live': 'polite' }, inspTitle, inspDesc, inspDl, cryptoBox);

  const layout = el('div', { class: 'layout' }, svgEl, inspector);
  host.append(el('div', { class: 'w-cmap' }, toolbar, collapseBanner, chips, layout));

  function select(id) {
    selectedId = id;
    const p = PROBLEMS.find((x) => x.id === id) || PROBLEMS[0];
    for (const [k, btn] of chipEls) btn.setAttribute('aria-pressed', String(k === id));
    for (const [k, g] of dotEls) g.classList.toggle('active', k === id);
    inspTitle.replaceChildren(
      el('span', { class: `pill ${collapsed ? 'npc' : p.zone}`, text: collapsed ? 'P = NP' : p.badge }),
      p.name,
    );
    inspDesc.textContent = p.summary;
    ddVerify.textContent = p.verify;
    ddClassical.textContent = collapsed ? 'Polynomial (if P = NP!)' : p.classical;
    ddQuantum.textContent = collapsed ? 'Polynomial (if P = NP!)' : p.quantum;
    cryptoBox.innerHTML = '';
    cryptoBox.append(el('strong', { text: 'Why crypto cares: ' }), collapsed
      ? 'If P = NP, finding any private key or forging any signature becomes polynomial time. Almost all modern cryptography stops working.'
      : p.crypto);
  }

  collapseBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    collapseBtn.setAttribute('aria-pressed', String(collapsed));
    collapseBanner.hidden = !collapsed;
    normalGroup.style.display = collapsed ? 'none' : '';
    collapsedGroup.style.display = collapsed ? '' : 'none';
    select(selectedId);
  });

  select(selectedId);
}
