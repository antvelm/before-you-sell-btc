/**
 * Widget: lattice-basis. Interactive 2-D lattice explorer using lib/lattice.js
 * (latticePoints, babaiRound, gaussReduce, randomBadBasis, basisQuality).
 * Shows the exact same lattice with a Good (nearly orthogonal) basis vs. a Bad (skewed) basis,
 * lets the reader place a target point to watch Babai rounding succeed or fail, and lets them
 * step through 2-D Gauss reduction (explaining why 500–1000 dimensions defeat reduction).
 */
import {
  babaiRound,
  basisQuality,
  gaussReduce,
  latticePoints,
  randomBadBasis,
  seededRng,
} from '../lib/lattice.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-lat-style';
const CSS = `
.w-lat .controls .btn[aria-pressed="true"] {
  background: var(--c-pq);
  border-color: var(--c-pq);
  color: #fff;
}
:root[data-theme="dark"] .w-lat .controls .btn[aria-pressed="true"] { color: #062117; }
.w-lat .stage {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: .9rem 1.25rem;
  align-items: start;
  margin-top: .75rem;
}
.w-lat .svg-wrap {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .4rem;
}
.w-lat svg { width: 100%; height: auto; display: block; cursor: crosshair; touch-action: manipulation; }
.w-lat .grid-axis { stroke: var(--border); stroke-width: 1; }
.w-lat .lpt { fill: var(--fg-muted); opacity: .7; }
.w-lat .lpt.origin { fill: var(--fg); opacity: 1; }
.w-lat .cell-good { fill: var(--c-pq); fill-opacity: .12; stroke: var(--c-pq); stroke-width: 1.5; stroke-dasharray: 4 3; }
.w-lat .cell-bad { fill: var(--c-danger); fill-opacity: .10; stroke: var(--c-danger); stroke-width: 1.5; stroke-dasharray: 6 4; }
.w-lat .vec-good { stroke: var(--c-pq); stroke-width: 3; stroke-linecap: round; }
.w-lat .vec-bad { stroke: var(--c-danger); stroke-width: 3; stroke-linecap: round; stroke-dasharray: 8 4; }
.w-lat .err-good { stroke: var(--c-pq); stroke-width: 2.2; }
.w-lat .err-bad { stroke: var(--c-danger); stroke-width: 2.2; stroke-dasharray: 5 4; }
.w-lat .target-pt { fill: var(--accent); stroke: var(--bg-elev); stroke-width: 2; }
.w-lat .ans-good { fill: none; stroke: var(--c-pq); stroke-width: 3; }
.w-lat .ans-bad { fill: none; stroke: var(--c-danger); stroke-width: 3; }
.w-lat .vec-lbl { font-family: var(--font-mono); font-size: 12px; font-weight: 700; pointer-events: none; }
.w-lat .panel { display: grid; gap: .65rem; }
.w-lat .card {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .65rem .8rem;
  font-size: .9rem;
}
.w-lat .card.good { border-left: 4px solid var(--c-pq); }
.w-lat .card.bad { border-left: 4px solid var(--c-danger); }
.w-lat .card h4 { margin: 0 0 .35rem; font-size: .95rem; }
.w-lat .card dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: .18rem .65rem; font-size: .86rem; }
.w-lat .card dt { color: var(--fg-muted); }
.w-lat .card dd { margin: 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
.w-lat .steps-log {
  background: var(--bg-sunk);
  border-radius: 8px;
  padding: .55rem .75rem;
  font-family: var(--font-mono);
  font-size: .82rem;
  max-height: 9rem;
  overflow-y: auto;
}
.w-lat .steps-log ol { margin: .25rem 0 0; padding-left: 1.25rem; }
.w-lat .legend { display: flex; flex-wrap: wrap; gap: .35rem .85rem; font-size: .8rem; color: var(--fg-muted); margin-top: .35rem; padding: 0 .25rem; }
.w-lat .readout { margin-top: .65rem; }
@media (max-width: 720px) { .w-lat .stage { grid-template-columns: 1fr; } }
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

const GOOD_BASIS = [[2, 0], [0, 2]];

function makeCuratedBadBasis(seed) {
  // Generate a visually readable skewed basis (determinant ±4, Hadamard ratio ~0.2–0.35, fits in view)
  const rng = seededRng(seed);
  for (let tries = 0; tries < 40; tries++) {
    const { basis } = randomBadBasis(GOOD_BASIS, { rng, steps: 3, maxMultiplier: 2 });
    const q = basisQuality(basis);
    const maxLen = Math.max(...q.lengths);
    if (q.hadamardRatio < 0.42 && maxLen <= 11 && maxLen >= 4.5) return basis;
  }
  return [[2, 4], [4, 10]];
}

const TARGET_PRESETS = [
  { label: 'Target A (2.9, 1.2)', pt: [2.9, 1.2] },
  { label: 'Target B (−3.1, 2.7)', pt: [-3.1, 2.7] },
  { label: 'Target C (1.1, −2.8)', pt: [1.1, -2.8] },
];

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wlat${++uid}`;

  let seed = 17;
  let mode = 'both'; // 'good' | 'bad' | 'both'
  let badBasis = [[2, 4], [4, 10]]; // classic clean skewed basis: det=4, Hadamard=0.29, angle=4.8°
  let target = [2.9, 1.2];
  let gaussSteps = null;
  let gaussStepIdx = 0;

  // ---------- controls ----------
  const modeBtns = [
    { key: 'both', label: 'Compare both' },
    { key: 'good', label: 'Good basis (private)' },
    { key: 'bad', label: 'Bad basis (public)' },
  ].map(({ key, label }) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(key === mode), text: label });
    b.addEventListener('click', () => { mode = key; render(); });
    return b;
  });

  const scrambleBtn = el('button', { type: 'button', class: 'btn', text: 'Scramble bad basis' });
  const reduceBtn = el('button', { type: 'button', class: 'btn primary', text: 'Gauss-reduce bad basis' });
  const resetBadBtn = el('button', { type: 'button', class: 'btn', text: 'Restore bad basis' });

  const targetBtns = TARGET_PRESETS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn', text: p.label });
    b.addEventListener('click', () => { target = [...p.pt]; render(); });
    return b;
  });

  const row1 = el('div', { class: 'controls', role: 'group', 'aria-label': 'Basis view mode' },
    ...modeBtns, scrambleBtn);
  const row2 = el('div', { class: 'controls', role: 'group', 'aria-label': 'Gauss reduction and target presets' },
    reduceBtn, resetBadBtn, ...targetBtns);

  // ---------- SVG ----------
  const W = 440, H = 400;
  const RANGE = 10.5;
  const toSvg = ([x, y]) => [
    W / 2 + (x / RANGE) * (W / 2 - 16),
    H / 2 - (y / RANGE) * (H / 2 - 16),
  ];
  const fromSvg = (sx, sy) => [
    ((sx - W / 2) / (W / 2 - 16)) * RANGE,
    -((sy - H / 2) / (H / 2 - 16)) * RANGE,
  ];

  const svgEl = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-labelledby': `${id}-title`, tabindex: '0' });
  const svgTitle = svg('title', { id: `${id}-title` });
  svgEl.append(svgTitle);

  const legend = el('div', { class: 'legend' },
    el('span', { text: '● Orange dot: target point (click or use arrow keys)' }),
    el('span', { text: '○ Green circle: Good-basis Babai answer' }),
    el('span', { text: '✕ Red cross: Bad-basis Babai answer' }));
  const svgWrap = el('div', { class: 'svg-wrap' }, svgEl, legend);

  // ---------- info cards ----------
  const goodCard = el('div', { class: 'card good' });
  const badCard = el('div', { class: 'card bad' });
  const stepsLog = el('div', { class: 'steps-log', hidden: '' });
  const panel = el('div', { class: 'panel' }, goodCard, badCard, stepsLog);

  const stage = el('div', { class: 'stage' }, svgWrap, panel);
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-lat' }, row1, row2, stage, readout));

  function activeBadBasis() {
    return gaussSteps ? gaussSteps[gaussStepIdx].basis : badBasis;
  }

  function drawArrow(parent, [x2, y2], cls, label, labelColor) {
    const [ox, oy] = toSvg([0, 0]);
    const [tx, ty] = toSvg([x2, y2]);
    parent.append(svg('line', { class: cls, x1: ox.toFixed(1), y1: oy.toFixed(1), x2: tx.toFixed(1), y2: ty.toFixed(1) }));
    // Arrowhead
    const ang = Math.atan2(ty - oy, tx - ox);
    const sz = 9;
    const p1 = [tx - sz * Math.cos(ang - 0.42), ty - sz * Math.sin(ang - 0.42)];
    const p2 = [tx - sz * Math.cos(ang + 0.42), ty - sz * Math.sin(ang + 0.42)];
    parent.append(svg('polygon', {
      points: `${tx.toFixed(1)},${ty.toFixed(1)} ${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`,
      fill: labelColor,
    }));
    const lx = tx + 11 * Math.cos(ang);
    const ly = ty + 11 * Math.sin(ang);
    const t = svg('text', { class: 'vec-lbl', x: lx.toFixed(1), y: ly.toFixed(1), fill: labelColor, 'text-anchor': 'middle' });
    t.textContent = label;
    parent.append(t);
  }

  function drawCell(parent, basis, cls) {
    const [b1, b2] = basis;
    const pts = [
      [0, 0],
      b1,
      [b1[0] + b2[0], b1[1] + b2[1]],
      b2,
    ].map((p) => toSvg(p).map((v) => v.toFixed(1)).join(',')).join(' ');
    parent.append(svg('polygon', { class: cls, points: pts }));
  }

  function renderSvg(curBad, resGood, resBad) {
    svgEl.replaceChildren(svgTitle);

    // Axes
    const [ox, oy] = toSvg([0, 0]);
    svgEl.append(
      svg('line', { class: 'grid-axis', x1: 12, y1: oy, x2: W - 12, y2: oy }),
      svg('line', { class: 'grid-axis', x1: ox, y1: 12, x2: ox, y2: H - 12 }),
    );

    // Fundamental parallelograms (same area |det| = 4!)
    if (mode === 'good' || mode === 'both') drawCell(svgEl, GOOD_BASIS, 'cell-good');
    if (mode === 'bad' || mode === 'both') drawCell(svgEl, curBad, 'cell-bad');

    // Exact same lattice points
    const pts = latticePoints(GOOD_BASIS, { xMin: -10, xMax: 10, yMin: -10, yMax: 10 });
    for (const p of pts) {
      const [sx, sy] = toSvg([p.x, p.y]);
      svgEl.append(svg('circle', {
        class: `lpt${p.x === 0 && p.y === 0 ? ' origin' : ''}`,
        cx: sx.toFixed(1),
        cy: sy.toFixed(1),
        r: p.x === 0 && p.y === 0 ? 4.5 : 3,
      }));
    }

    // Basis vectors
    if (mode === 'bad' || mode === 'both') {
      drawArrow(svgEl, curBad[0], 'vec-bad', 'b₁′', 'var(--c-danger)');
      drawArrow(svgEl, curBad[1], 'vec-bad', 'b₂′', 'var(--c-danger)');
    }
    if (mode === 'good' || mode === 'both') {
      drawArrow(svgEl, GOOD_BASIS[0], 'vec-good', 'b₁', 'var(--c-pq)');
      drawArrow(svgEl, GOOD_BASIS[1], 'vec-good', 'b₂', 'var(--c-pq)');
    }

    // Target and Babai answers
    const [tx, ty] = toSvg(target);
    if (mode === 'bad' || mode === 'both') {
      const [bx, by] = toSvg(resBad.point);
      svgEl.append(svg('line', { class: 'err-bad', x1: tx.toFixed(1), y1: ty.toFixed(1), x2: bx.toFixed(1), y2: by.toFixed(1) }));
      // Red X mark
      svgEl.append(
        svg('line', { class: 'ans-bad', x1: (bx - 7).toFixed(1), y1: (by - 7).toFixed(1), x2: (bx + 7).toFixed(1), y2: (by + 7).toFixed(1) }),
        svg('line', { class: 'ans-bad', x1: (bx + 7).toFixed(1), y1: (by - 7).toFixed(1), x2: (bx - 7).toFixed(1), y2: (by + 7).toFixed(1) }),
      );
    }
    if (mode === 'good' || mode === 'both') {
      const [gx, gy] = toSvg(resGood.point);
      svgEl.append(svg('line', { class: 'err-good', x1: tx.toFixed(1), y1: ty.toFixed(1), x2: gx.toFixed(1), y2: gy.toFixed(1) }));
      svgEl.append(svg('circle', { class: 'ans-good', cx: gx.toFixed(1), cy: gy.toFixed(1), r: 8.5 }));
    }

    svgEl.append(svg('circle', { class: 'target-pt', cx: tx.toFixed(1), cy: ty.toFixed(1), r: 6 }));

    svgTitle.textContent = `2D lattice with target at (${target[0].toFixed(1)}, ${target[1].toFixed(1)}). Good basis Babai finds (${resGood.point.join(', ')}) at distance ${resGood.distance.toFixed(2)}. Bad basis Babai finds (${resBad.point.join(', ')}) at distance ${resBad.distance.toFixed(2)}.`;
  }

  function render() {
    modeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(['both', 'good', 'bad'][i] === mode)));
    const curBad = activeBadBasis();
    const qGood = basisQuality(GOOD_BASIS);
    const qBad = basisQuality(curBad);
    const resGood = babaiRound(GOOD_BASIS, target);
    const resBad = babaiRound(curBad, target);
    const badHitOptimal = Math.abs(resBad.distance - resGood.distance) < 1e-6;

    renderSvg(curBad, resGood, resBad);

    const fmtV = ([x, y]) => `(${x}, ${y})`;
    goodCard.replaceChildren(
      el('h4', { text: '✓ Good basis (private key)' }),
      el('dl', {},
        el('dt', { text: 'Vectors' }), el('dd', { text: `b₁=${fmtV(GOOD_BASIS[0])}, b₂=${fmtV(GOOD_BASIS[1])}` }),
        el('dt', { text: 'Cell area |det|' }), el('dd', { text: `${Math.abs(qGood.determinant)} (same lattice!)` }),
        el('dt', { text: 'Angle / Hadamard' }), el('dd', { text: `${qGood.angleDegrees.toFixed(1)}° / ${qGood.hadamardRatio.toFixed(2)}` }),
        el('dt', { text: 'Babai answer' }), el('dd', { text: `${fmtV(resGood.point)} · dist ${resGood.distance.toFixed(2)}` })));

    const reducedDone = gaussSteps && gaussStepIdx === gaussSteps.length - 1;
    badCard.replaceChildren(
      el('h4', { text: reducedDone ? '✓ Bad basis AFTER 2-D Gauss reduction' : '✗ Bad basis (public key)' }),
      el('dl', {},
        el('dt', { text: 'Vectors' }), el('dd', { text: `b₁′=${fmtV(curBad[0])}, b₂′=${fmtV(curBad[1])}` }),
        el('dt', { text: 'Cell area |det|' }), el('dd', { text: `${Math.abs(qBad.determinant)} (identical!)` }),
        el('dt', { text: 'Angle / Hadamard' }), el('dd', { text: `${qBad.angleDegrees.toFixed(1)}° / ${qBad.hadamardRatio.toFixed(2)}` }),
        el('dt', { text: 'Babai answer' }), el('dd', { text: `${fmtV(resBad.point)} · dist ${resBad.distance.toFixed(2)} ${badHitOptimal ? '(closest)' : '(missed!)'}` })));

    if (gaussSteps) {
      stepsLog.hidden = false;
      const ol = el('ol', {}, ...gaussSteps.slice(0, gaussStepIdx + 1).map((st) =>
        el('li', { text: `${st.action} → ${fmtV(st.basis[0])}, ${fmtV(st.basis[1])}` })));
      stepsLog.replaceChildren(
        el('strong', { text: `Gauss reduction step ${gaussStepIdx} of ${gaussSteps.length - 1}:` }),
        ol);
      reduceBtn.textContent = gaussStepIdx < gaussSteps.length - 1 ? 'Next Gauss step →' : 'Gauss reduction complete ✓';
      reduceBtn.disabled = gaussStepIdx >= gaussSteps.length - 1;
      resetBadBtn.disabled = false;
    } else {
      stepsLog.hidden = true;
      reduceBtn.textContent = 'Gauss-reduce bad basis';
      reduceBtn.disabled = false;
      resetBadBtn.disabled = true;
    }

    if (reducedDone) {
      readout.textContent = `2-D Gauss reduction untangled the skewed basis in ${gaussSteps.length - 1} steps! In 2 dimensions it's easy — that is why real post-quantum lattice schemes (ML-KEM, ML-DSA) live in 512 to 1,024 dimensions, where finding short vectors takes exponential time even for quantum computers.`;
    } else if (!badHitOptimal) {
      readout.textContent = `Target (${target[0].toFixed(1)}, ${target[1].toFixed(1)}): Good basis Babai snaps straight to ${fmtV(resGood.point)} (distance ${resGood.distance.toFixed(2)}). Bad basis Babai gets thrown off to ${fmtV(resBad.point)} (distance ${resBad.distance.toFixed(2)}) because its cell is a skinny needle (angle ${qBad.angleDegrees.toFixed(1)}°)!`;
    } else {
      readout.textContent = `Target (${target[0].toFixed(1)}, ${target[1].toFixed(1)}): Both bases landed on ${fmtV(resGood.point)} here — click a bit off-center (or pick Target A) to see the skinny bad-basis cell mislead Babai rounding.`;
    }
  }

  // ---------- events ----------
  function setTargetFromPointer(e) {
    const rect = svgEl.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    const [x, y] = fromSvg(sx, sy);
    target = [Math.max(-9, Math.min(9, Math.round(x * 10) / 10)), Math.max(-9, Math.min(9, Math.round(y * 10) / 10))];
    render();
  }

  svgEl.addEventListener('click', setTargetFromPointer);
  svgEl.addEventListener('keydown', (e) => {
    const step = 0.5;
    if (e.key === 'ArrowRight') { e.preventDefault(); target[0] = Math.min(9, target[0] + step); render(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); target[0] = Math.max(-9, target[0] - step); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); target[1] = Math.min(9, target[1] + step); render(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); target[1] = Math.max(-9, target[1] - step); render(); }
  });

  scrambleBtn.addEventListener('click', () => {
    seed += 13;
    badBasis = makeCuratedBadBasis(seed);
    gaussSteps = null;
    gaussStepIdx = 0;
    render();
  });

  reduceBtn.addEventListener('click', () => {
    if (!gaussSteps) {
      gaussSteps = gaussReduce(badBasis).steps;
      gaussStepIdx = Math.min(1, gaussSteps.length - 1);
    } else if (gaussStepIdx < gaussSteps.length - 1) {
      gaussStepIdx += 1;
    }
    render();
  });

  resetBadBtn.addEventListener('click', () => {
    gaussSteps = null;
    gaussStepIdx = 0;
    render();
  });

  render();
}
