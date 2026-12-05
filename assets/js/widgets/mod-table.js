/**
 * Widget: mod-table. The whole multiplication table mod n as a heat-map.
 * Row a lists a·0, a·1, …, a·(n−1) mod n. A row containing a 1 means a has an inverse.
 * Cells with 1 are outlined, cells with 0 are hatched, and every row is marked ✓ or ✗ in text,
 * so nothing relies on colour. On a prime n every non-zero row is ✓.
 * Options (data-*): n (default 12).
 */
import { mod, gcd, factorSmall, isProbablePrime } from '../lib/modmath.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-modtable-style';
const MIN_N = 2, MAX_N = 30;
const CELL = 26, HEAD = 28, MARK_W = 34;
const CSS = `
.w-modtable svg { width: 100%; height: auto; max-height: 40rem; display: block; margin: .75rem auto 0; touch-action: manipulation; }
.w-modtable svg:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.w-modtable .cell { stroke: var(--bg-elev); stroke-width: 1; }
.w-modtable .hatch-line { stroke: var(--fg-muted); stroke-width: 1.4; }
.w-modtable .num { fill: var(--fg); font-family: var(--font-mono); text-anchor: middle; dominant-baseline: central; pointer-events: none; }
.w-modtable .num.one { font-weight: 800; }
.w-modtable .one-ring { fill: none; stroke: var(--accent); stroke-width: 2.5; }
.w-modtable .head { fill: var(--fg-muted); font-family: var(--font-mono); text-anchor: middle; dominant-baseline: central; font-weight: 700; }
.w-modtable .mark { font-family: var(--font-ui); text-anchor: middle; dominant-baseline: central; font-weight: 800; }
.w-modtable .mark.yes { fill: var(--c-pq); }
.w-modtable .mark.no { fill: var(--c-danger); }
.w-modtable .row.dead .cells { opacity: .38; }
.w-modtable .row-hit { fill: transparent; cursor: pointer; }
.w-modtable .sel { fill: none; stroke: var(--fg); stroke-width: 2.5; stroke-dasharray: 5 3; }
.w-modtable .summary { margin: .5rem 0 0; font-weight: 600; }
.w-modtable .summary .yes { color: var(--c-pq); }
.w-modtable .hint { font-size: .85rem; color: var(--fg-muted); margin: .35rem 0 0; }
.w-modtable .quick .btn { font-weight: 500; font-size: .9rem; min-height: 2.75rem; padding: .25rem .7rem; }
.w-modtable .quick .btn[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.w-modtable input[type="range"] { min-width: 8rem; }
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
const clampN = (v) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.min(MAX_N, Math.max(MIN_N, x)) : 12;
};

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `wmt${++uid}`;
  let n = clampN(opts.n ?? 12);
  let sel = 4 % n;

  // ---------- controls ----------
  const nIn = el('input', { type: 'range', id: `${id}-n`, min: MIN_N, max: MAX_N, step: 1, value: n });
  const nOut = el('output', { for: `${id}-n`, class: 'mono', text: String(n) });
  const rowIn = el('input', { type: 'number', id: `${id}-row`, min: 0, max: n - 1, step: 1, value: sel, inputmode: 'numeric' });
  rowIn.style.width = '5rem';
  const quick = [12, 13, 15, 17, 24, 29].map((v) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: `${v}` });
    b.addEventListener('click', () => setN(v));
    return b;
  });
  const row1 = el('div', { class: 'controls' },
    el('label', { for: `${id}-n` }, 'Modulus n', nIn, nOut),
    el('label', { for: `${id}-row` }, 'Inspect row', rowIn));
  const row2 = el('div', { class: 'controls quick', role: 'group', 'aria-label': 'Quick picks for n' },
    el('span', { text: 'Quick picks:' }), ...quick);

  const summary = el('p', { class: 'summary' });
  const svgEl = svg('svg', {
    tabindex: '0', role: 'img',
    'aria-labelledby': `${id}-t`,
    'aria-describedby': `${id}-hint`,
  });
  const title = svg('title', { id: `${id}-t` });
  const defs = svg('defs');
  const hatch = svg('pattern', { id: `${id}-hatch`, patternUnits: 'userSpaceOnUse', width: 6, height: 6, patternTransform: 'rotate(45)' });
  hatch.append(svg('line', { class: 'hatch-line', x1: 0, y1: 0, x2: 0, y2: 6 }));
  defs.append(hatch);
  const gridG = svg('g');
  const selRect = svg('rect', { class: 'sel', rx: 3 });
  svgEl.append(title, defs, gridG, selRect);
  const hint = el('p', { class: 'hint', id: `${id}-hint`,
    text: 'Tap a row, or focus the table and use the ↑ ↓ arrow keys, to inspect it. ✓ = the row contains a 1 (an inverse exists). ✗ = it never does.' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-modtable' }, row1, row2, summary, svgEl, hint, readout));

  // ---------- drawing ----------
  function rowInfo(a) {
    const vals = Array.from({ length: n }, (_, b) => Number(mod(a * b, n)));
    const inv = vals.indexOf(1);
    return { vals, inv, g: Number(gcd(a, n)) };
  }

  function draw() {
    const W = HEAD + n * CELL + MARK_W, H = HEAD + n * CELL;
    svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const fs = n <= 16 ? 12 : 11;
    gridG.replaceChildren();

    // column headers
    const corner = svg('text', { class: 'head', x: HEAD / 2, y: HEAD / 2, 'font-size': fs });
    corner.textContent = '×';
    gridG.append(corner);
    for (let b = 0; b < n; b++) {
      const t = svg('text', { class: 'head', x: HEAD + b * CELL + CELL / 2, y: HEAD / 2, 'font-size': fs });
      t.textContent = String(b);
      gridG.append(t);
    }
    // rows
    for (let a = 0; a < n; a++) {
      const { vals, inv } = rowInfo(a);
      const y = HEAD + a * CELL;
      const rowG = svg('g', { class: `row${inv < 0 ? ' dead' : ''}` });
      const head = svg('text', { class: 'head', x: HEAD / 2, y: y + CELL / 2, 'font-size': fs });
      head.textContent = String(a);
      const cells = svg('g', { class: 'cells' });
      vals.forEach((v, b) => {
        const x = HEAD + b * CELL;
        const pct = v === 0 ? 0 : Math.round(10 + 48 * (v / Math.max(1, n - 1)));
        const r = svg('rect', { class: 'cell', x, y, width: CELL, height: CELL });
        r.style.fill = v === 0 ? 'var(--bg-sunk)' : `color-mix(in srgb, var(--c-classical) ${pct}%, var(--bg-elev))`;
        cells.append(r);
        if (v === 0) cells.append(svg('rect', { x, y, width: CELL, height: CELL, fill: `url(#${id}-hatch)` }));
        if (v === 1) cells.append(svg('rect', { class: 'one-ring', x: x + 2, y: y + 2, width: CELL - 4, height: CELL - 4, rx: 3 }));
        const t = svg('text', { class: `num${v === 1 ? ' one' : ''}`, x: x + CELL / 2, y: y + CELL / 2, 'font-size': fs });
        t.textContent = String(v);
        cells.append(t);
      });
      const mark = svg('text', { class: `mark ${inv >= 0 ? 'yes' : 'no'}`, x: HEAD + n * CELL + MARK_W / 2, y: y + CELL / 2, 'font-size': 16 });
      mark.textContent = inv >= 0 ? '✓' : '✗';
      const hit = svg('rect', { class: 'row-hit', x: 0, y, width: W, height: CELL });
      hit.addEventListener('click', () => select(a, true));
      rowG.append(head, cells, mark, hit);
      gridG.append(rowG);
    }
    placeSel();
    describeTable();
  }

  function placeSel() {
    selRect.setAttribute('x', 1);
    selRect.setAttribute('y', HEAD + sel * CELL);
    selRect.setAttribute('width', HEAD + n * CELL + MARK_W - 2);
    selRect.setAttribute('height', CELL);
  }

  function describeTable() {
    const isPrime = isProbablePrime(n);
    const good = [];
    for (let a = 1; a < n; a++) if (rowInfo(a).inv >= 0) good.push(a);
    const factors = factorSmall(n).map(String).join(' × ');
    summary.replaceChildren();
    if (isPrime) {
      summary.append(`n = ${n} is prime. `, el('span', { class: 'yes', text: `All ${n - 1} non-zero rows have an inverse ✓` }), '.');
    } else {
      summary.append(`n = ${n} = ${factors} is composite. Only ${good.length} of the ${n - 1} non-zero rows have an inverse: ${good.join(', ')}.`);
    }
    title.textContent = `Multiplication table modulo ${n}. ${isPrime ? 'Every non-zero row contains a 1.' : `Rows containing a 1: ${good.join(', ')}.`}`;
    quick.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.textContent) === n)));
  }

  function describeRow() {
    const { vals, inv, g } = rowInfo(sel);
    const list = n <= 16 ? vals.join(', ') : `${vals.slice(0, 12).join(', ')}, …`;
    let msg = `Row ${sel} (mod ${n}): ${list}. `;
    if (sel === 0) msg += 'Zero times anything is zero, so 0 never has an inverse.';
    else if (inv >= 0) {
      msg += `It contains a 1 in column ${inv}: ${sel} × ${inv} = ${sel * inv} ≡ 1, so ${sel}⁻¹ ≡ ${inv} (mod ${n}). `
        + `gcd(${sel}, ${n}) = 1, and every hour appears exactly once in this row.`;
    } else {
      const distinct = new Set(vals).size;
      msg += `No 1 anywhere, so ${sel} has no inverse mod ${n}. gcd(${sel}, ${n}) = ${g}: every entry is a multiple of ${g}, `
        + `so the row only ever hits ${distinct} different value${distinct === 1 ? '' : 's'}.`;
    }
    readout.textContent = msg;
  }

  function select(a, announce) {
    sel = Math.min(n - 1, Math.max(0, a));
    rowIn.value = String(sel);
    placeSel();
    if (announce) describeRow();
  }

  function setN(v) {
    n = clampN(v);
    nIn.value = String(n);
    nOut.textContent = String(n);
    rowIn.max = String(n - 1);
    if (sel > n - 1) sel = n - 1;
    rowIn.value = String(sel);
    draw();
    describeRow();
  }

  // ---------- events ----------
  nIn.addEventListener('input', () => setN(nIn.value));
  rowIn.addEventListener('input', () => {
    const v = Math.round(Number(rowIn.value));
    if (Number.isFinite(v) && v >= 0 && v < n) select(v, true);
  });
  rowIn.addEventListener('change', () => select(Math.round(Number(rowIn.value)) || 0, true));
  svgEl.addEventListener('keydown', (e) => {
    const moves = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
    if (e.key in moves) { e.preventDefault(); select(sel + moves[e.key], true); }
    else if (e.key === 'Home') { e.preventDefault(); select(0, true); }
    else if (e.key === 'End') { e.preventDefault(); select(n - 1, true); }
  });

  draw();
  describeRow();
}
