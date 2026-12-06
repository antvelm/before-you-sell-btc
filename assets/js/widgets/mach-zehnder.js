/**
 * Widget: mach-zehnder. Interactive single-qubit Mach–Zehnder interferometer.
 * Uses interference(phi) and interferenceCurve() from lib/quantum.js to show
 * H · P(φ) · H: constructive and destructive interference, P(0) = cos²(φ/2),
 * P(1) = sin²(φ/2), and the classic H·Z·H = X flip at φ = π.
 */
import { interference, interferenceCurve } from '../lib/quantum.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-mach-zehnder-style';
const CSS = `
.w-mz .slider-row { display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center; margin-bottom: .6rem; }
.w-mz .slider-row input[type="range"] { flex: 1 1 11rem; max-width: 22rem; min-width: 8rem; }
.w-mz .presets { display: flex; flex-wrap: wrap; gap: .45rem; margin-bottom: .8rem; }
.w-mz .presets .btn { font-size: .88rem; min-height: 2.75rem; padding: .3rem .7rem; }
.w-mz .presets .btn[aria-pressed="true"] { border-color: var(--c-quantum); background: var(--c-quantum-bg); }
.w-mz .grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1rem; align-items: stretch; }
.w-mz .panel { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .7rem; display: flex; flex-direction: column; justify-content: center; }
.w-mz .panel-label { font-size: .82rem; font-weight: 650; text-transform: uppercase; letter-spacing: .05em; color: var(--fg-muted); margin: 0 0 .4rem; }
.w-mz svg { width: 100%; height: auto; display: block; }
.w-mz .box { fill: var(--bg-elev); stroke: var(--c-quantum); stroke-width: 2; rx: 6; }
.w-mz .box-phase { fill: var(--c-quantum-bg); stroke: var(--c-quantum); stroke-width: 2; rx: 6; }
.w-mz .det { fill: var(--bg-sunk); stroke: var(--border); stroke-width: 2; rx: 6; }
.w-mz .det.hot0 { fill: var(--c-quantum-bg); stroke: var(--c-quantum); stroke-width: 2.5; }
.w-mz .det.hot1 { fill: var(--c-classical-bg); stroke: var(--c-classical); stroke-width: 2.5; }
.w-mz .arm { fill: none; stroke: var(--fg-muted); stroke-width: 2.5; }
.w-mz .arm-hi0 { fill: none; stroke: var(--c-quantum); stroke-linecap: round; }
.w-mz .arm-hi1 { fill: none; stroke: var(--c-classical); stroke-dasharray: 7 4; stroke-linecap: round; }
.w-mz .lbl { fill: var(--fg); font-family: var(--font-mono); font-size: 12px; font-weight: 700; text-anchor: middle; dominant-baseline: central; }
.w-mz .sub { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 10.5px; text-anchor: middle; dominant-baseline: central; }
.w-mz .axis { stroke: var(--border); stroke-width: 1.5; }
.w-mz .ref-line { stroke: var(--fg-muted); stroke-width: 1.25; stroke-dasharray: 4 4; opacity: .7; }
.w-mz .curve0 { fill: none; stroke: var(--c-quantum); stroke-width: 3; }
.w-mz .curve1 { fill: none; stroke: var(--c-classical); stroke-width: 2.5; stroke-dasharray: 6 4; }
.w-mz .marker-line { stroke: var(--accent); stroke-width: 1.75; stroke-dasharray: 3 3; }
.w-mz .dot0 { fill: var(--c-quantum); stroke: var(--bg-elev); stroke-width: 2; }
.w-mz .dot1 { fill: var(--c-classical); stroke: var(--bg-elev); stroke-width: 2; }
.w-mz .legend { display: flex; flex-wrap: wrap; gap: .4rem 1rem; font-size: .82rem; color: var(--fg-muted); margin-top: .45rem; }
.w-mz .swatch0 { display: inline-block; width: 1.2em; height: 3px; background: var(--c-quantum); vertical-align: middle; margin-right: .3em; }
.w-mz .swatch1 { display: inline-block; width: 1.2em; border-top: 2.5px dashed var(--c-classical); vertical-align: middle; margin-right: .3em; }
.w-mz .swatchc { display: inline-block; width: 1.2em; border-top: 1.5px dotted var(--fg-muted); vertical-align: middle; margin-right: .3em; }
.w-mz .readout { margin-top: .75rem; }
@media (max-width: 720px) { .w-mz .grid { grid-template-columns: 1fr; } }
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

function fmtPi(deg) {
  const map = { 0: '0', 45: 'π/4', 90: 'π/2', 135: '3π/4', 180: 'π', 225: '5π/4', 270: '3π/2', 315: '7π/4', 360: '2π' };
  return map[deg] ? `${map[deg]} (${deg}°)` : `${((deg * Math.PI) / 180).toFixed(2)} rad (${deg}°)`;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wmz${++uid}`;
  let deg = 180; // start on H·Z·H = X so interference is immediately dramatic

  const slider = el('input', {
    type: 'range',
    id: `${id}-phi`,
    min: '0',
    max: '360',
    step: '1',
    value: String(deg),
  });
  const phiOut = el('output', { for: `${id}-phi`, class: 'mono', text: fmtPi(deg) });

  const PRESETS = [
    { deg: 0, label: 'φ = 0 (H·H = I)' },
    { deg: 90, label: 'φ = π/2 (50/50)' },
    { deg: 180, label: 'φ = π (H·Z·H = X!)' },
    { deg: 270, label: 'φ = 3π/2 (50/50)' },
    { deg: 360, label: 'φ = 2π (full turn)' },
  ];

  const presetBtns = PRESETS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(p.deg === deg), text: p.label });
    b.addEventListener('click', () => {
      deg = p.deg;
      slider.value = String(deg);
      render();
    });
    return b;
  });

  const sliderRow = el(
    'div',
    { class: 'slider-row' },
    el('label', { for: `${id}-phi`, text: 'Phase shift φ on lower arm:' }),
    slider,
    phiOut,
  );
  const presetRow = el('div', { class: 'presets', role: 'group', 'aria-label': 'Notable interference phases' }, ...presetBtns);

  // ---------- Diagram SVG: Mach–Zehnder interferometer ----------
  const diagSvg = svg('svg', { viewBox: '0 0 380 190', role: 'img', 'aria-labelledby': `${id}-dtitle` });
  const diagTitle = svg('title', { id: `${id}-dtitle` });

  // Arms from Source |0⟩ → H1 → split upper/lower → P(φ) on lower → H2 → Detectors 0 & 1
  const srcPath = svg('line', { class: 'arm', x1: 38, y1: 54, x2: 88, y2: 54 });
  const upperArm = svg('path', { class: 'arm', d: 'M 132 54 L 246 54' });
  const lowerArmA = svg('path', { class: 'arm', d: 'M 110 72 L 110 136 L 160 136' });
  const lowerArmB = svg('path', { class: 'arm', d: 'M 218 136 L 268 136 L 268 72' });

  const out0 = svg('line', { class: 'arm-hi0', x1: 290, y1: 54, x2: 320, y2: 54, 'stroke-width': 3 });
  const out1 = svg('line', { class: 'arm-hi1', x1: 268, y1: 72, x2: 320, y2: 136, 'stroke-width': 3 });

  const srcLbl = svg('text', { class: 'lbl', x: 22, y: 54 });
  srcLbl.textContent = '|0⟩';

  const h1Box = svg('rect', { class: 'box', x: 88, y: 36, width: 44, height: 36 });
  const h1Lbl = svg('text', { class: 'lbl', x: 110, y: 54 });
  h1Lbl.textContent = 'H';
  const h1Sub = svg('text', { class: 'sub', x: 110, y: 24 });
  h1Sub.textContent = 'splitter 1';

  const phaseBox = svg('rect', { class: 'box-phase', x: 160, y: 114, width: 58, height: 44 });
  const phaseDial = svg('circle', { cx: 189, cy: 136, r: 15, fill: 'var(--bg-elev)', stroke: 'var(--c-quantum)', 'stroke-width': 1.5 });
  const phaseHand = svg('line', { x1: 189, y1: 136, x2: 202, y2: 136, stroke: 'var(--c-quantum)', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  const phaseSub = svg('text', { class: 'sub', x: 189, y: 170 });
  phaseSub.textContent = 'phase e^{iφ}';

  const h2Box = svg('rect', { class: 'box', x: 246, y: 36, width: 44, height: 36 });
  const h2Lbl = svg('text', { class: 'lbl', x: 268, y: 54 });
  h2Lbl.textContent = 'H';
  const h2Sub = svg('text', { class: 'sub', x: 268, y: 24 });
  h2Sub.textContent = 'splitter 2';

  const ampTop = svg('text', { class: 'sub', x: 189, y: 42 });
  ampTop.textContent = 'arm |0⟩: +1/√2';
  const ampBot = svg('text', { class: 'sub', x: 189, y: 102 });
  ampBot.textContent = 'arm |1⟩: e^{iφ}/√2';

  const det0Box = svg('rect', { class: 'det', x: 320, y: 32, width: 52, height: 44 });
  const det0Lbl = svg('text', { class: 'lbl', x: 346, y: 46 });
  det0Lbl.textContent = 'D₀ |0⟩';
  const det0Pct = svg('text', { class: 'sub', x: 346, y: 63 });

  const det1Box = svg('rect', { class: 'det', x: 320, y: 114, width: 52, height: 44 });
  const det1Lbl = svg('text', { class: 'lbl', x: 346, y: 128 });
  det1Lbl.textContent = 'D₁ |1⟩';
  const det1Pct = svg('text', { class: 'sub', x: 346, y: 145 });

  diagSvg.append(
    diagTitle,
    srcPath,
    upperArm,
    lowerArmA,
    lowerArmB,
    out0,
    out1,
    srcLbl,
    h1Box,
    h1Lbl,
    h1Sub,
    phaseBox,
    phaseDial,
    phaseHand,
    phaseSub,
    h2Box,
    h2Lbl,
    h2Sub,
    ampTop,
    ampBot,
    det0Box,
    det0Lbl,
    det0Pct,
    det1Box,
    det1Lbl,
    det1Pct,
  );

  // ---------- Curve SVG: P(0) = cos²(φ/2) and P(1) = sin²(φ/2) ----------
  const W = 320;
  const H = 190;
  const PAD = { l: 36, r: 14, t: 16, b: 30 };
  const PW = W - PAD.l - PAD.r;
  const PH = H - PAD.t - PAD.b;
  const xOf = (phi) => PAD.l + (phi / (2 * Math.PI)) * PW;
  const yOf = (p) => PAD.t + (1 - p) * PH;

  const curveSvg = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-labelledby': `${id}-ctitle` });
  const curveTitle = svg('title', { id: `${id}-ctitle` });

  // Axes + 50% classical line
  const axX = svg('line', { class: 'axis', x1: PAD.l, y1: yOf(0), x2: PAD.l + PW, y2: yOf(0) });
  const axY = svg('line', { class: 'axis', x1: PAD.l, y1: yOf(0), x2: PAD.l, y2: yOf(1) });
  const ref50 = svg('line', { class: 'ref-line', x1: PAD.l, y1: yOf(0.5), x2: PAD.l + PW, y2: yOf(0.5) });

  const yTicks = [0, 0.5, 1].map((v) => {
    const t = svg('text', { class: 'sub', x: PAD.l - 16, y: yOf(v) });
    t.textContent = `${Math.round(v * 100)}%`;
    return t;
  });
  const xTicks = [
    [0, '0'],
    [Math.PI / 2, 'π/2'],
    [Math.PI, 'π'],
    [(3 * Math.PI) / 2, '3π/2'],
    [2 * Math.PI, '2π'],
  ].map(([phi, label]) => {
    const t = svg('text', { class: 'sub', x: xOf(phi), y: yOf(0) + 16 });
    t.textContent = label;
    return t;
  });

  const curvePts = interferenceCurve(97);
  const d0 = curvePts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.phi).toFixed(1)} ${yOf(pt.p0).toFixed(1)}`).join(' ');
  const d1 = curvePts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.phi).toFixed(1)} ${yOf(pt.p1).toFixed(1)}`).join(' ');
  const path0 = svg('path', { class: 'curve0', d: d0 });
  const path1 = svg('path', { class: 'curve1', d: d1 });

  const markerLine = svg('line', { class: 'marker-line', x1: PAD.l, y1: PAD.t, x2: PAD.l, y2: yOf(0) });
  const dot0 = svg('circle', { class: 'dot0', cx: PAD.l, cy: yOf(1), r: 5.5 });
  const dot1 = svg('circle', { class: 'dot1', cx: PAD.l, cy: yOf(0), r: 5.5 });

  curveSvg.append(curveTitle, axX, axY, ref50, ...yTicks, ...xTicks, path0, path1, markerLine, dot0, dot1);

  const legend = el('div', { class: 'legend' });
  legend.innerHTML =
    '<span><span class="swatch0" aria-hidden="true"></span>P(0) = cos²(φ/2)</span>' +
    '<span><span class="swatch1" aria-hidden="true"></span>P(1) = sin²(φ/2)</span>' +
    '<span><span class="swatchc" aria-hidden="true"></span>50% classical coins</span>';

  const leftPanel = el('div', { class: 'panel' }, el('p', { class: 'panel-label', text: 'Circuit / Interferometer (H · P(φ) · H)' }), diagSvg);
  const rightPanel = el('div', { class: 'panel' }, el('p', { class: 'panel-label', text: 'Output probabilities vs. phase φ' }), curveSvg, legend);
  const grid = el('div', { class: 'grid' }, leftPanel, rightPanel);
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-mz' }, sliderRow, presetRow, grid, readout));

  function render() {
    const phi = (deg * Math.PI) / 180;
    const { p0, p1 } = interference(phi);
    phiOut.textContent = fmtPi(deg);

    presetBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].deg === deg)));

    // Rotate phase dial arrow
    const hx = 189 + 12 * Math.cos(phi);
    const hy = 136 - 12 * Math.sin(phi);
    phaseHand.setAttribute('x2', hx.toFixed(1));
    phaseHand.setAttribute('y2', hy.toFixed(1));

    // Beam emphasis & detector highlights
    out0.setAttribute('stroke-width', (1.2 + p0 * 5.2).toFixed(1));
    out0.setAttribute('opacity', (0.2 + p0 * 0.8).toFixed(2));
    out1.setAttribute('stroke-width', (1.2 + p1 * 5.2).toFixed(1));
    out1.setAttribute('opacity', (0.2 + p1 * 0.8).toFixed(2));

    det0Box.classList.toggle('hot0', p0 > 0.65);
    det1Box.classList.toggle('hot1', p1 > 0.65);
    det0Pct.textContent = `${(p0 * 100).toFixed(1)}%`;
    det1Pct.textContent = `${(p1 * 100).toFixed(1)}%`;

    // Curve marker
    const mx = xOf(phi);
    markerLine.setAttribute('x1', mx.toFixed(1));
    markerLine.setAttribute('x2', mx.toFixed(1));
    dot0.setAttribute('cx', mx.toFixed(1));
    dot0.setAttribute('cy', yOf(p0).toFixed(1));
    dot1.setAttribute('cx', mx.toFixed(1));
    dot1.setAttribute('cy', yOf(p1).toFixed(1));

    const kind =
      p0 > 0.99
        ? 'Total constructive interference at |0⟩, total cancellation at |1⟩ (H·H = I!).'
        : p1 > 0.99
          ? 'Phase flip Z (e^{iπ} = −1) reversed the interference: 100% at |1⟩ (H·Z·H = X!).'
          : Math.abs(p0 - 0.5) < 0.02
            ? 'Halfway phase: paths are 90° out of step, so probabilities sit at 50/50.'
            : p0 > p1
              ? 'Mostly constructive at |0⟩, partially destructive at |1⟩.'
              : 'Mostly constructive at |1⟩, partially destructive at |0⟩.';

    diagTitle.textContent = `Mach-Zehnder interferometer at phase ${fmtPi(deg)}. Detector 0 receives ${(p0 * 100).toFixed(1)}%, Detector 1 receives ${(p1 * 100).toFixed(1)}%.`;
    curveTitle.textContent = `Plot of P(0) = cos squared of phi over 2 and P(1) = sin squared of phi over 2 from 0 to 2 pi. Current phase ${fmtPi(deg)}: P(0) = ${(p0 * 100).toFixed(1)}%, P(1) = ${(p1 * 100).toFixed(1)}%.`;
    readout.textContent =
      `φ = ${fmtPi(deg)}  ·  P(0) = cos²(φ/2) = ${(p0 * 100).toFixed(1)}%  ·  P(1) = sin²(φ/2) = ${(p1 * 100).toFixed(1)}%\n${kind}`;
  }

  slider.addEventListener('input', () => {
    deg = Number(slider.value);
    render();
  });

  render();
}
