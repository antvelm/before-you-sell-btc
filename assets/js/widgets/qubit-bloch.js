/**
 * Widget: qubit-bloch. Interactive single-qubit state explorer.
 * Applies real gates (H, X, Y, Z, S, T, RY) via lib/quantum.js, displays the live Bloch-sphere
 * projection, amplitude phase dials for |0⟩ and |1⟩, Born-rule probabilities |α|² and |β|²,
 * single-shot collapse measurement, and a 100-shot sampler.
 */
import {
  createState,
  cloneState,
  h,
  x,
  y,
  z,
  s,
  t,
  ry,
  measure,
  amplitudes,
  probabilities,
} from '../lib/quantum.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-qubit-bloch-style';
const CSS = `
.w-qb .gate-row { display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; margin-bottom: .6rem; }
.w-qb .gate-btn { min-width: 2.75rem; min-height: 2.75rem; padding: .35rem .7rem; font-family: var(--font-mono); font-weight: 700; }
.w-qb .gate-btn.q { border-color: color-mix(in srgb, var(--c-quantum) 45%, var(--border)); }
.w-qb .gate-btn.q:hover { background: var(--c-quantum-bg); border-color: var(--c-quantum); }
.w-qb .slider-row { display: flex; flex-wrap: wrap; gap: .5rem .9rem; align-items: center; margin-bottom: .75rem; font-size: .95rem; }
.w-qb .slider-row input[type="range"] { flex: 1 1 10rem; max-width: 18rem; min-width: 8rem; }
.w-qb .stage { display: grid; grid-template-columns: minmax(0, 15.5rem) minmax(0, 1fr); gap: 1rem 1.25rem; align-items: start; margin-top: .5rem; }
.w-qb svg { width: 100%; height: auto; display: block; }
.w-qb .bloch-ring { fill: var(--bg-sunk); stroke: var(--border); stroke-width: 2; }
.w-qb .bloch-eq { fill: none; stroke: var(--border); stroke-width: 1.5; stroke-dasharray: 4 4; }
.w-qb .bloch-axis { stroke: var(--fg-muted); stroke-width: 1.25; opacity: .65; }
.w-qb .bloch-lbl { fill: var(--fg); font-family: var(--font-mono); font-size: 13px; font-weight: 700; text-anchor: middle; dominant-baseline: central; }
.w-qb .bloch-sub { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 11px; text-anchor: middle; dominant-baseline: central; }
.w-qb .bloch-vec { stroke: var(--c-quantum); stroke-width: 3.5; stroke-linecap: round; }
.w-qb .bloch-tip { fill: var(--c-quantum); stroke: var(--bg-elev); stroke-width: 2; }
.w-qb .bloch-proj { stroke: var(--c-quantum); stroke-width: 1.5; stroke-dasharray: 3 3; opacity: .55; }
.w-qb .cards { display: grid; gap: .7rem; }
.w-qb .amp-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem; }
.w-qb .amp-card { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .65rem .75rem; }
.w-qb .amp-head { display: flex; justify-content: space-between; align-items: baseline; gap: .4rem; margin-bottom: .35rem; }
.w-qb .ket { font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem; }
.w-qb .ket.k0 { color: var(--c-classical); }
.w-qb .ket.k1 { color: var(--c-quantum); }
.w-qb .pct { font-family: var(--font-mono); font-weight: 700; font-size: .95rem; }
.w-qb .dial-wrap { display: flex; align-items: center; gap: .6rem; }
.w-qb .dial-wrap svg { width: 4rem; height: 4rem; flex: 0 0 4rem; }
.w-qb .dial-ring { fill: var(--bg-sunk); stroke: var(--border); stroke-width: 1.5; }
.w-qb .dial-cross { stroke: var(--border); stroke-width: 1; }
.w-qb .dial-mag { fill: color-mix(in srgb, var(--c-quantum) 16%, transparent); stroke: none; }
.w-qb .dial-mag.k0 { fill: color-mix(in srgb, var(--c-classical) 16%, transparent); }
.w-qb .dial-arrow { stroke-width: 2.5; stroke-linecap: round; }
.w-qb .dial-arrow.k0 { stroke: var(--c-classical); }
.w-qb .dial-arrow.k1 { stroke: var(--c-quantum); }
.w-qb .amp-vals { font-family: var(--font-mono); font-size: .82rem; line-height: 1.45; color: var(--fg-muted); overflow-wrap: anywhere; }
.w-qb .amp-vals strong { color: var(--fg); }
.w-qb .pbar-track { height: 10px; background: var(--bg-sunk); border-radius: 999px; overflow: hidden; margin-top: .45rem; border: 1px solid var(--border); }
.w-qb .pbar-fill { height: 100%; transition: width .18s ease; }
.w-qb .pbar-fill.k0 { background: var(--c-classical); }
.w-qb .pbar-fill.k1 { background: repeating-linear-gradient(45deg, var(--c-quantum), var(--c-quantum) 5px, color-mix(in srgb, var(--c-quantum) 72%, #fff) 5px, color-mix(in srgb, var(--c-quantum) 72%, #fff) 10px); }
.w-qb .sample-box { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .65rem .75rem; font-size: .9rem; }
.w-qb .sample-bars { display: grid; grid-template-columns: auto 1fr auto; gap: .35rem .6rem; align-items: center; margin-top: .45rem; font-family: var(--font-mono); font-size: .86rem; }
.w-qb .sample-track { height: 14px; background: var(--bg-sunk); border-radius: 4px; overflow: hidden; border: 1px solid var(--border); }
.w-qb .sample-fill0 { height: 100%; background: var(--c-classical); }
.w-qb .sample-fill1 { height: 100%; background: repeating-linear-gradient(45deg, var(--c-quantum), var(--c-quantum) 5px, color-mix(in srgb, var(--c-quantum) 72%, #fff) 5px, color-mix(in srgb, var(--c-quantum) 72%, #fff) 10px); }
.w-qb .trail { font-family: var(--font-mono); font-size: .85rem; color: var(--fg-muted); margin: .45rem 0 0; overflow-wrap: anywhere; }
.w-qb .readout { margin-top: .7rem; }
@media (max-width: 680px) {
  .w-qb .stage { grid-template-columns: 1fr; }
  .w-qb .bloch-svg { max-width: 15.5rem; margin: 0 auto; }
}
@media (max-width: 440px) {
  .w-qb .amp-grid { grid-template-columns: 1fr; }
}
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

function fmtNum(v) {
  const clean = Math.abs(v) < 1e-9 ? 0 : v;
  return clean.toFixed(3).replace(/^-0\.000$/, '0.000');
}

function fmtComplex({ re, im }) {
  const r = Math.abs(re) < 1e-9 ? 0 : re;
  const i = Math.abs(im) < 1e-9 ? 0 : im;
  if (i === 0) return fmtNum(r);
  if (r === 0) return `${fmtNum(i)}i`;
  return `${fmtNum(r)} ${i >= 0 ? '+' : '−'} ${fmtNum(Math.abs(i))}i`;
}

function fmtDeg(rad) {
  const deg = ((rad * 180) / Math.PI + 360) % 360;
  return `${Math.round(deg)}°`;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wqb${++uid}`;
  let state = createState(1);
  let history = ['|0⟩'];
  let lastSample = null; // { n0, n1, total }

  const GATES = [
    { name: 'H', title: 'Hadamard: equal superposition', fn: (st) => h(st, 0) },
    { name: 'X', title: 'Pauli-X (NOT): flip |0⟩ ↔ |1⟩', fn: (st) => x(st, 0) },
    { name: 'Y', title: 'Pauli-Y: flip with i phase', fn: (st) => y(st, 0) },
    { name: 'Z', title: 'Pauli-Z: flip phase of |1⟩', fn: (st) => z(st, 0) },
    { name: 'S', title: 'S gate: quarter-turn phase (+90°)', fn: (st) => s(st, 0) },
    { name: 'T', title: 'T gate: eighth-turn phase (+45°)', fn: (st) => t(st, 0) },
  ];

  // ---------- controls ----------
  const gateBtns = GATES.map((g) => {
    const b = el('button', { type: 'button', class: 'btn gate-btn q', title: g.title, text: g.name });
    b.addEventListener('click', () => {
      g.fn(state);
      history.push(g.name);
      lastSample = null;
      render(`Applied ${g.name} (${g.title}).`);
    });
    return b;
  });

  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset |0⟩' });
  const measOnceBtn = el('button', { type: 'button', class: 'btn primary', text: 'Measure once' });
  const meas100Btn = el('button', { type: 'button', class: 'btn', text: 'Measure 100×' });

  const ryInput = el('input', {
    type: 'range',
    id: `${id}-ry`,
    min: '0',
    max: '360',
    step: '5',
    value: '0',
  });
  const ryOut = el('output', { for: `${id}-ry`, class: 'mono', text: '0°' });

  const gateRow = el(
    'div',
    { class: 'gate-row', role: 'group', 'aria-label': 'Single-qubit quantum gates' },
    el('span', { class: 'muted', text: 'Apply gate:' }),
    ...gateBtns,
    resetBtn,
  );
  const sliderRow = el(
    'div',
    { class: 'slider-row' },
    el('label', { for: `${id}-ry`, text: 'Prepare RY(θ)|0⟩:' }),
    ryInput,
    ryOut,
    measOnceBtn,
    meas100Btn,
  );

  // ---------- Bloch projection SVG ----------
  // Isometric-ish 3D projection of the Bloch sphere (x forward-left, y right, z up)
  const CX = 130;
  const CY = 130;
  const R = 92;
  const project = (bx, by, bz) => [
    CX + R * (by * 0.92 - bx * 0.38),
    CY - R * bz + R * (bx * 0.24),
  ];

  const blochSvg = svg('svg', {
    class: 'bloch-svg',
    viewBox: '0 0 260 260',
    role: 'img',
    'aria-labelledby': `${id}-btitle`,
  });
  const blochTitle = svg('title', { id: `${id}-btitle` });
  const outerCircle = svg('circle', { class: 'bloch-ring', cx: CX, cy: CY, r: R });
  const eqEllipse = svg('ellipse', { class: 'bloch-eq', cx: CX, cy: CY, rx: R, ry: R * 0.3 });
  const merEllipse = svg('ellipse', { class: 'bloch-eq', cx: CX, cy: CY, rx: R * 0.38, ry: R });

  const zAxis = svg('line', { class: 'bloch-axis', x1: CX, y1: CY - R, x2: CX, y2: CY + R });
  const [pxPos, pyPos] = project(1, 0, 0);
  const [pxNeg, pyNeg] = project(-1, 0, 0);
  const xAxis = svg('line', { class: 'bloch-axis', x1: pxNeg, y1: pyNeg, x2: pxPos, y2: pyPos });
  const [pyPosX, pyPosY] = project(0, 1, 0);
  const [pyNegX, pyNegY] = project(0, -1, 0);
  const yAxis = svg('line', { class: 'bloch-axis', x1: pyNegX, y1: pyNegY, x2: pyPosX, y2: pyPosY });

  const lbl0 = svg('text', { class: 'bloch-lbl', x: CX, y: CY - R - 16 });
  lbl0.textContent = '|0⟩';
  const lbl1 = svg('text', { class: 'bloch-lbl', x: CX, y: CY + R + 16 });
  lbl1.textContent = '|1⟩';
  const lblPlus = svg('text', { class: 'bloch-sub', x: pxPos - 14, y: pyPos + 12 });
  lblPlus.textContent = '|+⟩';
  const lblMinus = svg('text', { class: 'bloch-sub', x: pxNeg + 16, y: pyNeg - 10 });
  lblMinus.textContent = '|−⟩';
  const lblI = svg('text', { class: 'bloch-sub', x: pyPosX + 18, y: pyPosY });
  lblI.textContent = '|+i⟩';
  const lblMi = svg('text', { class: 'bloch-sub', x: pyNegX - 18, y: pyNegY });
  lblMi.textContent = '|−i⟩';

  const projLine = svg('line', { class: 'bloch-proj', x1: CX, y1: CY, x2: CX, y2: CY });
  const vecLine = svg('line', { class: 'bloch-vec', x1: CX, y1: CY, x2: CX, y2: CY - R });
  const vecTip = svg('circle', { class: 'bloch-tip', cx: CX, cy: CY - R, r: 6.5 });

  blochSvg.append(
    blochTitle,
    outerCircle,
    eqEllipse,
    merEllipse,
    zAxis,
    xAxis,
    yAxis,
    lbl0,
    lbl1,
    lblPlus,
    lblMinus,
    lblI,
    lblMi,
    projLine,
    vecLine,
    vecTip,
  );

  // ---------- Amplitude phase dials ----------
  function makeAmpCard(ketText, cls) {
    const pctEl = el('span', { class: 'pct' });
    const dialSvg = svg('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' });
    const dRing = svg('circle', { class: 'dial-ring', cx: 32, cy: 32, r: 28 });
    const dX = svg('line', { class: 'dial-cross', x1: 4, y1: 32, x2: 60, y2: 32 });
    const dY = svg('line', { class: 'dial-cross', x1: 32, y1: 4, x2: 32, y2: 60 });
    const dMag = svg('circle', { class: `dial-mag ${cls}`, cx: 32, cy: 32, r: 0 });
    const dArrow = svg('line', { class: `dial-arrow ${cls}`, x1: 32, y1: 32, x2: 32, y2: 32 });
    const dDot = svg('circle', { cx: 32, cy: 32, r: 2.5, fill: cls === 'k0' ? 'var(--c-classical)' : 'var(--c-quantum)' });
    dialSvg.append(dRing, dX, dY, dMag, dArrow, dDot);

    const valsEl = el('div', { class: 'amp-vals' });
    const barFill = el('div', { class: `pbar-fill ${cls}` });
    const card = el(
      'div',
      { class: 'amp-card' },
      el('div', { class: 'amp-head' }, el('span', { class: `ket ${cls}`, text: ketText }), pctEl),
      el('div', { class: 'dial-wrap' }, dialSvg, valsEl),
      el('div', { class: 'pbar-track' }, barFill),
    );
    return { card, pctEl, dMag, dArrow, dDot, valsEl, barFill };
  }

  const card0 = makeAmpCard('|0⟩ (α)', 'k0');
  const card1 = makeAmpCard('|1⟩ (β)', 'k1');
  const ampGrid = el('div', { class: 'amp-grid' }, card0.card, card1.card);

  // ---------- 100-shot sampler box ----------
  const sampleHead = el('div', { text: '100-shot sampler: click "Measure 100×" to test the Born rule.' });
  const sFill0 = el('div', { class: 'sample-fill0', style: 'width:0%' });
  const sFill1 = el('div', { class: 'sample-fill1', style: 'width:0%' });
  const sCount0 = el('span', { text: '—' });
  const sCount1 = el('span', { text: '—' });
  const sampleBars = el(
    'div',
    { class: 'sample-bars' },
    el('span', { text: '|0⟩' }),
    el('div', { class: 'sample-track' }, sFill0),
    sCount0,
    el('span', { text: '|1⟩' }),
    el('div', { class: 'sample-track' }, sFill1),
    sCount1,
  );
  const sampleBox = el('div', { class: 'sample-box' }, sampleHead, sampleBars);

  const trailEl = el('p', { class: 'trail' });
  const cards = el('div', { class: 'cards' }, ampGrid, sampleBox, trailEl);
  const stage = el('div', { class: 'stage' }, blochSvg, cards);
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-qb' }, gateRow, sliderRow, stage, readout));

  function updateCard(card, amp, prob) {
    const mag = Math.hypot(amp.re, amp.im);
    const phase = mag > 1e-9 ? Math.atan2(amp.im, amp.re) : 0;
    const rPx = mag * 26;
    const ax = 32 + rPx * Math.cos(phase);
    const ay = 32 - rPx * Math.sin(phase);
    card.pctEl.textContent = `${(prob * 100).toFixed(1)}%`;
    card.dMag.setAttribute('r', rPx.toFixed(1));
    card.dArrow.setAttribute('x2', ax.toFixed(1));
    card.dArrow.setAttribute('y2', ay.toFixed(1));
    card.dDot.setAttribute('cx', ax.toFixed(1));
    card.dDot.setAttribute('cy', ay.toFixed(1));
    card.barFill.style.width = `${(prob * 100).toFixed(1)}%`;
    card.valsEl.innerHTML =
      `amp: <strong>${fmtComplex(amp)}</strong><br>` +
      `|amp| = ${fmtNum(mag)}<br>` +
      `phase: ${mag > 1e-9 ? fmtDeg(phase) : '—'}`;
  }

  function render(note) {
    const [a0, a1] = amplitudes(state);
    const [p0, p1] = probabilities(state);

    // Bloch vector (x, y, z) from α = a0, β = a1:
    // x = 2 Re(α* β), y = 2 Im(α* β), z = |α|² - |β|²
    const bx = 2 * (a0.re * a1.re + a0.im * a1.im);
    const by = 2 * (a0.re * a1.im - a0.im * a1.re);
    const bz = p0 - p1;

    const [tx, ty] = project(bx, by, bz);
    const [ex, ey] = project(bx, by, 0);
    vecLine.setAttribute('x2', tx.toFixed(1));
    vecLine.setAttribute('y2', ty.toFixed(1));
    vecTip.setAttribute('cx', tx.toFixed(1));
    vecTip.setAttribute('cy', ty.toFixed(1));
    projLine.setAttribute('x1', tx.toFixed(1));
    projLine.setAttribute('y1', ty.toFixed(1));
    projLine.setAttribute('x2', ex.toFixed(1));
    projLine.setAttribute('y2', ey.toFixed(1));

    blochTitle.textContent =
      `Bloch sphere showing qubit at (x=${fmtNum(bx)}, y=${fmtNum(by)}, z=${fmtNum(bz)}). ` +
      `P(0) = ${(p0 * 100).toFixed(1)}%, P(1) = ${(p1 * 100).toFixed(1)}%.`;

    updateCard(card0, a0, p0);
    updateCard(card1, a1, p1);

    if (lastSample) {
      sampleHead.textContent = `100 independent measurements (without changing the prepared state):`;
      sFill0.style.width = `${lastSample.n0}%`;
      sFill1.style.width = `${lastSample.n1}%`;
      sCount0.textContent = `${lastSample.n0}/100`;
      sCount1.textContent = `${lastSample.n1}/100`;
    } else {
      sampleHead.textContent = '100-shot sampler: click "Measure 100×" to sample this state 100 times.';
      sFill0.style.width = '0%';
      sFill1.style.width = '0%';
      sCount0.textContent = '—';
      sCount1.textContent = '—';
    }

    const recent = history.length > 10 ? ['…', ...history.slice(-9)] : history;
    trailEl.textContent = `Sequence: ${recent.join(' → ')}`;

    const baseMsg =
      `|ψ⟩ = (${fmtComplex(a0)})|0⟩ + (${fmtComplex(a1)})|1⟩  ·  ` +
      `P(0) = ${(p0 * 100).toFixed(1)}%, P(1) = ${(p1 * 100).toFixed(1)}%`;
    readout.textContent = note ? `${note}\n${baseMsg}` : baseMsg;
  }

  ryInput.addEventListener('input', () => {
    const deg = Number(ryInput.value);
    ryOut.textContent = `${deg}°`;
    state = createState(1);
    ry(state, 0, (deg * Math.PI) / 180);
    history = ['|0⟩', `RY(${deg}°)`];
    lastSample = null;
    render(`Prepared RY(${deg}°)|0⟩.`);
  });

  resetBtn.addEventListener('click', () => {
    state = createState(1);
    history = ['|0⟩'];
    ryInput.value = '0';
    ryOut.textContent = '0°';
    lastSample = null;
    render('Reset to |0⟩.');
  });

  measOnceBtn.addEventListener('click', () => {
    const { outcome, probability } = measure(state);
    history.push(`M→|${outcome}⟩`);
    lastSample = null;
    render(
      `Measured |${outcome}⟩ (had ${(probability * 100).toFixed(1)}% chance). The state collapsed to |${outcome}⟩!`,
    );
  });

  meas100Btn.addEventListener('click', () => {
    let n0 = 0;
    let n1 = 0;
    for (let k = 0; k < 100; k++) {
      const { outcome } = measure(cloneState(state));
      if (outcome === 0) n0++;
      else n1++;
    }
    lastSample = { n0, n1, total: 100 };
    render(`Sampled 100 copies: ${n0} landed on |0⟩, ${n1} landed on |1⟩.`);
  });

  // Start in |+⟩ via H so the learner immediately sees superposition
  h(state, 0);
  history = ['|0⟩', 'H'];
  render('Started with H|0⟩ = |+⟩ (equal 50/50 superposition). Poke the gates or rotate RY(θ)!');
}
