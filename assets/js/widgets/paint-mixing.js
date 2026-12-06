/**
 * Widget: paint-mixing. Interactive paint-mixing analogy for Diffie–Hellman key exchange.
 * Public base paint + Alice's secret + Bob's secret.
 * Never relies on colour alone: every paint swatch carries RGB/hex text, distinct SVG hatch
 * patterns, and explicit ingredient badges (Base, A, B).
 */

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-paint-style';
const CSS = `
.w-paint .presets { margin-bottom: .5rem; }
.w-paint .presets .btn { font-size: .88rem; font-weight: 500; padding: .25rem .7rem; }
.w-paint .pickers { display: flex; flex-wrap: wrap; gap: .75rem 1.25rem; align-items: center; margin: .5rem 0 .75rem; }
.w-paint .picker { display: inline-flex; align-items: center; gap: .5rem; font-size: .92rem; }
.w-paint input[type="color"] { width: 3rem; height: 2.75rem; padding: .15rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); cursor: pointer; }
.w-paint .step-bar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin-bottom: .9rem; }
.w-paint .step-pill { font-size: .82rem; font-family: var(--font-mono); padding: .2rem .55rem; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-sunk); color: var(--fg-muted); }
.w-paint .step-pill.on { border-color: var(--accent); color: var(--fg); font-weight: 700; }
.w-paint .board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .85rem; align-items: stretch; }
.w-paint .col { border: 1px solid var(--border); border-radius: 10px; padding: .8rem; background: var(--bg); display: flex; flex-direction: column; gap: .65rem; min-width: 0; }
.w-paint .col.priv { border-style: dashed; border-color: color-mix(in srgb, var(--c-classical) 50%, var(--border)); }
.w-paint .col.pub { background: var(--bg-sunk); border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }
.w-paint .col h4 { margin: 0; font-size: 1rem; display: flex; align-items: center; justify-content: space-between; gap: .4rem; flex-wrap: wrap; }
.w-paint .badge { font-size: .72rem; font-family: var(--font-mono); text-transform: uppercase; letter-spacing: .04em; padding: .12rem .45rem; border-radius: 999px; border: 1px solid currentColor; white-space: nowrap; }
.w-paint .badge.secret { color: var(--c-classical); background: var(--c-classical-bg); }
.w-paint .badge.public { color: var(--accent); background: var(--bg-elev); }
.w-paint .badge.match { color: var(--c-pq); background: var(--c-pq-bg); }
.w-paint .badge.fail { color: var(--c-danger); background: var(--c-danger-bg); }
.w-paint .card { border: 1px solid var(--border); border-radius: 8px; padding: .55rem .65rem; background: var(--bg-elev); display: grid; grid-template-columns: 3.4rem minmax(0, 1fr); gap: .6rem; align-items: center; transition: opacity .2s ease; }
.w-paint .card.dim { opacity: .28; }
.w-paint .card.match { border-color: var(--c-pq); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c-pq) 45%, transparent); }
.w-paint .card.fail { border-color: var(--c-danger); }
.w-paint .swatch { width: 3.4rem; height: 3.4rem; border-radius: 8px; border: 2px solid var(--fg); display: block; flex-shrink: 0; }
.w-paint .info { min-width: 0; }
.w-paint .info .lbl { font-weight: 650; font-size: .9rem; margin: 0 0 .12rem; line-height: 1.25; }
.w-paint .info .recipe { font-family: var(--font-mono); font-size: .78rem; color: var(--fg-muted); margin: 0 0 .15rem; overflow-wrap: anywhere; }
.w-paint .info .rgb { font-family: var(--font-mono); font-size: .78rem; color: var(--fg); margin: 0; overflow-wrap: anywhere; }
.w-paint .arrow-note { font-size: .82rem; color: var(--fg-muted); text-align: center; margin: -.25rem 0; font-family: var(--font-mono); }
.w-paint .compare { margin-top: .85rem; padding: .7rem .85rem; border-radius: 8px; border: 1px solid var(--border); background: var(--bg-sunk); font-size: .92rem; }
.w-paint .compare strong.ok { color: var(--c-pq); }
.w-paint .compare strong.no { color: var(--c-danger); }
@media (max-width: 720px) { .w-paint .board { grid-template-columns: 1fr; } }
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

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function mixRgb(list) {
  const n = list.length;
  const sum = [0, 0, 0];
  for (const c of list) {
    sum[0] += c[0];
    sum[1] += c[1];
    sum[2] += c[2];
  }
  return sum.map((v) => Math.round(v / n));
}

function contrastInk([r, g, b]) {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58 ? '#15161a' : '#fbfaf7';
}

const PRESETS = [
  { label: 'Classic (yellow / blue / red)', base: '#eab308', alice: '#2563eb', bob: '#dc2626' },
  { label: 'Mint / coral / indigo', base: '#10b981', alice: '#f97316', bob: '#4f46e5' },
  { label: 'Sand / teal / plum', base: '#d4a373', alice: '#0d9488', bob: '#9333ea' },
];

const STEPS = [
  '1. Public base',
  '2. Secret mixes',
  '3. Public swap',
  '4. Shared secret',
];

function makeSwatchSvg(idPrefix, kind, rgb, glyph) {
  const hex = rgbToHex(rgb);
  const ink = contrastInk(rgb);
  const patId = `${idPrefix}-pat-${kind}`;
  const s = svg('svg', { viewBox: '0 0 56 56', class: 'swatch', 'aria-hidden': 'true' });
  const defs = svg('defs');
  const pat = svg('pattern', { id: patId, width: 10, height: 10, patternUnits: 'userSpaceOnUse' });
  if (kind === 'base') {
    pat.append(svg('line', { x1: 0, y1: 5, x2: 10, y2: 5, stroke: ink, 'stroke-width': 1.5, opacity: 0.28 }));
  } else if (kind === 'alice') {
    pat.append(svg('line', { x1: 0, y1: 10, x2: 10, y2: 0, stroke: ink, 'stroke-width': 1.5, opacity: 0.3 }));
  } else if (kind === 'bob') {
    pat.append(svg('line', { x1: 0, y1: 0, x2: 10, y2: 10, stroke: ink, 'stroke-width': 1.5, opacity: 0.3 }));
  } else if (kind === 'mixA') {
    pat.append(
      svg('line', { x1: 0, y1: 5, x2: 10, y2: 5, stroke: ink, 'stroke-width': 1.2, opacity: 0.22 }),
      svg('line', { x1: 0, y1: 10, x2: 10, y2: 0, stroke: ink, 'stroke-width': 1.2, opacity: 0.25 }),
    );
  } else if (kind === 'mixB') {
    pat.append(
      svg('line', { x1: 0, y1: 5, x2: 10, y2: 5, stroke: ink, 'stroke-width': 1.2, opacity: 0.22 }),
      svg('line', { x1: 0, y1: 0, x2: 10, y2: 10, stroke: ink, 'stroke-width': 1.2, opacity: 0.25 }),
    );
  } else if (kind === 'shared') {
    pat.append(svg('circle', { cx: 5, cy: 5, r: 1.5, fill: ink, opacity: 0.32 }));
  } else if (kind === 'eve') {
    pat.append(
      svg('line', { x1: 0, y1: 0, x2: 10, y2: 10, stroke: ink, 'stroke-width': 1.4, opacity: 0.32 }),
      svg('line', { x1: 10, y1: 0, x2: 0, y2: 10, stroke: ink, 'stroke-width': 1.4, opacity: 0.32 }),
    );
  }
  defs.append(pat);
  s.append(
    defs,
    svg('rect', { x: 0, y: 0, width: 56, height: 56, fill: hex }),
    svg('rect', { x: 0, y: 0, width: 56, height: 56, fill: `url(#${patId})` }),
    svg('rect', { x: 8, y: 16, width: 40, height: 24, rx: 5, fill: hex, opacity: 0.78 }),
  );
  const txt = svg('text', {
    x: 28, y: 29, fill: ink, 'text-anchor': 'middle', 'dominant-baseline': 'central',
    'font-family': 'var(--font-mono)', 'font-weight': '700', 'font-size': glyph.length > 3 ? '11' : '13',
  });
  txt.textContent = glyph;
  s.append(txt);
  return s;
}

function makeCard(idPrefix, { kind, glyph, title, recipe, rgb, cls = '' }) {
  const hex = rgbToHex(rgb).toUpperCase();
  const rgbText = `${hex} · rgb(${rgb.join(', ')})`;
  return el('div', { class: `card ${cls}`.trim() },
    makeSwatchSvg(idPrefix, kind, rgb, glyph),
    el('div', { class: 'info' },
      el('p', { class: 'lbl', text: title }),
      el('p', { class: 'recipe', text: recipe }),
      el('p', { class: 'rgb', text: rgbText })));
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wpaint${++uid}`;
  const state = {
    base: PRESETS[0].base,
    alice: PRESETS[0].alice,
    bob: PRESETS[0].bob,
    step: 4, // 1..4; starts complete so initial render is immediately rich
  };

  // ---------- controls ----------
  const baseIn = el('input', { type: 'color', id: `${id}-base`, value: state.base });
  const aliceIn = el('input', { type: 'color', id: `${id}-alice`, value: state.alice });
  const bobIn = el('input', { type: 'color', id: `${id}-bob`, value: state.bob });

  const presetBtns = PRESETS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn', text: p.label });
    b.addEventListener('click', () => {
      state.base = p.base; state.alice = p.alice; state.bob = p.bob;
      baseIn.value = p.base; aliceIn.value = p.alice; bobIn.value = p.bob;
      state.step = 4;
      render();
    });
    return b;
  });

  const randBtn = el('button', { type: 'button', class: 'btn', text: 'Randomise secrets' });
  randBtn.addEventListener('click', () => {
    const randHex = () => '#' + Array.from({ length: 3 }, () => Math.floor(30 + Math.random() * 200).toString(16).padStart(2, '0')).join('');
    state.alice = randHex();
    state.bob = randHex();
    aliceIn.value = state.alice;
    bobIn.value = state.bob;
    render();
  });

  const nextStepBtn = el('button', { type: 'button', class: 'btn primary', text: 'Step through (1 → 4)' });
  nextStepBtn.addEventListener('click', () => {
    state.step = state.step >= 4 ? 1 : state.step + 1;
    render();
  });

  const showAllBtn = el('button', { type: 'button', class: 'btn', text: 'Show all steps' });
  showAllBtn.addEventListener('click', () => {
    state.step = 4;
    render();
  });

  const presetRow = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Paint presets' },
    el('span', { text: 'Presets:' }), ...presetBtns, randBtn);

  const pickerRow = el('div', { class: 'pickers' },
    el('label', { class: 'picker', for: `${id}-base` }, 'Public base (═)', baseIn),
    el('label', { class: 'picker', for: `${id}-alice` }, "Alice's secret (A)", aliceIn),
    el('label', { class: 'picker', for: `${id}-bob` }, "Bob's secret (B)", bobIn));

  const stepPills = STEPS.map((label, i) => {
    const pill = el('button', { type: 'button', class: 'btn step-pill', text: label });
    pill.style.minHeight = '2.75rem';
    pill.addEventListener('click', () => {
      state.step = i + 1;
      render();
    });
    return pill;
  });

  const stepBar = el('div', { class: 'step-bar', role: 'group', 'aria-label': 'Exchange steps' },
    nextStepBtn, showAllBtn, ...stepPills);

  const aliceCol = el('section', { class: 'col priv', 'aria-label': "Alice's private desk" });
  const pubCol = el('section', { class: 'col pub', 'aria-label': "Public view (Eve's wiretap)" });
  const bobCol = el('section', { class: 'col priv', 'aria-label': "Bob's private desk" });
  const board = el('div', { class: 'board' }, aliceCol, pubCol, bobCol);
  const compare = el('div', { class: 'compare', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-paint' }, presetRow, pickerRow, stepBar, board, compare));

  let renderTick = 0;

  function render() {
    renderTick += 1;
    const pfx = `${id}-${renderTick}`;
    const baseRgb = hexToRgb(state.base);
    const aliceRgb = hexToRgb(state.alice);
    const bobRgb = hexToRgb(state.bob);

    // 1 part base + 1 part secret
    const mixA = mixRgb([baseRgb, aliceRgb]);
    const mixB = mixRgb([baseRgb, bobRgb]);
    // 1 part base + 1 part Alice + 1 part Bob (equal 3-part blend!)
    const sharedA = mixRgb([baseRgb, bobRgb, aliceRgb]);
    const sharedB = mixRgb([baseRgb, aliceRgb, bobRgb]);
    // What Eve gets if she pours public A and public B together: 2 parts base + 1 part A + 1 part B
    const eveMix = mixRgb([baseRgb, aliceRgb, baseRgb, bobRgb]);

    stepPills.forEach((pill, i) => {
      const on = i + 1 === state.step;
      pill.classList.toggle('on', on);
      pill.setAttribute('aria-pressed', String(on));
    });
    nextStepBtn.textContent = state.step >= 4 ? 'Replay from step 1' : `Next: step ${state.step + 1} of 4`;

    const s = state.step;

    // Alice column
    aliceCol.replaceChildren(
      el('h4', {}, 'Alice', el('span', { class: 'badge secret', text: '🔒 private' })),
      makeCard(pfx + 'a1', {
        kind: 'alice', glyph: 'A', title: 'Secret paint',
        recipe: 'Recipe: A only (never sent)', rgb: aliceRgb,
      }),
      makeCard(pfx + 'a2', {
        kind: 'mixA', glyph: '═+A', title: 'Public mixture A',
        recipe: 'Mix: Base + A → send to Bob', rgb: mixA, cls: s < 2 ? 'dim' : '',
      }),
      el('p', { class: 'arrow-note', text: s >= 3 ? '← receives B (═+B) from public channel' : '…waiting for Bob’s mixture' }),
      makeCard(pfx + 'a3', {
        kind: 'shared', glyph: 'S ✓', title: 'Alice’s final secret',
        recipe: 'Mix: B + A = Base + A + B', rgb: sharedA, cls: s < 4 ? 'dim' : 'match',
      }),
    );

    // Public / Eve column
    pubCol.replaceChildren(
      el('h4', {}, 'Public channel (Eve)', el('span', { class: 'badge public', text: '👁 public' })),
      makeCard(pfx + 'p1', {
        kind: 'base', glyph: '═', title: 'Agreed base paint',
        recipe: 'Recipe: Base (known to all)', rgb: baseRgb,
      }),
      makeCard(pfx + 'p2', {
        kind: 'mixA', glyph: '═+A', title: 'Intercepted: A',
        recipe: 'Sent Alice → Bob (Base + A)', rgb: mixA, cls: s < 3 ? 'dim' : '',
      }),
      makeCard(pfx + 'p3', {
        kind: 'mixB', glyph: '═+B', title: 'Intercepted: B',
        recipe: 'Sent Bob → Alice (Base + B)', rgb: mixB, cls: s < 3 ? 'dim' : '',
      }),
      makeCard(pfx + 'p4', {
        kind: 'eve', glyph: '✗', title: "Eve's best guess (A + B)",
        recipe: 'Mix: 2×Base + A + B (too much Base!)', rgb: eveMix, cls: s < 4 ? 'dim' : 'fail',
      }),
    );

    // Bob column
    bobCol.replaceChildren(
      el('h4', {}, 'Bob', el('span', { class: 'badge secret', text: '🔒 private' })),
      makeCard(pfx + 'b1', {
        kind: 'bob', glyph: 'B', title: 'Secret paint',
        recipe: 'Recipe: B only (never sent)', rgb: bobRgb,
      }),
      makeCard(pfx + 'b2', {
        kind: 'mixB', glyph: '═+B', title: 'Public mixture B',
        recipe: 'Mix: Base + B → send to Alice', rgb: mixB, cls: s < 2 ? 'dim' : '',
      }),
      el('p', { class: 'arrow-note', text: s >= 3 ? 'receives A (═+A) from public channel →' : '…waiting for Alice’s mixture' }),
      makeCard(pfx + 'b3', {
        kind: 'shared', glyph: 'S ✓', title: 'Bob’s final secret',
        recipe: 'Mix: A + B = Base + A + B', rgb: sharedB, cls: s < 4 ? 'dim' : 'match',
      }),
    );

    const sHex = rgbToHex(sharedA).toUpperCase();
    const eHex = rgbToHex(eveMix).toUpperCase();
    const sameEve = sHex === eHex;
    if (s === 1) {
      compare.innerHTML = `<strong>Step 1:</strong> Alice and Bob publicly agree on a starting base paint (<code>${state.base.toUpperCase()}</code>). Eve hears it too — that’s fine.`;
    } else if (s === 2) {
      compare.innerHTML = `<strong>Step 2:</strong> Each secretly mixes their own private paint with the base. Alice makes <code>${rgbToHex(mixA).toUpperCase()}</code>; Bob makes <code>${rgbToHex(mixB).toUpperCase()}</code>.`;
    } else if (s === 3) {
      compare.innerHTML = `<strong>Step 3:</strong> They swap mixtures across the public room. Eve sees the base, <code>A</code>, and <code>B</code> — but she cannot unmix <code>A</code> or <code>B</code> to recover the secret ingredients.`;
    } else {
      compare.innerHTML = `<strong class="ok">✓ Shared secret matched:</strong> both Alice and Bob arrive at <code>${sHex}</code> (<code>rgb(${sharedA.join(', ')})</code>), made of 1 Base + 1 A + 1 B. `
        + (sameEve
          ? `Note: your base paint happens to match the average of A and B, so Eve’s mix accidentally landed close — pick a different base colour to see the gap!`
          : `<strong class="no">✗ Eve is stuck:</strong> pouring public <code>A</code> and <code>B</code> together gives <code>${eHex}</code> (<code>rgb(${eveMix.join(', ')})</code>) — two parts Base instead of one.`);
    }
  }

  baseIn.addEventListener('input', () => { state.base = baseIn.value; render(); });
  aliceIn.addEventListener('input', () => { state.alice = aliceIn.value; render(); });
  bobIn.addEventListener('input', () => { state.bob = bobIn.value; render(); });

  render();
}
