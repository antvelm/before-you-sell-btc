/**
 * Widget: ec-real-add. Interactive chord-and-tangent elliptic curve point addition over R.
 * Default curve: y² = x³ + 7 (secp256k1's equation over the real numbers), with optional
 * switch to y² = x³ − 2x + 2. Supports pointer dragging on the SVG and full keyboard controls.
 */
import { realCurveY } from '../lib/ec.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-ecreal-style';
const CSS = `
.w-ecreal .stage { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 1rem 1.25rem; align-items: start; margin-top: .75rem; }
.w-ecreal svg { width: 100%; height: auto; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 10px; touch-action: none; cursor: crosshair; }
.w-ecreal .grid { stroke: var(--border); stroke-width: 1; opacity: .55; }
.w-ecreal .axis { stroke: var(--fg-muted); stroke-width: 1.4; }
.w-ecreal .tick-lbl { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 11px; }
.w-ecreal .curve-path { fill: none; stroke: var(--c-classical); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.w-ecreal .chord { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 6 4; }
.w-ecreal .reflect { stroke: var(--c-pq); stroke-width: 2; stroke-dasharray: 4 3; }
.w-ecreal .pt-p { fill: var(--c-classical); stroke: var(--bg-elev); stroke-width: 2.2; cursor: grab; }
.w-ecreal .pt-q { fill: var(--accent); stroke: var(--bg-elev); stroke-width: 2.2; cursor: grab; }
.w-ecreal .pt-rp { fill: var(--bg-elev); stroke: var(--fg); stroke-width: 2; stroke-dasharray: 3 2; }
.w-ecreal .pt-r { fill: var(--c-pq); stroke: var(--bg-elev); stroke-width: 2.2; }
.w-ecreal .pt-lbl { font-family: var(--font-mono); font-size: 13px; font-weight: 700; fill: var(--fg); paint-order: stroke; stroke: var(--bg); stroke-width: 4px; stroke-linejoin: round; pointer-events: none; }
.w-ecreal .panel { display: flex; flex-direction: column; gap: .65rem; min-width: 0; }
.w-ecreal .pt-ctrl { border: 1px solid var(--border); border-radius: 8px; padding: .55rem .7rem; background: var(--bg); }
.w-ecreal .pt-ctrl .hdr { display: flex; justify-content: space-between; align-items: center; gap: .5rem; margin-bottom: .35rem; font-weight: 650; font-size: .92rem; }
.w-ecreal .pt-ctrl .row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.w-ecreal .pt-ctrl input[type="range"] { flex: 1; min-width: 7rem; }
.w-ecreal .mini-btn { font-size: .85rem; padding: .25rem .65rem; }
.w-ecreal .legend { display: flex; flex-wrap: wrap; gap: .55rem 1rem; font-size: .84rem; color: var(--fg-muted); margin: .25rem 0 0; }
.w-ecreal .legend span { display: inline-flex; align-items: center; gap: .3rem; }
.w-ecreal .sym { display: inline-block; width: .75rem; height: .75rem; }
.w-ecreal .sym.p { border-radius: 50%; background: var(--c-classical); }
.w-ecreal .sym.q { background: var(--accent); }
.w-ecreal .sym.rp { border-radius: 50%; border: 2px dashed var(--fg); }
.w-ecreal .sym.r { background: var(--c-pq); transform: rotate(45deg) scale(.85); }
.w-ecreal .readout { font-size: .85rem; line-height: 1.5; margin: 0; }
.w-ecreal .btn.active { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 18%, var(--bg-sunk)); }
.w-ecreal .controls label { flex-wrap: wrap; max-width: 100%; }
.w-ecreal select.input { max-width: 100%; }
@media (max-width: 740px) { .w-ecreal .stage { grid-template-columns: 1fr; } }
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

const CURVES = {
  secp: {
    label: 'y² = x³ + 7 (secp256k1 shape)',
    a: 0, b: 7,
    minX: -Math.cbrt(7), // ≈ -1.91293
    defP: { x: -1.6, sign: 1 },
    defQ: { x: 0.2, sign: 1 },
  },
  curvy: {
    label: 'y² = x³ − 2x + 2 (curvy bump)',
    a: -2, b: 2,
    minX: -1.76929,
    defP: { x: -1.4, sign: 1 },
    defQ: { x: 0.4, sign: 1 },
  },
};

function fmtNum(v) {
  if (!Number.isFinite(v)) return '∞';
  const s = v.toFixed(2);
  return s === '-0.00' ? '0.00' : s;
}

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wecreal${++uid}`;
  const state = {
    curveKey: 'secp',
    px: CURVES.secp.defP.x,
    ps: CURVES.secp.defP.sign,
    qx: CURVES.secp.defQ.x,
    qs: CURVES.secp.defQ.sign,
    doubling: false,
    dragging: null, // 'P' | 'Q' | null
  };

  // ---------- controls ----------
  const curveSel = el('select', { id: `${id}-curve`, class: 'input' },
    el('option', { value: 'secp', text: CURVES.secp.label }),
    el('option', { value: 'curvy', text: CURVES.curvy.label }));
  curveSel.style.width = 'auto';

  const dblBtn = el('button', { type: 'button', class: 'btn', text: 'Double P (P + P)' });
  const invBtn = el('button', { type: 'button', class: 'btn', text: 'Inverse P + (−P) = ∞' });
  const randBtn = el('button', { type: 'button', class: 'btn', text: 'Random P & Q' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });

  const topControls = el('div', { class: 'controls' },
    el('label', { for: `${id}-curve` }, 'Curve', curveSel),
    dblBtn, invBtn, randBtn, resetBtn);

  // Sliders for P and Q
  const pSlider = el('input', { type: 'range', id: `${id}-px`, min: -1.9, max: 3.0, step: 0.05, value: state.px });
  const pSignBtn = el('button', { type: 'button', class: 'btn mini-btn', text: 'Flip ±y' });
  const pCoord = el('span', { class: 'mono' });

  const qSlider = el('input', { type: 'range', id: `${id}-qx`, min: -1.9, max: 3.0, step: 0.05, value: state.qx });
  const qSignBtn = el('button', { type: 'button', class: 'btn mini-btn', text: 'Flip ±y' });
  const qCoord = el('span', { class: 'mono' });

  const pBox = el('div', { class: 'pt-ctrl' },
    el('div', { class: 'hdr' }, el('label', { for: `${id}-px`, text: 'Point P (circle)' }), pCoord),
    el('div', { class: 'row' }, pSlider, pSignBtn));

  const qBox = el('div', { class: 'pt-ctrl' },
    el('div', { class: 'hdr' }, el('label', { for: `${id}-qx`, text: 'Point Q (square)' }), qCoord),
    el('div', { class: 'row' }, qSlider, qSignBtn));

  // ---------- SVG ----------
  const W = 460, H = 360;
  const svgEl = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-labelledby': `${id}-title` });
  const svgTitle = svg('title', { id: `${id}-title` });
  const gridG = svg('g');
  const curveG = svg('g');
  const geomG = svg('g');
  const ptsG = svg('g');
  svgEl.append(svgTitle, gridG, curveG, geomG, ptsG);

  const legend = el('div', { class: 'legend' });
  legend.innerHTML = '<span><i class="sym p" aria-hidden="true"></i> P</span>'
    + '<span><i class="sym q" aria-hidden="true"></i> Q</span>'
    + '<span><i class="sym rp" aria-hidden="true"></i> R′ (3rd hit)</span>'
    + '<span><i class="sym r" aria-hidden="true"></i> R = P + Q (reflected)</span>';

  const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  const panel = el('div', { class: 'panel' }, pBox, qBox, readout);
  const svgWrap = el('div', {}, svgEl, legend);
  const stage = el('div', { class: 'stage' }, svgWrap, panel);

  host.append(el('div', { class: 'w-ecreal' }, topControls, stage));

  let view = { xMin: -3.2, xMax: 4.2, yMin: -6.8, yMax: 6.8 };

  const toSx = (x) => ((x - view.xMin) / (view.xMax - view.xMin)) * W;
  const toSy = (y) => ((view.yMax - y) / (view.yMax - view.yMin)) * H;
  const fromSx = (sx) => view.xMin + (sx / W) * (view.xMax - view.xMin);
  const fromSy = (sy) => view.yMax - (sy / H) * (view.yMax - view.yMin);

  function curve() { return CURVES[state.curveKey]; }

  function pointOnCurve(x, sign) {
    const c = curve();
    const cx = Math.max(c.minX + 0.002, x);
    const yAbs = realCurveY(cx, c.a, c.b);
    if (yAbs === null) return { x: c.minX + 0.002, y: 0 };
    return { x: cx, y: sign * yAbs };
  }

  function computeAdd(P, Q) {
    const c = curve();
    const sameX = Math.abs(P.x - Q.x) < 1e-4;
    if (sameX) {
      if (Math.abs(P.y + Q.y) < 1e-3 || Math.abs(P.y) < 1e-4) {
        return { kind: 'infinity', lam: Infinity, Rp: null, R: null };
      }
      const lam = (3 * P.x * P.x + c.a) / (2 * P.y);
      const xr = lam * lam - 2 * P.x;
      const yr = lam * (P.x - xr) - P.y;
      return { kind: 'double', lam, Rp: { x: xr, y: -yr }, R: { x: xr, y: yr } };
    }
    const lam = (Q.y - P.y) / (Q.x - P.x);
    const xr = lam * lam - P.x - Q.x;
    const yr = lam * (P.x - xr) - P.y;
    return { kind: 'add', lam, Rp: { x: xr, y: -yr }, R: { x: xr, y: yr } };
  }

  function buildCurvePaths(c) {
    const xStart = c.minX;
    const xEnd = view.xMax + 0.2;
    const upper = [];
    const lower = [];
    // Fine sampling near the root so the curve's nose closes cleanly
    const samples = [];
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) ** 2;
      samples.push(xStart + t * 0.35);
    }
    for (let i = 1; i <= 140; i++) {
      samples.push(xStart + 0.35 + (i / 140) * Math.max(0.1, xEnd - (xStart + 0.35)));
    }
    for (const x of samples) {
      const y = realCurveY(x, c.a, c.b);
      if (y === null) continue;
      upper.push(`${toSx(x).toFixed(1)},${toSy(y).toFixed(1)}`);
      lower.push(`${toSx(x).toFixed(1)},${toSy(-y).toFixed(1)}`);
    }
    if (!upper.length) return '';
    // Join lower reversed -> nose -> upper as one continuous smooth path
    const nose = `${toSx(xStart).toFixed(1)},${toSy(0).toFixed(1)}`;
    const all = [...lower.reverse(), nose, ...upper];
    return 'M' + all.join(' L');
  }

  function render() {
    const c = curve();
    const minSlider = Math.ceil((c.minX + 0.05) * 20) / 20;
    pSlider.min = qSlider.min = String(minSlider);
    pSlider.max = qSlider.max = '3.0';

    state.px = clamp(state.px, minSlider, 3.0);
    if (state.doubling) {
      state.qx = state.px;
      state.qs = state.ps;
    } else {
      state.qx = clamp(state.qx, minSlider, 3.0);
    }
    pSlider.value = String(state.px.toFixed(2));
    qSlider.value = String(state.qx.toFixed(2));
    qSlider.disabled = qSignBtn.disabled = state.doubling;
    dblBtn.classList.toggle('active', state.doubling);
    dblBtn.setAttribute('aria-pressed', String(state.doubling));

    const P = pointOnCurve(state.px, state.ps);
    const Q = state.doubling ? { ...P } : pointOnCurve(state.qx, state.qs);
    const res = computeAdd(P, Q);

    // Choose viewport cleanly so P, Q, and reasonable R fit comfortably
    let xMax = 4.2, yMax = 6.8;
    if (res.R && Math.abs(res.R.x) < 11 && Math.abs(res.R.y) < 26) {
      xMax = Math.max(4.2, res.R.x + 1.0);
      yMax = Math.max(6.8, Math.abs(res.R.y) + 1.5);
    }
    const xMin = Math.min(-3.0, (res.R && res.R.x > -8 ? res.R.x - 1.0 : -3.0));
    view = { xMin, xMax, yMin: -yMax, yMax };

    // Grid & axes
    gridG.replaceChildren();
    const xStep = (view.xMax - view.xMin) > 10 ? 2 : 1;
    for (let x = Math.ceil(view.xMin); x <= Math.floor(view.xMax); x += xStep) {
      const sx = toSx(x);
      gridG.append(svg('line', { class: x === 0 ? 'axis' : 'grid', x1: sx, y1: 0, x2: sx, y2: H }));
      if (x !== 0) {
        const t = svg('text', { class: 'tick-lbl', x: sx + 3, y: toSy(0) + 13 });
        t.textContent = String(x);
        gridG.append(t);
      }
    }
    const yStep = yMax > 12 ? 4 : 2;
    for (let y = -Math.floor(yMax / yStep) * yStep; y <= Math.floor(yMax / yStep) * yStep; y += yStep) {
      const sy = toSy(y);
      gridG.append(svg('line', { class: y === 0 ? 'axis' : 'grid', x1: 0, y1: sy, x2: W, y2: sy }));
      if (y !== 0) {
        const t = svg('text', { class: 'tick-lbl', x: toSx(0) + 5, y: sy - 3 });
        t.textContent = String(y);
        gridG.append(t);
      }
    }

    // Curve
    curveG.replaceChildren(svg('path', { class: 'curve-path', d: buildCurvePaths(c) }));

    // Chord / tangent + reflection
    geomG.replaceChildren();
    ptsG.replaceChildren();

    if (res.kind === 'infinity') {
      const sx = toSx(P.x);
      geomG.append(svg('line', { class: 'chord', x1: sx, y1: 8, x2: sx, y2: H - 8 }));
      const infLbl = svg('text', { class: 'pt-lbl', x: sx + 8, y: 24 });
      infLbl.textContent = '↑ to ∞';
      geomG.append(infLbl);
    } else {
      const yAtMin = P.y + res.lam * (view.xMin - P.x);
      const yAtMax = P.y + res.lam * (view.xMax - P.x);
      geomG.append(svg('line', {
        class: 'chord',
        x1: toSx(view.xMin), y1: toSy(yAtMin),
        x2: toSx(view.xMax), y2: toSy(yAtMax),
      }));

      const inFrame = res.R.x >= view.xMin - 0.2 && res.R.x <= view.xMax + 0.2 && Math.abs(res.R.y) <= view.yMax + 0.4;
      if (inFrame) {
        const rx = toSx(res.Rp.x);
        const rpy = toSy(res.Rp.y);
        const ry = toSy(res.R.y);
        geomG.append(svg('line', { class: 'reflect', x1: rx, y1: rpy, x2: rx, y2: ry }));
        ptsG.append(svg('circle', { class: 'pt-rp', cx: rx, cy: rpy, r: 7 }));
        const rpT = svg('text', { class: 'pt-lbl', x: rx + 10, y: rpy + (res.Rp.y >= 0 ? -8 : 16) });
        rpT.textContent = 'R′';
        ptsG.append(rpT);

        // Diamond for R = P + Q
        const d = 8.5;
        ptsG.append(svg('polygon', {
          class: 'pt-r',
          points: `${rx},${ry - d} ${rx + d},${ry} ${rx},${ry + d} ${rx - d},${ry}`,
        }));
        const rT = svg('text', { class: 'pt-lbl', x: rx + 11, y: ry + (res.R.y >= 0 ? -8 : 16) });
        rT.textContent = state.doubling ? '2P' : 'P+Q';
        ptsG.append(rT);
      } else {
        const note = svg('text', { class: 'pt-lbl', x: 12, y: 22 });
        note.textContent = `R = (${fmtNum(res.R.x)}, ${fmtNum(res.R.y)}) is off-frame`;
        ptsG.append(note);
      }
    }

    // Draw Q (square) if distinct from P
    if (!state.doubling) {
      const qx = toSx(Q.x), qy = toSy(Q.y);
      const qHit = svg('rect', { class: 'pt-q', x: qx - 6.5, y: qy - 6.5, width: 13, height: 13, rx: 2, 'data-pt': 'Q' });
      const qT = svg('text', { class: 'pt-lbl', x: qx + 10, y: qy + (Q.y >= 0 ? -9 : 16) });
      qT.textContent = res.kind === 'infinity' ? 'Q = −P' : 'Q';
      ptsG.append(qHit, qT);
    }

    // Draw P (circle)
    const px = toSx(P.x), py = toSy(P.y);
    const pHit = svg('circle', { class: 'pt-p', cx: px, cy: py, r: 7.5, 'data-pt': 'P' });
    const pT = svg('text', { class: 'pt-lbl', x: px - 22, y: py + (P.y >= 0 ? -10 : 18) });
    pT.textContent = 'P';
    ptsG.append(pHit, pT);

    // Update coordinate readouts
    pCoord.textContent = `(${fmtNum(P.x)}, ${fmtNum(P.y)})`;
    qCoord.textContent = state.doubling ? '= P (doubling)' : `(${fmtNum(Q.x)}, ${fmtNum(Q.y)})`;

    if (res.kind === 'infinity') {
      readout.textContent = `P = (${fmtNum(P.x)}, ${fmtNum(P.y)}),  Q = (${fmtNum(Q.x)}, ${fmtNum(Q.y)})\n`
        + `Line is vertical (x = ${fmtNum(P.x)}): it never hits the curve a third time.\n`
        + `Result: P + (−P) = ∞ (the point at infinity — the group's "zero"!).`;
      svgTitle.textContent = `Elliptic curve ${c.label}. Vertical line through P and −P meets at infinity.`;
    } else {
      const modeStr = res.kind === 'double'
        ? `Tangent slope λ = (3x₁² ${c.a ? (c.a > 0 ? '+ ' + c.a : '− ' + Math.abs(c.a)) : ''}) / (2y₁) = ${fmtNum(res.lam)}`
        : `Chord slope λ = (y₂ − y₁) / (x₂ − x₁) = ${fmtNum(res.lam)}`;
      const rhs = res.R.x ** 3 + c.a * res.R.x + c.b;
      readout.textContent = `${modeStr}\n`
        + `3rd intersection R′ = (${fmtNum(res.Rp.x)}, ${fmtNum(res.Rp.y)})\n`
        + `Reflect across x-axis → ${state.doubling ? '2P' : 'P + Q'} = (${fmtNum(res.R.x)}, ${fmtNum(res.R.y)})\n`
        + `Curve check: y² = ${fmtNum(res.R.y ** 2)},  x³${c.a ? (c.a < 0 ? '−' + Math.abs(c.a) + 'x' : '+' + c.a + 'x') : ''}+${c.b} = ${fmtNum(rhs)} ✓`;
      svgTitle.textContent = `Elliptic curve ${c.label}. ${state.doubling ? 'Tangent at P' : 'Line through P and Q'} hits R′ at (${fmtNum(res.Rp.x)}, ${fmtNum(res.Rp.y)}) and reflects to R = (${fmtNum(res.R.x)}, ${fmtNum(res.R.y)}).`;
    }
  }

  // ---------- pointer dragging on SVG ----------
  function svgCoords(e) {
    const rect = svgEl.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    return { sx, sy, x: fromSx(sx), y: fromSy(sy) };
  }

  svgEl.addEventListener('pointerdown', (e) => {
    const pt = svgCoords(e);
    const P = pointOnCurve(state.px, state.ps);
    const Q = pointOnCurve(state.qx, state.qs);
    const dP = Math.hypot(pt.sx - toSx(P.x), pt.sy - toSy(P.y));
    const dQ = state.doubling ? Infinity : Math.hypot(pt.sx - toSx(Q.x), pt.sy - toSy(Q.y));
    if (dP <= 28 || dQ <= 28) {
      state.dragging = dP <= dQ ? 'P' : 'Q';
      svgEl.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    }
  });

  svgEl.addEventListener('pointermove', (e) => {
    if (!state.dragging) return;
    const pt = svgCoords(e);
    const c = curve();
    const nx = clamp(pt.x, c.minX + 0.05, 3.0);
    const ns = pt.y >= 0 ? 1 : -1;
    if (state.dragging === 'P') { state.px = nx; state.ps = ns; }
    else { state.qx = nx; state.qs = ns; }
    render();
  });

  const endDrag = () => { state.dragging = null; };
  svgEl.addEventListener('pointerup', endDrag);
  svgEl.addEventListener('pointercancel', endDrag);

  // ---------- UI events ----------
  curveSel.addEventListener('change', () => {
    state.curveKey = curveSel.value;
    const c = curve();
    state.px = c.defP.x; state.ps = c.defP.sign;
    state.qx = c.defQ.x; state.qs = c.defQ.sign;
    state.doubling = false;
    render();
  });
  pSlider.addEventListener('input', () => { state.px = Number(pSlider.value); render(); });
  qSlider.addEventListener('input', () => { state.qx = Number(qSlider.value); render(); });
  pSignBtn.addEventListener('click', () => { state.ps = -state.ps; render(); });
  qSignBtn.addEventListener('click', () => { state.qs = -state.qs; render(); });
  dblBtn.addEventListener('click', () => { state.doubling = !state.doubling; render(); });
  invBtn.addEventListener('click', () => {
    state.doubling = false;
    state.qx = state.px;
    state.qs = -state.ps;
    render();
  });
  randBtn.addEventListener('click', () => {
    const c = curve();
    const lo = c.minX + 0.12;
    state.doubling = false;
    state.px = Number((lo + Math.random() * (2.2 - lo)).toFixed(2));
    state.ps = Math.random() < 0.5 ? 1 : -1;
    state.qx = Number((lo + Math.random() * (2.2 - lo)).toFixed(2));
    state.qs = Math.random() < 0.5 ? 1 : -1;
    render();
  });
  resetBtn.addEventListener('click', () => {
    const c = curve();
    state.doubling = false;
    state.px = c.defP.x; state.ps = c.defP.sign;
    state.qx = c.defQ.x; state.qs = c.defQ.sign;
    render();
  });

  render();
}
