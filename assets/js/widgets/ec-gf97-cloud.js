/**
 * Widget: ec-gf97-cloud. Interactive dot cloud of all 78 finite points on the toy curve
 * y² = x³ + 7 (mod 97) (order 79 including ∞). Pick or tap any P and Q to compute P + Q,
 * see the wrap-around modular "line" across the 97×97 grid, and inspect the exact mod-97 math.
 */
import { toyCurve, pointAdd, pointDouble, pointNeg, enumeratePoints } from '../lib/ec.js';
import { mod, modInverse } from '../lib/modmath.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-ec97-style';
const CSS = `
.w-ec97 .stage { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 1rem 1.25rem; align-items: start; margin-top: .75rem; }
.w-ec97 svg { width: 100%; height: auto; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 10px; touch-action: manipulation; cursor: pointer; }
.w-ec97 .grid { stroke: var(--border); stroke-width: 1; opacity: .45; }
.w-ec97 .frame { fill: none; stroke: var(--fg-muted); stroke-width: 1.2; }
.w-ec97 .mirror { stroke: var(--c-quantum); stroke-width: 1.2; stroke-dasharray: 5 4; opacity: .55; }
.w-ec97 .tick { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 11px; }
.w-ec97 .wrap-line { stroke: var(--accent); stroke-width: 1.4; }
.w-ec97 .reflect { stroke: var(--c-pq); stroke-width: 2; stroke-dasharray: 4 3; }
.w-ec97 .dot { fill: var(--fg-muted); opacity: .65; }
.w-ec97 .dot:hover { fill: var(--fg); opacity: 1; }
.w-ec97 .pt-p { fill: var(--c-classical); stroke: var(--bg-elev); stroke-width: 2; }
.w-ec97 .pt-q { fill: var(--accent); stroke: var(--bg-elev); stroke-width: 2; }
.w-ec97 .pt-rp { fill: var(--bg-elev); stroke: var(--fg); stroke-width: 2; stroke-dasharray: 3 2; }
.w-ec97 .pt-r { fill: var(--c-pq); stroke: var(--bg-elev); stroke-width: 2; }
.w-ec97 .pt-lbl { font-family: var(--font-mono); font-size: 12px; font-weight: 700; fill: var(--fg); paint-order: stroke; stroke: var(--bg); stroke-width: 4px; stroke-linejoin: round; pointer-events: none; }
.w-ec97 .panel { display: flex; flex-direction: column; gap: .65rem; min-width: 0; }
.w-ec97 .pick-row { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
.w-ec97 .pick-row label { display: flex; flex-direction: column; gap: .2rem; font-size: .88rem; font-weight: 600; }
.w-ec97 .pick-row select { width: 100%; }
.w-ec97 .btn.active { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 18%, var(--bg-sunk)); }
.w-ec97 .legend { display: flex; flex-wrap: wrap; gap: .5rem .9rem; font-size: .83rem; color: var(--fg-muted); margin-top: .3rem; }
.w-ec97 .legend span { display: inline-flex; align-items: center; gap: .3rem; }
.w-ec97 .sym { display: inline-block; width: .72rem; height: .72rem; }
.w-ec97 .sym.p { border-radius: 50%; background: var(--c-classical); }
.w-ec97 .sym.q { background: var(--accent); }
.w-ec97 .sym.rp { border-radius: 50%; border: 2px dashed var(--fg); }
.w-ec97 .sym.r { background: var(--c-pq); transform: rotate(45deg) scale(.85); }
.w-ec97 .readout { font-size: .85rem; line-height: 1.5; margin: 0; }
.w-ec97 .hint { font-size: .84rem; color: var(--fg-muted); margin: 0; }
@media (max-width: 740px) { .w-ec97 .stage { grid-template-columns: 1fr; } .w-ec97 .pick-row { grid-template-columns: 1fr; } }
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

const ptKey = (P) => (P ? `${P.x},${P.y}` : 'INF');
const ptStr = (P) => (P ? `(${P.x}, ${P.y})` : '∞');

/**
 * Compute all line segments of y = y0 + s*(x - x0) + k*P clipped to [0, P] × [0, P].
 * Using signed slope s ∈ [-48, 48] draws the exact same wrap-around line with minimal clutter.
 */
function wrapLineSegments(x0, y0, s, P) {
  const segs = [];
  if (s === 0) {
    return [[0, y0, P, y0]];
  }
  // y(x) - s*x = y0 - s*x0 + k*P. Range of y - s*x on [0,P]^2:
  const c0 = y0 - s * x0;
  const lo = Math.min(0, -s * P);
  const hi = Math.max(P, P - s * P);
  const kMin = Math.floor((lo - c0) / P) - 1;
  const kMax = Math.ceil((hi - c0) / P) + 1;
  for (let k = kMin; k <= kMax; k++) {
    const b = c0 + k * P; // y = s*x + b
    const hits = [];
    const yL = b;
    if (yL >= -1e-6 && yL <= P + 1e-6) hits.push([0, yL]);
    const yR = s * P + b;
    if (yR >= -1e-6 && yR <= P + 1e-6) hits.push([P, yR]);
    const xB = -b / s;
    if (xB > 1e-6 && xB < P - 1e-6) hits.push([xB, 0]);
    const xT = (P - b) / s;
    if (xT > 1e-6 && xT < P - 1e-6) hits.push([xT, P]);
    if (hits.length >= 2) {
      segs.push([hits[0][0], hits[0][1], hits[1][0], hits[1][1]]);
    }
  }
  return segs;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wec97${++uid}`;
  const P_MOD = Number(toyCurve.p); // 97
  const points = enumeratePoints(toyCurve); // 78 finite points

  // Default: P = (1, 28) = G, Q = (5, 36) -> clean slope λ = 2!
  const findPt = (x, y) => points.find((pt) => Number(pt.x) === x && Number(pt.y) === y) || points[0];
  const state = {
    P: findPt(1, 28),
    Q: findPt(5, 36),
    tapTarget: 'Q', // 'P' | 'Q'
    showLine: true,
  };

  // ---------- controls ----------
  const tapPBtn = el('button', { type: 'button', class: 'btn', text: 'Tap sets P' });
  const tapQBtn = el('button', { type: 'button', class: 'btn active', text: 'Tap sets Q' });
  const dblBtn = el('button', { type: 'button', class: 'btn', text: 'Double P (P + P)' });
  const invBtn = el('button', { type: 'button', class: 'btn', text: 'P + (−P) = ∞' });
  const randBtn = el('button', { type: 'button', class: 'btn', text: 'Random' });
  const lineBtn = el('button', { type: 'button', class: 'btn active', text: 'Wrapped line: on' });

  const makeSelect = (selId) => {
    const s = el('select', { id: selId, class: 'input' });
    s.append(el('option', { value: 'INF', text: '∞ (point at infinity)' }));
    for (const pt of points) {
      s.append(el('option', { value: ptKey(pt), text: ptStr(pt) }));
    }
    return s;
  };
  const pSel = makeSelect(`${id}-psel`);
  const qSel = makeSelect(`${id}-qsel`);

  // ---------- SVG ----------
  const SIZE = 416, PAD = 38, PLOT = SIZE - 2 * PAD;
  const toSx = (x) => PAD + (x / P_MOD) * PLOT;
  const toSy = (y) => PAD + PLOT - (y / P_MOD) * PLOT;

  const svgEl = svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img', 'aria-labelledby': `${id}-title` });
  const svgTitle = svg('title', { id: `${id}-title` });
  const bgG = svg('g');
  const lineG = svg('g');
  const dotsG = svg('g');
  const hiG = svg('g');
  svgEl.append(svgTitle, bgG, lineG, dotsG, hiG);

  // Static grid + symmetry line y = 48.5
  for (const t of [0, 20, 40, 60, 80, 96]) {
    const sx = toSx(t), sy = toSy(t);
    bgG.append(
      svg('line', { class: 'grid', x1: sx, y1: PAD, x2: sx, y2: PAD + PLOT }),
      svg('line', { class: 'grid', x1: PAD, y1: sy, x2: PAD + PLOT, y2: sy }),
    );
    const tx = svg('text', { class: 'tick', x: sx, y: PAD + PLOT + 16, 'text-anchor': 'middle' });
    tx.textContent = String(t);
    const ty = svg('text', { class: 'tick', x: PAD - 7, y: sy + 4, 'text-anchor': 'end' });
    ty.textContent = String(t);
    bgG.append(tx, ty);
  }
  bgG.append(svg('rect', { class: 'frame', x: PAD, y: PAD, width: PLOT, height: PLOT }));
  const symY = toSy(P_MOD / 2);
  bgG.append(svg('line', { class: 'mirror', x1: PAD, y1: symY, x2: PAD + PLOT, y2: symY }));
  const symT = svg('text', { class: 'tick', x: PAD + PLOT - 4, y: symY - 5, 'text-anchor': 'end' });
  symT.textContent = 'y = 48.5 (mirror line)';
  bgG.append(symT);

  // All 78 finite dots
  for (const pt of points) {
    const cx = toSx(Number(pt.x));
    const cy = toSy(Number(pt.y));
    dotsG.append(svg('circle', { class: 'dot', cx, cy, r: 3.8 }));
  }

  const legend = el('div', { class: 'legend' });
  legend.innerHTML = '<span><i class="sym p" aria-hidden="true"></i> P</span>'
    + '<span><i class="sym q" aria-hidden="true"></i> Q</span>'
    + '<span><i class="sym rp" aria-hidden="true"></i> R′</span>'
    + '<span><i class="sym r" aria-hidden="true"></i> R = P + Q</span>';

  const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  const hint = el('p', {
    class: 'hint',
    text: `All ${points.length} finite points on y² ≡ x³ + 7 (mod 97) — plus ∞ makes order 79. Tap any dot or pick from the menus.`,
  });

  const panel = el('div', { class: 'panel' },
    el('div', { class: 'pick-row' },
      el('label', { for: `${id}-psel` }, 'Point P (circle)', pSel),
      el('label', { for: `${id}-qsel` }, 'Point Q (square)', qSel)),
    readout, hint);

  const controls = el('div', { class: 'controls' }, tapPBtn, tapQBtn, dblBtn, invBtn, randBtn, lineBtn);
  host.append(el('div', { class: 'w-ec97' }, controls, el('div', { class: 'stage' }, el('div', {}, svgEl, legend), panel)));

  function render() {
    pSel.value = ptKey(state.P);
    qSel.value = ptKey(state.Q);
    tapPBtn.classList.toggle('active', state.tapTarget === 'P');
    tapQBtn.classList.toggle('active', state.tapTarget === 'Q');
    tapPBtn.setAttribute('aria-pressed', String(state.tapTarget === 'P'));
    tapQBtn.setAttribute('aria-pressed', String(state.tapTarget === 'Q'));
    lineBtn.classList.toggle('active', state.showLine);
    lineBtn.textContent = state.showLine ? 'Wrapped line: on' : 'Wrapped line: off';

    const { P, Q } = state;
    const isDouble = P && Q && P.x === Q.x && P.y === Q.y;
    const R = isDouble ? pointDouble(toyCurve, P) : pointAdd(toyCurve, P, Q);
    const Rp = R ? pointNeg(toyCurve, R) : null;

    lineG.replaceChildren();
    hiG.replaceChildren();

    let mathText = '';
    if (!P || !Q) {
      mathText = `Identity rule: ${ptStr(P)} + ${ptStr(Q)} = ${ptStr(R)}\n`
        + `∞ acts just like 0 in ordinary addition.`;
    } else if (P.x === Q.x && P.y !== Q.y) {
      // Vertical line -> ∞
      const sx = toSx(Number(P.x));
      if (state.showLine) {
        lineG.append(svg('line', { class: 'wrap-line', x1: sx, y1: PAD, x2: sx, y2: PAD + PLOT, opacity: 0.75 }));
      }
      mathText = `P = ${ptStr(P)},  Q = ${ptStr(Q)} = −P  (since ${P.y} + ${Q.y} = 97 ≡ 0 mod 97)\n`
        + `Vertical line x = ${P.x} → no third curve point.\n`
        + `Result: P + (−P) = ∞ (the point at infinity!).`;
    } else {
      let lam, slopeDesc;
      if (isDouble) {
        const num = mod(3n * P.x * P.x + toyCurve.a, 97n);
        const den = mod(2n * P.y, 97n);
        const inv = modInverse(den, 97n);
        lam = mod(num * inv, 97n);
        slopeDesc = `Tangent slope λ = (3·${P.x}²) · (2·${P.y})⁻¹ ≡ ${num} · ${inv} ≡ ${lam} (mod 97)`;
      } else {
        const dy = mod(Q.y - P.y, 97n);
        const dx = mod(Q.x - P.x, 97n);
        const inv = modInverse(dx, 97n);
        lam = mod(dy * inv, 97n);
        slopeDesc = `Chord slope λ = (${Q.y}−${P.y}) · (${Q.x}−${P.x})⁻¹ ≡ ${dy} · ${inv} ≡ ${lam} (mod 97)`;
      }

      if (state.showLine) {
        const sSigned = Number(lam) > P_MOD / 2 ? Number(lam) - P_MOD : Number(lam);
        const segs = wrapLineSegments(Number(P.x), Number(P.y), sSigned, P_MOD);
        const op = segs.length <= 6 ? 0.5 : segs.length <= 16 ? 0.28 : 0.14;
        for (const [x1, y1, x2, y2] of segs) {
          lineG.append(svg('line', {
            class: 'wrap-line',
            x1: toSx(x1), y1: toSy(y1), x2: toSx(x2), y2: toSy(y2),
            opacity: op,
          }));
        }
      }

      if (R && Rp) {
        const rx = toSx(Number(R.x)), rpy = toSy(Number(Rp.y)), ry = toSy(Number(R.y));
        lineG.append(svg('line', { class: 'reflect', x1: rx, y1: rpy, x2: rx, y2: ry }));
        hiG.append(svg('circle', { class: 'pt-rp', cx: rx, cy: rpy, r: 6.5 }));
        const rpLbl = svg('text', { class: 'pt-lbl', x: rx + 9, y: rpy + 4 });
        rpLbl.textContent = 'R′';
        hiG.append(rpLbl);

        const d = 8;
        hiG.append(svg('polygon', {
          class: 'pt-r',
          points: `${rx},${ry - d} ${rx + d},${ry} ${rx},${ry + d} ${rx - d},${ry}`,
        }));
        const rLbl = svg('text', { class: 'pt-lbl', x: rx + 10, y: ry + 4 });
        rLbl.textContent = isDouble ? '2P' : 'R';
        hiG.append(rLbl);
      }

      const lhs = mod(R.y * R.y, 97n);
      const rhs = mod(R.x * R.x * R.x + 7n, 97n);
      mathText = `${slopeDesc}\n`
        + `x_R = λ² − x_P − x_Q ≡ ${lam}² − ${P.x} − ${Q.x} ≡ ${R.x} (mod 97)\n`
        + `3rd point R′ = ${ptStr(Rp)} → reflect across y = 48.5\n`
        + `${isDouble ? '2P' : 'P + Q'} = ${ptStr(R)}   (check: ${R.y}² ≡ ${lhs} ≡ ${R.x}³ + 7 mod 97 ✓)`;
    }

    // Highlight P and Q on top
    if (Q && !isDouble) {
      const qx = toSx(Number(Q.x)), qy = toSy(Number(Q.y));
      hiG.append(svg('rect', { class: 'pt-q', x: qx - 6, y: qy - 6, width: 12, height: 12, rx: 2 }));
      const l = svg('text', { class: 'pt-lbl', x: qx + 9, y: qy - 8 });
      l.textContent = 'Q';
      hiG.append(l);
    }
    if (P) {
      const px = toSx(Number(P.x)), py = toSy(Number(P.y));
      hiG.append(svg('circle', { class: 'pt-p', cx: px, cy: py, r: 7 }));
      const l = svg('text', { class: 'pt-lbl', x: px - 18, y: py - 9 });
      l.textContent = isDouble ? 'P=Q' : 'P';
      hiG.append(l);
    }

    readout.textContent = mathText;
    svgTitle.textContent = `Finite elliptic curve y² ≡ x³ + 7 (mod 97) with 78 points. ${ptStr(P)} + ${ptStr(Q)} = ${ptStr(R)}.`;
  }

  // Click / tap nearest curve point on SVG
  svgEl.addEventListener('click', (e) => {
    const rect = svgEl.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SIZE;
    const sy = ((e.clientY - rect.top) / rect.height) * SIZE;
    let best = null, bestDist = 24;
    for (const pt of points) {
      const d = Math.hypot(sx - toSx(Number(pt.x)), sy - toSy(Number(pt.y)));
      if (d < bestDist) { bestDist = d; best = pt; }
    }
    if (!best) return;
    if (state.tapTarget === 'P') state.P = best;
    else state.Q = best;
    render();
  });

  const parseKey = (v) => (v === 'INF' ? null : points.find((pt) => ptKey(pt) === v) || null);
  pSel.addEventListener('change', () => { state.P = parseKey(pSel.value); render(); });
  qSel.addEventListener('change', () => { state.Q = parseKey(qSel.value); render(); });
  tapPBtn.addEventListener('click', () => { state.tapTarget = 'P'; render(); });
  tapQBtn.addEventListener('click', () => { state.tapTarget = 'Q'; render(); });
  dblBtn.addEventListener('click', () => { state.Q = state.P; render(); });
  invBtn.addEventListener('click', () => { state.Q = pointNeg(toyCurve, state.P); render(); });
  randBtn.addEventListener('click', () => {
    state.P = points[Math.floor(Math.random() * points.length)];
    state.Q = points[Math.floor(Math.random() * points.length)];
    render();
  });
  lineBtn.addEventListener('click', () => { state.showLine = !state.showLine; render(); });

  render();
}
