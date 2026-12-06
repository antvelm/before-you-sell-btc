/**
 * Widget: shor-period. Visualizes period-finding for f(x) = a^x mod N on N = 15 or N = 21,
 * alongside the real Quantum Fourier Transform (QFT) measurement probability spikes
 * computed by shorPeriodFinding(a, N) in lib/quantum.js.
 */
import { shorPeriodFinding, modPow, gcd } from '../lib/quantum.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-shor-period-style';
const CSS = `
.w-sp .bar-row { display: flex; flex-wrap: wrap; gap: .5rem .85rem; align-items: center; margin-bottom: .65rem; }
.w-sp .seg { display: inline-flex; flex-wrap: wrap; gap: .35rem; align-items: center; }
.w-sp .seg .btn { min-height: 2.75rem; min-width: 2.75rem; padding: .3rem .7rem; font-family: var(--font-mono); font-size: .92rem; }
.w-sp .seg .btn[aria-pressed="true"] { border-color: var(--c-quantum); background: var(--c-quantum-bg); font-weight: 700; }
.w-sp .panels { display: grid; grid-template-columns: 1fr; gap: .85rem; }
.w-sp .panel { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .7rem .8rem; }
.w-sp .panel-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: .4rem; margin-bottom: .45rem; }
.w-sp .panel-title { font-size: .85rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: var(--fg-muted); margin: 0; }
.w-sp .panel-meta { font-family: var(--font-mono); font-size: .84rem; color: var(--fg-muted); }
.w-sp svg { width: 100%; height: auto; display: block; }
.w-sp .axis { stroke: var(--border); stroke-width: 1.4; }
.w-sp .grid-line { stroke: var(--border); stroke-width: 1; stroke-dasharray: 3 3; opacity: .7; }
.w-sp .seq-line { fill: none; stroke: var(--c-classical); stroke-width: 2; }
.w-sp .seq-dot { fill: var(--c-classical); stroke: var(--bg-elev); stroke-width: 1.5; }
.w-sp .seq-dot.one { fill: var(--accent); stroke: var(--bg-elev); stroke-width: 2; }
.w-sp .period-band { fill: color-mix(in srgb, var(--c-classical-bg) 75%, transparent); }
.w-sp .period-bracket { fill: none; stroke: var(--accent); stroke-width: 2; }
.w-sp .qft-bar { fill: var(--c-quantum); }
.w-sp .qft-bar.peak { fill: var(--accent); }
.w-sp .qft-guide { stroke: var(--accent); stroke-width: 1.25; stroke-dasharray: 3 3; opacity: .75; }
.w-sp .tick { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 10.5px; text-anchor: middle; }
.w-sp .tick-l { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 10.5px; text-anchor: end; dominant-baseline: central; }
.w-sp .peak-lbl { fill: var(--fg); font-family: var(--font-mono); font-size: 10px; font-weight: 700; text-anchor: middle; }
.w-sp .verdict { display: flex; flex-wrap: wrap; gap: .45rem .8rem; align-items: center; margin-top: .7rem; }
.w-sp .pill { font-family: var(--font-mono); font-size: .84rem; font-weight: 700; padding: .2rem .6rem; border-radius: 999px; border: 1px solid var(--border); }
.w-sp .pill.ok { color: var(--c-pq); border-color: var(--c-pq); background: var(--c-pq-bg); }
.w-sp .pill.retry { color: var(--c-danger); border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-sp .readout { margin-top: .65rem; }
`;

const BASES = {
  15: [2, 4, 7, 11, 13],
  21: [2, 4, 5, 8, 10, 11],
};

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

function exactPeriod(a, N) {
  let val = a % N;
  for (let r = 1; r <= N; r++) {
    if (val === 1) return r;
    val = (val * a) % N;
  }
  return N;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wsp${++uid}`;
  const cache = new Map();

  let N = 15;
  let a = 7;

  const nRow = el('div', { class: 'seg', role: 'group', 'aria-label': 'Choose composite modulus N' },
    el('span', { class: 'muted', text: 'Modulus N:' }));
  const aRow = el('div', { class: 'seg', role: 'group', 'aria-label': 'Choose coprime base a' });

  const nBtns = [15, 21].map((val) => {
    const b = el('button', { type: 'button', class: 'btn', text: `N = ${val}`, 'aria-pressed': String(val === N) });
    b.addEventListener('click', () => {
      if (N === val) return;
      N = val;
      a = BASES[N][0];
      rebuildBases();
      render();
    });
    nRow.append(b);
    return b;
  });

  let aBtns = [];
  function rebuildBases() {
    aRow.replaceChildren(el('span', { class: 'muted', text: 'Base a:' }));
    aBtns = BASES[N].map((val) => {
      const b = el('button', { type: 'button', class: 'btn', text: String(val), 'aria-pressed': String(val === a) });
      b.addEventListener('click', () => {
        a = val;
        render();
      });
      aRow.append(b);
      return b;
    });
  }

  const controls = el('div', { class: 'bar-row' }, nRow, aRow);

  // ---------- Panel 1: Sequence a^x mod N ----------
  const seqMeta = el('span', { class: 'panel-meta' });
  const seqSvg = svg('svg', { viewBox: '0 0 600 175', role: 'img', 'aria-labelledby': `${id}-stitle` });
  const seqTitle = svg('title', { id: `${id}-stitle` });
  const seqPanel = el(
    'div',
    { class: 'panel' },
    el('div', { class: 'panel-head' }, el('p', { class: 'panel-title', text: '1. Repeating modular powers f(x) = aˣ mod N' }), seqMeta),
    seqSvg,
  );

  // ---------- Panel 2: Real QFT spikes ----------
  const qftMeta = el('span', { class: 'panel-meta' });
  const qftSvg = svg('svg', { viewBox: '0 0 600 185', role: 'img', 'aria-labelledby': `${id}-qtitle` });
  const qftTitle = svg('title', { id: `${id}-qtitle` });
  const qftPanel = el(
    'div',
    { class: 'panel' },
    el('div', { class: 'panel-head' }, el('p', { class: 'panel-title', text: '2. Real QFT measurement distribution P(y)' }), qftMeta),
    qftSvg,
  );

  const verdict = el('div', { class: 'verdict' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-sp' }, controls, el('div', { class: 'panels' }, seqPanel, qftPanel), verdict, readout));

  function getPeriodFinding(base, modN) {
    const key = `${modN}:${base}`;
    if (!cache.has(key)) {
      cache.set(key, shorPeriodFinding(base, modN));
    }
    return cache.get(key);
  }

  function drawSequence(r) {
    const W = 600;
    const H = 175;
    const PAD = { l: 38, r: 16, t: 22, b: 30 };
    const PW = W - PAD.l - PAD.r;
    const PH = H - PAD.t - PAD.b;
    const maxX = 18;
    const xOf = (xVal) => PAD.l + (xVal / maxX) * PW;
    const yOf = (yVal) => PAD.t + (1 - yVal / N) * PH;

    seqSvg.replaceChildren(seqTitle);

    // Highlight first full period [0, r]
    const bandW = xOf(r) - xOf(0);
    seqSvg.append(svg('rect', { class: 'period-band', x: xOf(0), y: PAD.t, width: bandW, height: PH }));

    // Horizontal guide lines
    for (const yv of [0, Math.round(N / 2), N]) {
      const y = yOf(yv);
      seqSvg.append(svg('line', { class: 'grid-line', x1: PAD.l, y1: y, x2: PAD.l + PW, y2: y }));
      const tl = svg('text', { class: 'tick-l', x: PAD.l - 6, y });
      tl.textContent = String(yv);
      seqSvg.append(tl);
    }

    // Axes
    seqSvg.append(
      svg('line', { class: 'axis', x1: PAD.l, y1: yOf(0), x2: PAD.l + PW, y2: yOf(0) }),
      svg('line', { class: 'axis', x1: PAD.l, y1: PAD.t, x2: PAD.l, y2: yOf(0) }),
    );

    // Period bracket on top
    const bx1 = xOf(0);
    const bx2 = xOf(r);
    seqSvg.append(
      svg('path', { class: 'period-bracket', d: `M ${bx1} ${PAD.t + 6} L ${bx1} ${PAD.t - 4} L ${bx2} ${PAD.t - 4} L ${bx2} ${PAD.t + 6}` }),
    );
    const bLbl = svg('text', { class: 'peak-lbl', x: (bx1 + bx2) / 2, y: PAD.t - 9 });
    bLbl.textContent = `period r = ${r}`;
    seqSvg.append(bLbl);

    // Points and connecting polyline
    const pts = [];
    for (let xVal = 0; xVal <= maxX; xVal++) {
      const v = modPow(a, xVal, N);
      pts.push({ xVal, v, px: xOf(xVal), py: yOf(v) });
    }
    seqSvg.append(svg('polyline', { class: 'seq-line', points: pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ') }));

    for (const p of pts) {
      const isOne = p.v === 1;
      seqSvg.append(svg('circle', { class: `seq-dot${isOne ? ' one' : ''}`, cx: p.px, cy: p.py, r: isOne ? 5 : 3.5 }));
      if (p.xVal % 2 === 0 || p.xVal === r) {
        const xt = svg('text', { class: 'tick', x: p.px, y: yOf(0) + 16 });
        xt.textContent = String(p.xVal);
        seqSvg.append(xt);
      }
      if (p.xVal <= r) {
        const vt = svg('text', { class: 'tick', x: p.px, y: Math.max(PAD.t + 10, p.py - 8) });
        vt.textContent = String(p.v);
        seqSvg.append(vt);
      }
    }

    const cycle = Array.from({ length: r }, (_, k) => modPow(a, k, N)).join(', ');
    seqMeta.textContent = `cycle: ${cycle}, … (repeats every r = ${r})`;
    seqTitle.textContent = `Sequence of ${a}^x mod ${N} for x from 0 to ${maxX}. Repeats with period r = ${r}: ${cycle}.`;
  }

  function drawQft(pf, r) {
    const W = 600;
    const H = 185;
    const PAD = { l: 42, r: 16, t: 24, b: 30 };
    const PW = W - PAD.l - PAD.r;
    const PH = H - PAD.t - PAD.b;
    const dist = pf.distribution;
    const Q = dist.length; // 2^t

    let maxP = 0;
    for (let i = 0; i < Q; i++) if (dist[i] > maxP) maxP = dist[i];
    const yMax = Math.max(0.05, maxP * 1.15);

    const xOf = (yVal) => PAD.l + (yVal / (Q - 1)) * PW;
    const yOf = (p) => PAD.t + (1 - p / yMax) * PH;

    qftSvg.replaceChildren(qftTitle);

    // Axes + y ticks
    qftSvg.append(
      svg('line', { class: 'axis', x1: PAD.l, y1: yOf(0), x2: PAD.l + PW, y2: yOf(0) }),
      svg('line', { class: 'axis', x1: PAD.l, y1: PAD.t, x2: PAD.l, y2: yOf(0) }),
    );
    for (const frac of [0, 0.5, 1]) {
      const pv = frac * yMax;
      const y = yOf(pv);
      qftSvg.append(svg('line', { class: 'grid-line', x1: PAD.l, y1: y, x2: PAD.l + PW, y2: y }));
      const tl = svg('text', { class: 'tick-l', x: PAD.l - 6, y });
      tl.textContent = `${(pv * 100).toFixed(0)}%`;
      qftSvg.append(tl);
    }

    // Ideal multiples s * Q / r
    const peakTargets = [];
    for (let s = 0; s < r; s++) {
      const ideal = (s * Q) / r;
      const nearest = Math.round(ideal);
      peakTargets.push({ s, ideal, nearest });
      const gx = xOf(ideal);
      qftSvg.append(svg('line', { class: 'qft-guide', x1: gx, y1: PAD.t, x2: gx, y2: yOf(0) }));
      const pl = svg('text', { class: 'peak-lbl', x: Math.min(W - 22, Math.max(PAD.l + 14, gx)), y: PAD.t - 8 });
      pl.textContent = s === 0 ? '0' : `${s}/${r}`;
      qftSvg.append(pl);
    }
    const peakSet = new Set(peakTargets.map((t) => t.nearest));

    // Draw all bars with probability > 0.001 (fast & crisp even at Q = 1024)
    const barW = Math.max(2.4, Math.min(6, PW / Q * 1.4));
    for (let yVal = 0; yVal < Q; yVal++) {
      const p = dist[yVal];
      if (p < 0.0015) continue;
      const bx = xOf(yVal) - barW / 2;
      const by = yOf(p);
      const bh = yOf(0) - by;
      const isPeak = peakSet.has(yVal);
      qftSvg.append(svg('rect', { class: `qft-bar${isPeak ? ' peak' : ''}`, x: bx.toFixed(1), y: by.toFixed(1), width: barW.toFixed(1), height: Math.max(1.5, bh).toFixed(1) }));
    }

    // X ticks
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      const yv = Math.round(frac * (Q - 1));
      const xt = svg('text', { class: 'tick', x: xOf(yv), y: yOf(0) + 16 });
      xt.textContent = String(yv);
      qftSvg.append(xt);
    }

    const spikesStr = peakTargets.map((t) => Math.round(t.ideal)).join(', ');
    qftMeta.textContent = `${pf.totalQubits} qubits (${Q} bins = 2^${pf.countingQubits}) · ${r} spikes`;
    qftTitle.textContent = `QFT measurement probabilities over 0 to ${Q - 1} for a=${a}, N=${N}. Sharp spikes appear near ${spikesStr}, which are multiples of ${Q}/${r}.`;
  }

  function render() {
    nBtns.forEach((b, i) => b.setAttribute('aria-pressed', String([15, 21][i] === N)));
    aBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(BASES[N][i] === a)));

    const r = exactPeriod(a, N);
    const pf = getPeriodFinding(a, N);
    const Q = pf.distribution.length;

    drawSequence(r);
    drawQft(pf, r);

    // Classical factor extraction check
    const even = r % 2 === 0;
    const half = even ? modPow(a, r / 2, N) : null;
    const trivial = even && half === N - 1;
    let statusPill;
    let explain;

    if (!even) {
      statusPill = el('span', { class: 'pill retry', text: `✗ r = ${r} is odd — pick another a` });
      explain = `Period r = ${r} is odd, so we cannot form a^(r/2). Shor's algorithm simply discards a = ${a} and tries a new random base (which succeeds with probability ≥ 50%).`;
    } else if (trivial) {
      statusPill = el('span', { class: 'pill retry', text: `✗ ${a}^(${r / 2}) ≡ −1 (mod ${N}) — trivial root` });
      explain = `Period r = ${r} is even, but ${a}^${r / 2} mod ${N} = ${half} ≡ −1 (mod ${N}), which only yields gcd(${half - 1}, ${N}) = 1 and gcd(${half + 1}, ${N}) = ${N}. Pick another a!`;
    } else {
      const f1 = gcd(half - 1, N);
      const f2 = gcd(half + 1, N);
      statusPill = el('span', { class: 'pill ok', text: `✓ Factors found: ${Math.min(f1, f2)} × ${Math.max(f1, f2)} = ${N}` });
      explain =
        `${a}^${r / 2} mod ${N} = ${half}. Since (${half} − 1)(${half} + 1) is divisible by ${N}, ` +
        `gcd(${half} − 1, ${N}) = ${f1} and gcd(${half} + 1, ${N}) = ${f2}.`;
    }

    const spikeList = Array.from({ length: r }, (_, s) => `${s}·${Q}/${r} ≈ ${Math.round((s * Q) / r)}`).join(' · ');
    verdict.replaceChildren(
      el('span', { class: 'pill', text: `Period r = ${r}` }),
      el('span', { class: 'pill', text: `Spikes at s·${Q}/${r}` }),
      statusPill,
    );
    readout.textContent = `${explain}\nQFT spikes (${pf.totalQubits}-qubit simulation): ${spikeList}`;
  }

  rebuildBases();
  render();
}
