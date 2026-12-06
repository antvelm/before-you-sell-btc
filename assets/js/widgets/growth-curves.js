/**
 * Widget: growth-curves. Interactive SVG comparison of polynomial curves (n, n², n³)
 * against exponential walls (2^(n/2) and 2^n), with input-size slider n, log/linear
 * scale toggle, hardware speed selector, and real-world time readouts.
 */

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-gc-style';
const CSS = `
.w-gc { display: grid; gap: .85rem; }
.w-gc .bar { display: flex; flex-wrap: wrap; gap: .6rem 1rem; align-items: center; }
.w-gc .presets { display: flex; flex-wrap: wrap; gap: .35rem; align-items: center; }
.w-gc .presets .btn { font-size: .86rem; padding: .25rem .6rem; }
.w-gc .seg button[aria-pressed="true"] {
  background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical);
}
.w-gc svg { width: 100%; height: auto; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; }
.w-gc .grid-line { stroke: var(--border); stroke-width: 1; }
.w-gc .axis-lbl { font-family: var(--font-mono); font-size: 11px; fill: var(--fg-muted); }
.w-gc .marker-line { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 4 3; }
.w-gc .curve { fill: none; stroke-width: 2.75; stroke-linecap: round; stroke-linejoin: round; }
.w-gc .c-n { stroke: var(--c-pq); }
.w-gc .c-n2 { stroke: var(--c-classical); stroke-dasharray: 7 4; }
.w-gc .c-n3 { stroke: var(--c-classical); stroke-dasharray: 2 4; }
.w-gc .c-half { stroke: var(--c-quantum); stroke-dasharray: 9 4 2 4; }
.w-gc .c-exp { stroke: var(--c-danger); }
.w-gc .legend { display: flex; flex-wrap: wrap; gap: .5rem 1rem; font-size: .86rem; align-items: center; }
.w-gc .leg-item { display: inline-flex; align-items: center; gap: .4rem; font-family: var(--font-mono); }
.w-gc .swatch { width: 22px; height: 0; border-top: 3px solid currentColor; display: inline-block; }
.w-gc table { margin: 0; font-size: .9rem; }
.w-gc td.mono { font-family: var(--font-mono); }
.w-gc .zone-tag {
  font-family: var(--font-ui); font-size: .74rem; font-weight: 700;
  padding: .1rem .4rem; border-radius: 999px; border: 1px solid currentColor; white-space: nowrap;
}
.w-gc .zone-tag.poly { color: var(--c-classical); background: var(--c-classical-bg); }
.w-gc .zone-tag.exp { color: var(--c-danger); background: var(--c-danger-bg); }
.w-gc .zone-tag.q { color: var(--c-quantum); background: var(--c-quantum-bg); }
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

const SEC_PER_YEAR = 365.25 * 86400;
const UNIVERSE_YEARS = 1.38e10; // ~13.8 billion years

/** Format a value given as log10(ops). */
function formatOpsFromLog10(log10v) {
  if (log10v < 6) {
    const val = Math.round(10 ** log10v);
    return val.toLocaleString('en-US');
  }
  const exp = Math.floor(log10v);
  const mant = 10 ** (log10v - exp);
  return `${mant.toFixed(2)} × 10^${exp}`;
}

/** Format human-readable time given log10(seconds). */
function formatTimeFromLog10Sec(log10s) {
  if (log10s < -9) return '< 1 ns';
  if (log10s < -6) return `${(10 ** (log10s + 9)).toFixed(0)} ns`;
  if (log10s < -3) return `${(10 ** (log10s + 6)).toFixed(1)} µs`;
  if (log10s < 0) return `${(10 ** (log10s + 3)).toFixed(1)} ms`;
  const s = 10 ** log10s;
  if (s < 60) return `${s.toFixed(1)} s`;
  if (s < 3600) return `${(s / 60).toFixed(1)} min`;
  if (s < 86400) return `${(s / 3600).toFixed(1)} hr`;
  if (s < SEC_PER_YEAR) return `${(s / 86400).toFixed(1)} days`;
  const log10Years = log10s - Math.log10(SEC_PER_YEAR);
  if (log10Years < 6) return `${Math.round(10 ** log10Years).toLocaleString('en-US')} yr`;
  if (log10Years < Math.log10(UNIVERSE_YEARS)) {
    return `${(10 ** (log10Years - 6)).toFixed(1)}M yr`;
  }
  const log10Univ = log10Years - Math.log10(UNIVERSE_YEARS);
  if (log10Univ < 4) return `${(10 ** log10Univ).toFixed(1)}× age of universe`;
  return `10^${Math.round(log10Univ)}× age of universe`;
}

const CURVES = [
  { key: 'n',    label: 'n',       kind: 'poly', kindText: 'Polynomial',  cls: 'c-n',    color: 'var(--c-pq)',        dash: 'solid',  log10: (n) => Math.log10(Math.max(1, n)) },
  { key: 'n2',   label: 'n²',      kind: 'poly', kindText: 'Polynomial',  cls: 'c-n2',   color: 'var(--c-classical)', dash: 'dashed', log10: (n) => 2 * Math.log10(Math.max(1, n)) },
  { key: 'n3',   label: 'n³',      kind: 'poly', kindText: 'Polynomial',  cls: 'c-n3',   color: 'var(--c-classical)', dash: 'dotted', log10: (n) => 3 * Math.log10(Math.max(1, n)) },
  { key: 'half', label: '2^(n/2)', kind: 'q',    kindText: 'Exponential', cls: 'c-half', color: 'var(--c-quantum)',   dash: 'dashed', log10: (n) => (n / 2) * Math.LOG10E * Math.LN2 },
  { key: 'exp',  label: '2^n',     kind: 'exp',  kindText: 'Exponential', cls: 'c-exp',  color: 'var(--c-danger)',    dash: 'solid',  log10: (n) => n * Math.LOG10E * Math.LN2 },
];

const SPEEDS = [
  { label: '1 laptop (10⁹ ops/s)',          log10Rate: 9 },
  { label: '1,000× cluster (10¹² ops/s)',   log10Rate: 12 },
  { label: 'Global BTC network (10²¹/s)',   log10Rate: 21 },
];

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wgc${++uid}`;

  const state = { n: 64, scale: 'log', speedIdx: 0 };

  // ---------- controls ----------
  const nSlider = el('input', { type: 'range', id: `${id}-n`, min: 4, max: 256, step: 1, value: state.n });
  const nOut = el('output', { for: `${id}-n`, class: 'mono', text: `${state.n} bits` });
  const logBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', text: 'Log scale (n up to 256)' });
  const linBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Linear scale (n up to 24)' });
  const speedSel = el('select', { id: `${id}-spd`, class: 'input', style: 'width:auto' },
    ...SPEEDS.map((s, i) => el('option', { value: String(i), text: s.label })));

  const presetWrap = el('div', { class: 'presets', role: 'group', 'aria-label': 'Input size presets' },
    el('span', { class: 'muted', text: 'Jump to:' }));
  for (const p of [
    { n: 16, label: 'n = 16' },
    { n: 32, label: 'n = 32' },
    { n: 64, label: 'n = 64' },
    { n: 128, label: 'n = 128' },
    { n: 256, label: 'n = 256 (Bitcoin)' },
  ]) {
    const b = el('button', { type: 'button', class: 'btn', text: p.label });
    b.addEventListener('click', () => {
      if (p.n > 24 && state.scale === 'linear') setScale('log');
      state.n = p.n;
      nSlider.value = String(p.n);
      render();
    });
    presetWrap.append(b);
  }

  const bar1 = el('div', { class: 'bar' },
    el('label', { for: `${id}-n` }, 'Input size n:', nSlider, nOut),
    el('label', { for: `${id}-spd` }, 'Hardware:', speedSel));
  const bar2 = el('div', { class: 'bar' },
    el('div', { class: 'seg', role: 'group', 'aria-label': 'Plot vertical scale' }, logBtn, linBtn),
    presetWrap);

  // ---------- SVG plot ----------
  const W = 600, H = 270;
  const PAD = { l: 56, r: 22, t: 18, b: 36 };
  const PW = W - PAD.l - PAD.r;
  const PH = H - PAD.t - PAD.b;

  const svgEl = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-labelledby': `${id}-desc` });
  const svgDesc = svg('title', { id: `${id}-desc` });
  const gridG = svg('g');
  const curvesG = svg('g');
  const markerLine = svg('line', { class: 'marker-line', y1: PAD.t, y2: PAD.t + PH });
  const dotsG = svg('g');
  const axisXLabel = svg('text', { class: 'axis-lbl', x: PAD.l + PW / 2, y: H - 6, 'text-anchor': 'middle' });
  axisXLabel.textContent = 'Input size n (bits)';
  svgEl.append(svgDesc, gridG, curvesG, markerLine, dotsG, axisXLabel);

  // ---------- legend ----------
  const legend = el('div', { class: 'legend', 'aria-label': 'Curve legend' });
  for (const c of CURVES) {
    const sw = el('span', { class: 'swatch', style: `color:${c.color};border-top-style:${c.dash}`, 'aria-hidden': 'true' });
    legend.append(el('span', { class: 'leg-item' }, sw, c.label));
  }

  // ---------- readout table ----------
  const tbody = el('tbody');
  const tableWrap = el('div', { class: 'table-wrap' },
    el('table', {},
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col', text: 'Growth' }),
        el('th', { scope: 'col', text: 'Class' }),
        el('th', { scope: 'col', text: 'Operations at n' }),
        el('th', { scope: 'col', text: 'Estimated time' }))),
      tbody));

  const insight = el('p', { class: 'readout', 'aria-live': 'polite', style: 'margin:0' });

  host.append(el('div', { class: 'w-gc' }, bar1, bar2, svgEl, legend, tableWrap, insight));

  function setScale(next) {
    state.scale = next;
    logBtn.setAttribute('aria-pressed', String(next === 'log'));
    linBtn.setAttribute('aria-pressed', String(next === 'linear'));
    if (next === 'linear') {
      nSlider.max = '24';
      if (state.n > 24) state.n = 20;
      nSlider.value = String(state.n);
    } else {
      nSlider.max = '256';
      nSlider.value = String(state.n);
    }
    render();
  }

  function render() {
    const maxN = state.scale === 'linear' ? 24 : 256;
    const minN = 4;
    const n = Math.min(maxN, Math.max(minN, state.n));
    state.n = n;
    nOut.textContent = `${n} bits`;

    gridG.replaceChildren();
    curvesG.replaceChildren();
    dotsG.replaceChildren();

    const xOf = (val) => PAD.l + ((val - minN) / (maxN - minN)) * PW;
    const maxY = state.scale === 'linear' ? 20000 : 80; // linear ops cap or log10 cap (10^80)
    const yOf = (val) => PAD.t + PH - (Math.min(maxY, Math.max(0, val)) / maxY) * PH;

    // Horizontal grid & y-axis labels
    const yTicks = state.scale === 'linear'
      ? [0, 5000, 10000, 15000, 20000]
      : [0, 20, 40, 60, 80];
    for (const yt of yTicks) {
      const y = yOf(yt);
      gridG.append(svg('line', { class: 'grid-line', x1: PAD.l, x2: PAD.l + PW, y1: y, y2: y }));
      const lbl = svg('text', { class: 'axis-lbl', x: PAD.l - 6, y: y + 4, 'text-anchor': 'end' });
      lbl.textContent = state.scale === 'linear'
        ? (yt === 0 ? '0' : `${yt / 1000}k`)
        : (yt === 0 ? '1' : `10^${yt}`);
      gridG.append(lbl);
    }

    // Vertical grid & x-axis labels
    const xTicks = state.scale === 'linear' ? [4, 8, 12, 16, 20, 24] : [4, 64, 128, 192, 256];
    for (const xt of xTicks) {
      const x = xOf(xt);
      gridG.append(svg('line', { class: 'grid-line', x1: x, x2: x, y1: PAD.t, y2: PAD.t + PH }));
      const lbl = svg('text', { class: 'axis-lbl', x, y: PAD.t + PH + 14, 'text-anchor': 'middle' });
      lbl.textContent = String(xt);
      gridG.append(lbl);
    }

    // Plot curves
    const steps = 80;
    for (const c of CURVES) {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const xv = minN + (i / steps) * (maxN - minN);
        const lv = c.log10(xv);
        const yv = state.scale === 'linear' ? 10 ** lv : lv;
        if (state.scale === 'linear' && yv > maxY * 1.15) {
          // clamp top edge cleanly once
          if (pts.length) pts.push(`${xOf(xv).toFixed(1)},${PAD.t.toFixed(1)}`);
          break;
        }
        pts.push(`${xOf(xv).toFixed(1)},${yOf(yv).toFixed(1)}`);
      }
      if (pts.length > 1) {
        curvesG.append(svg('polyline', { class: `curve ${c.cls}`, points: pts.join(' ') }));
      }
      // Dot at current n
      const lvCur = c.log10(n);
      const yvCur = state.scale === 'linear' ? 10 ** lvCur : lvCur;
      if (state.scale === 'log' || yvCur <= maxY) {
        dotsG.append(svg('circle', {
          cx: xOf(n),
          cy: yOf(yvCur),
          r: 4.5,
          fill: c.color,
          stroke: 'var(--bg-elev)',
          'stroke-width': 1.5,
        }));
      }
    }

    const mx = xOf(n);
    markerLine.setAttribute('x1', mx);
    markerLine.setAttribute('x2', mx);

    // Table rows
    const rate = SPEEDS[state.speedIdx].log10Rate;
    tbody.replaceChildren();
    for (const c of CURVES) {
      const lv = c.log10(n);
      const timeStr = formatTimeFromLog10Sec(lv - rate);
      const tr = el('tr', {},
        el('td', { class: 'mono', text: c.label }),
        el('td', {}, el('span', { class: `zone-tag ${c.kind}`, text: c.kindText })),
        el('td', { class: 'mono', text: formatOpsFromLog10(lv) }),
        el('td', { class: 'mono', text: timeStr }));
      tbody.append(tr);
    }

    const n3Time = formatTimeFromLog10Sec(CURVES[2].log10(n) - rate);
    const halfTime = formatTimeFromLog10Sec(CURVES[3].log10(n) - rate);
    const expTime = formatTimeFromLog10Sec(CURVES[4].log10(n) - rate);
    svgDesc.textContent = `Growth curves at n = ${n} bits on ${state.scale} scale. Cubic n³ takes ${n3Time}, while 2^(n/2) takes ${halfTime} and 2^n takes ${expTime}.`;
    insight.textContent = n >= 128
      ? `At n = ${n} bits (${SPEEDS[state.speedIdx].label}): polynomial n³ finishes in ${n3Time}, whereas 2^(n/2) takes ${halfTime} and 2^n takes ${expTime}. That cliff is why Shor (polynomial) breaks keys while Grover (2^(n/2)) still hits a wall.`
      : `At n = ${n} bits (${SPEEDS[state.speedIdx].label}): polynomial n³ takes ${n3Time}, 2^(n/2) takes ${halfTime}, and 2^n takes ${expTime}. Drag n toward 128 or 256 to feel the wall.`;
  }

  nSlider.addEventListener('input', () => { state.n = Number(nSlider.value); render(); });
  speedSel.addEventListener('change', () => { state.speedIdx = Number(speedSel.value); render(); });
  logBtn.addEventListener('click', () => setScale('log'));
  linBtn.addEventListener('click', () => setScale('linear'));

  render();
}
