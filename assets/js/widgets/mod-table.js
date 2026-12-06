/**
 * Widget: mod-table. The whole multiplication table mod n as an accessible ARIA grid.
 * Row a lists a·0, a·1, …, a·(n−1) mod n. A row containing a 1 means a has an inverse.
 * Cells with 1 are outlined, cells with 0 are hatched, and every row is marked ✓ or ✗ in text,
 * so nothing relies on colour. On a prime n every non-zero row is ✓.
 * Uses a real <table role="grid"> inside a scroll wrapper with sticky headers so numbers stay
 * legible even at n = 30 on a 360 px screen.
 * Options (data-*): n (default 12).
 */
import { mod, gcd, factorSmall, isProbablePrime } from '../lib/modmath.js';

const STYLE_ID = 'w-modtable-style';
const MIN_N = 2, MAX_N = 30;
const CSS = `
.w-modtable .summary { margin: .5rem 0 0; font-weight: 600; }
.w-modtable .summary .yes { color: var(--c-pq); }
.w-modtable .hint { font-size: .85rem; color: var(--fg-muted); margin: .4rem 0 0; }
.w-modtable .quick .btn { font-weight: 500; font-size: .9rem; min-height: 2.75rem; padding: .25rem .7rem; }
.w-modtable .quick .btn[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.w-modtable input[type="range"] { min-width: 8rem; }
.w-modtable .grid-scroll {
  margin-top: .75rem;
  overflow: auto;
  max-height: 28rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-elev);
  -webkit-overflow-scrolling: touch;
}
.w-modtable .grid-scroll:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.w-modtable table.mod-grid {
  border-collapse: separate;
  border-spacing: 1px;
  width: max-content;
  margin: 0 auto;
  font-family: var(--font-mono);
  font-size: .84rem;
  background: var(--bg-elev);
}
.w-modtable table.mod-grid th,
.w-modtable table.mod-grid td {
  min-width: 2.05rem;
  height: 2.05rem;
  padding: 0 .2rem;
  text-align: center;
  vertical-align: middle;
  border: none;
  line-height: 1;
}
.w-modtable table.mod-grid thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--bg-elev);
  color: var(--fg-muted);
  font-weight: 700;
}
.w-modtable table.mod-grid tbody th[scope="row"] {
  position: sticky;
  left: 0;
  z-index: 1;
  background: var(--bg-elev);
  color: var(--fg-muted);
  font-weight: 700;
}
.w-modtable table.mod-grid thead th.corner {
  left: 0;
  z-index: 3;
}
.w-modtable table.mod-grid td.mark {
  position: sticky;
  right: 0;
  z-index: 1;
  background: var(--bg-elev);
  font-family: var(--font-ui);
  font-weight: 800;
  font-size: 1rem;
  min-width: 2.2rem;
}
.w-modtable table.mod-grid thead th.mark-h {
  right: 0;
  z-index: 3;
  font-family: var(--font-ui);
  font-size: .75rem;
}
.w-modtable table.mod-grid td.mark.yes { color: var(--c-pq); }
.w-modtable table.mod-grid td.mark.no { color: var(--c-danger); }
.w-modtable table.mod-grid tbody tr { cursor: pointer; }
.w-modtable table.mod-grid tbody tr.dead td.val { opacity: .45; }
.w-modtable table.mod-grid td.val {
  color: var(--fg);
  border-radius: 3px;
}
.w-modtable table.mod-grid td.val.zero {
  background-color: var(--bg-sunk);
  background-image: repeating-linear-gradient(
    -45deg,
    transparent 0 4px,
    color-mix(in srgb, var(--fg-muted) 26%, transparent) 4px 5.5px
  );
}
.w-modtable table.mod-grid td.val.one {
  font-weight: 800;
  box-shadow: inset 0 0 0 2.5px var(--accent);
}
.w-modtable table.mod-grid tbody tr[aria-selected="true"] th[scope="row"],
.w-modtable table.mod-grid tbody tr[aria-selected="true"] td {
  outline: none;
  box-shadow: inset 0 2px 0 var(--fg), inset 0 -2px 0 var(--fg);
}
.w-modtable table.mod-grid tbody tr[aria-selected="true"] th[scope="row"] {
  color: var(--fg);
  box-shadow: inset 2px 2px 0 var(--fg), inset 0 -2px 0 var(--fg);
}
.w-modtable table.mod-grid tbody tr[aria-selected="true"] td.mark {
  box-shadow: inset 0 2px 0 var(--fg), inset -2px -2px 0 var(--fg);
}
.w-modtable table.mod-grid tbody tr[aria-selected="true"] td.val.one {
  box-shadow: inset 0 0 0 2.5px var(--accent), inset 0 2px 0 var(--fg), inset 0 -2px 0 var(--fg);
}
.w-modtable table.mod-grid tbody tr:hover th[scope="row"] { color: var(--fg); }
.w-modtable .readout { margin-top: .65rem; }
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
const clampN = (v) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.min(MAX_N, Math.max(MIN_N, x)) : 12;
};

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `wmt${++uid}`;
  let n = clampN(opts.n ?? 12);
  let sel = 4 % n;
  let rowEls = [];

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
  const table = el('table', {
    class: 'mod-grid',
    role: 'grid',
    'aria-describedby': `${id}-hint`,
  });
  const caption = el('caption', { class: 'visually-hidden' });
  const thead = el('thead');
  const tbody = el('tbody');
  table.append(caption, thead, tbody);

  const scrollWrap = el('div', {
    class: 'grid-scroll',
    tabindex: '0',
    role: 'region',
    'aria-label': 'Multiplication table',
  }, table);

  const hint = el('p', {
    class: 'hint',
    id: `${id}-hint`,
    text: 'Tap a row, or focus the table and use ↑ ↓ arrow keys, to inspect it. On large n, scroll sideways to read every column. ✓ = contains a 1 (inverse exists). ✗ = no inverse.',
  });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-modtable' }, row1, row2, summary, scrollWrap, hint, readout));

  // ---------- data ----------
  function rowInfo(a) {
    const vals = Array.from({ length: n }, (_, b) => Number(mod(a * b, n)));
    const inv = vals.indexOf(1);
    return { vals, inv, g: Number(gcd(a, n)) };
  }

  function draw() {
    thead.replaceChildren();
    tbody.replaceChildren();
    rowEls = [];

    const headRow = el('tr', { role: 'row' },
      el('th', { scope: 'col', class: 'corner', role: 'columnheader', 'aria-label': 'multiply', text: '×' }));
    for (let b = 0; b < n; b++) {
      headRow.append(el('th', { scope: 'col', role: 'columnheader', text: String(b) }));
    }
    headRow.append(el('th', { scope: 'col', class: 'mark-h', role: 'columnheader', 'aria-label': 'Has inverse', text: 'inv' }));
    thead.append(headRow);

    for (let a = 0; a < n; a++) {
      const { vals, inv } = rowInfo(a);
      const tr = el('tr', {
        role: 'row',
        class: inv < 0 ? 'dead' : '',
        'aria-selected': String(a === sel),
      });
      tr.append(el('th', { scope: 'row', role: 'rowheader', text: String(a) }));
      vals.forEach((v) => {
        const cls = v === 0 ? 'val zero' : v === 1 ? 'val one' : 'val';
        const td = el('td', { class: cls, role: 'gridcell', text: String(v) });
        if (v !== 0) {
          const pct = Math.round(10 + 48 * (v / Math.max(1, n - 1)));
          td.style.backgroundColor = `color-mix(in srgb, var(--c-classical) ${pct}%, var(--bg-elev))`;
        }
        tr.append(td);
      });
      tr.append(el('td', {
        class: `mark ${inv >= 0 ? 'yes' : 'no'}`,
        role: 'gridcell',
        'aria-label': inv >= 0 ? 'has inverse' : 'no inverse',
        text: inv >= 0 ? '✓' : '✗',
      }));
      tr.addEventListener('click', () => select(a, true));
      tbody.append(tr);
      rowEls.push(tr);
    }

    describeTable();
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
    caption.textContent = `Multiplication table modulo ${n}. ${isPrime ? 'Every non-zero row contains a 1.' : `Rows containing a 1: ${good.join(', ')}.`}`;
    table.setAttribute('aria-label', `Multiplication table modulo ${n}`);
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

  function select(a, announce, scrollRow = false) {
    sel = Math.min(n - 1, Math.max(0, a));
    rowIn.value = String(sel);
    rowEls.forEach((tr, idx) => tr.setAttribute('aria-selected', String(idx === sel)));
    if (scrollRow && rowEls[sel]) rowEls[sel].scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
    if (Number.isFinite(v) && v >= 0 && v < n) select(v, true, true);
  });
  rowIn.addEventListener('change', () => select(Math.round(Number(rowIn.value)) || 0, true, true));
  scrollWrap.addEventListener('keydown', (e) => {
    const moves = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
    if (e.key in moves) { e.preventDefault(); select(sel + moves[e.key], true, true); }
    else if (e.key === 'Home') { e.preventDefault(); select(0, true, true); }
    else if (e.key === 'End') { e.preventDefault(); select(n - 1, true, true); }
  });

  draw();
  describeRow();
}
