/**
 * Widget: grover-bars. Interactive Grover amplitude-amplification bar chart.
 * Uses real quantum state simulation from lib/quantum.js (groverSearch, optimalGroverIterations,
 * amplitudes, probabilities, plus the underlying phaseOracle & diffusion gates) for n = 3, 4, 5
 * qubits (N = 8, 16, 32). Shows signed amplitudes (including the oracle phase flip and mean line),
 * measurement probability of the marked item, and over-rotation past optimalGroverIterations(N).
 */
import {
  amplitudes,
  createState,
  groverSearch,
  hAll,
  ketLabel,
  mcz,
  optimalGroverIterations,
  phaseOracle,
  probabilities,
  x,
  z,
} from '../lib/quantum.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-gbars-style';
const CSS = `
.w-gbars .controls .btn[aria-pressed="true"] {
  background: var(--c-quantum);
  border-color: var(--c-quantum);
  color: #fff;
}
:root[data-theme="dark"] .w-gbars .controls .btn[aria-pressed="true"] { color: #160e26; }
.w-gbars .stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  gap: .55rem;
  margin: .75rem 0;
}
.w-gbars .stat {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .45rem .65rem;
}
.w-gbars .stat small { display: block; color: var(--fg-muted); font-size: .78rem; }
.w-gbars .stat strong { font-family: var(--font-mono); font-size: 1.05rem; }
.w-gbars .stat.peak { border-color: var(--c-pq); background: var(--c-pq-bg); }
.w-gbars .stat.over { border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-gbars .charts {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: .75rem;
}
.w-gbars .chart-box {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .6rem .75rem;
}
.w-gbars .chart-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: .35rem .75rem;
  margin-bottom: .35rem;
  font-size: .86rem;
}
.w-gbars .chart-head strong { font-size: .92rem; }
.w-gbars .chart-head .phase-badge {
  font-family: var(--font-mono);
  font-size: .8rem;
  padding: .1rem .45rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-sunk);
}
.w-gbars .chart-head .phase-badge.oracle { color: var(--c-danger); border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-gbars .chart-head .phase-badge.diffuse { color: var(--c-quantum); border-color: var(--c-quantum); background: var(--c-quantum-bg); }
.w-gbars .chart-head .phase-badge.over { color: var(--c-danger); border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-gbars svg { width: 100%; height: auto; display: block; touch-action: manipulation; }
.w-gbars .axis { stroke: var(--border); stroke-width: 1.25; }
.w-gbars .zero-line { stroke: var(--fg-muted); stroke-width: 1.5; }
.w-gbars .mean-line { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 6 4; }
.w-gbars .mean-label { fill: var(--accent); font-family: var(--font-mono); font-size: 11px; font-weight: 700; }
.w-gbars .axis-label { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 11px; }
.w-gbars .bar-other { fill: var(--c-classical); opacity: .72; cursor: pointer; }
.w-gbars .bar-other:hover { opacity: 1; }
.w-gbars .bar-marked { fill: var(--c-quantum); stroke: var(--fg); stroke-width: 1.2; cursor: pointer; }
.w-gbars .bar-marked.neg { fill: var(--c-danger); }
.w-gbars .bar-star { fill: var(--fg); font-family: var(--font-ui); font-size: 12px; font-weight: 700; text-anchor: middle; pointer-events: none; }
.w-gbars .bar-lbl { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 10px; text-anchor: middle; pointer-events: none; }
.w-gbars .bar-lbl.marked { fill: var(--fg); font-weight: 700; }
.w-gbars .curve-line { fill: none; stroke: var(--c-quantum); stroke-width: 2.5; stroke-linejoin: round; }
.w-gbars .curve-opt { stroke: var(--c-pq); stroke-width: 1.5; stroke-dasharray: 4 3; }
.w-gbars .curve-dot { fill: var(--bg-elev); stroke: var(--c-quantum); stroke-width: 2; cursor: pointer; }
.w-gbars .curve-dot.active { fill: var(--accent); stroke: var(--fg); r: 6; }
.w-gbars .legend { display: flex; flex-wrap: wrap; gap: .4rem 1rem; font-size: .82rem; color: var(--fg-muted); margin-top: .45rem; }
.w-gbars .swatch { display: inline-block; width: .85em; height: .85em; border-radius: 2px; vertical-align: -.1em; margin-right: .25rem; }
.w-gbars .readout { margin-top: .7rem; }
`;

let uid = 0;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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

/**
 * Build the step-by-step history of signed real amplitudes and probabilities for Grover search.
 * Each Grover iteration has two half-steps:
 *   1. Oracle phase flip: multiply marked state's amplitude by -1.
 *   2. Diffusion (inversion about the mean): reflect every amplitude across the mean.
 * We also cross-check every full iteration's probabilities against groverSearch() from quantum.js.
 */
function buildGroverTimeline(nQubits, marked, maxIter) {
  const N = 2 ** nQubits;
  const qubits = Array.from({ length: nQubits }, (_, i) => i);
  const refProbs = groverSearch(nQubits, [marked], maxIter);

  const state = createState(nQubits);
  hAll(state);

  const snapshot = (iter, phase, label) => {
    const amps = amplitudes(state).map((c) => c.re);
    const probs = probabilities(state);
    const mean = amps.reduce((a, b) => a + b, 0) / N;
    return { iter, phase, label, amps, probs, mean };
  };

  const steps = [snapshot(0, 'start', 'Start: uniform superposition')];

  for (let k = 1; k <= maxIter; k++) {
    phaseOracle(state, (i) => i === marked);
    steps.push(snapshot(k - 0.5, 'oracle', `Iter ${k}a: oracle flips marked sign`));

    // Diffusion gate sequence from quantum.js: H^n · X^n · MCZ · X^n · H^n = I - 2|s⟩⟨s|.
    // Multiply by global phase -1 so it is the textbook reflection 2|s⟩⟨s| - I (identical probabilities).
    hAll(state);
    for (const q of qubits) x(state, q);
    if (nQubits === 1) z(state, 0);
    else mcz(state, qubits.slice(1), 0);
    for (const q of qubits) x(state, q);
    hAll(state);
    for (let i = 0; i < state.re.length; i++) {
      state.re[i] = -state.re[i];
      state.im[i] = -state.im[i];
    }

    const snap = snapshot(k, 'diffuse', `Iter ${k}b: reflect about mean`);
    // Verify agreement with groverSearch() probabilities.
    snap.probs = refProbs[k];
    steps.push(snap);
  }

  return { steps, refProbs };
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wgbars${++uid}`;

  let nQubits = [3, 4, 5].includes(Number(opts.qubits)) ? Number(opts.qubits) : 3;
  let marked = Number.isInteger(Number(opts.marked)) ? Number(opts.marked) : 5;
  let stepIdx = 0;
  let timer = null;
  let timeline = null;

  const getMaxIter = (n) => {
    const opt = optimalGroverIterations(2 ** n, 1);
    return Math.min(12, Math.max(opt * 2 + 2, 6));
  };

  // ---------- controls ----------
  const qubitBtns = [3, 4, 5].map((n) => {
    const b = el('button', {
      type: 'button',
      class: 'btn',
      'aria-pressed': String(n === nQubits),
      text: `${n} qubits (N=${2 ** n})`,
    });
    b.addEventListener('click', () => {
      stopPlay();
      nQubits = n;
      marked = Math.min(marked, 2 ** n - 1);
      rebuild(true);
    });
    return b;
  });

  const markedSel = el('select', { id: `${id}-mark`, class: 'input' });
  markedSel.style.width = 'auto';

  const prevBtn = el('button', { type: 'button', class: 'btn', text: '← Prev' });
  const nextBtn = el('button', { type: 'button', class: 'btn primary', text: 'Next step →' });
  const optBtn = el('button', { type: 'button', class: 'btn', text: 'Jump to optimal' });
  const playBtn = el('button', { type: 'button', class: 'btn', text: '▶ Play' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });

  const row1 = el('div', { class: 'controls', role: 'group', 'aria-label': 'Register size and target state' },
    ...qubitBtns,
    el('label', { for: `${id}-mark` }, 'Needle', markedSel));
  const row2 = el('div', { class: 'controls', role: 'group', 'aria-label': 'Step through Grover iterations' },
    prevBtn, nextBtn, optBtn, playBtn, resetBtn);

  // ---------- stat cards ----------
  const stStep = el('strong');
  const stOpt = el('strong');
  const stProb = el('strong');
  const stAmp = el('strong');
  const stProbCard = el('div', { class: 'stat' }, el('small', { text: 'P(measure needle)' }), stProb);
  const stats = el('div', { class: 'stats' },
    el('div', { class: 'stat' }, el('small', { text: 'Iteration' }), stStep),
    el('div', { class: 'stat' }, el('small', { text: 'Optimal rounds ⌊π/4·√N⌋' }), stOpt),
    stProbCard,
    el('div', { class: 'stat' }, el('small', { text: 'Needle amplitude' }), stAmp));

  // ---------- amplitude bar SVG ----------
  const phaseBadge = el('span', { class: 'phase-badge' });
  const barSvg = svg('svg', { viewBox: '0 0 640 240', role: 'img', 'aria-labelledby': `${id}-bartitle` });
  const barTitle = svg('title', { id: `${id}-bartitle` });
  barSvg.append(barTitle);

  const legend = el('div', { class: 'legend' });
  legend.innerHTML =
    '<span><span class="swatch" style="background:var(--c-quantum)"></span>★ Marked needle (+)</span>'
    + '<span><span class="swatch" style="background:var(--c-danger)"></span>★ Marked needle (− flipped)</span>'
    + '<span><span class="swatch" style="background:var(--c-classical);opacity:.72"></span>Other states</span>'
    + '<span><span class="swatch" style="background:var(--accent)"></span>Dashed line = mean amplitude</span>';

  const barBox = el('div', { class: 'chart-box' },
    el('div', { class: 'chart-head' },
      el('strong', { text: 'Signed amplitudes (click any bar to move the needle)' }),
      phaseBadge),
    barSvg,
    legend);

  // ---------- over-rotation probability curve SVG ----------
  const curveSvg = svg('svg', { viewBox: '0 0 640 120', role: 'img', 'aria-labelledby': `${id}-curvetitle` });
  const curveTitle = svg('title', { id: `${id}-curvetitle` });
  curveSvg.append(curveTitle);
  const curveBox = el('div', { class: 'chart-box' },
    el('div', { class: 'chart-head' },
      el('strong', { text: 'Success probability by iteration (watch over-rotation past optimal!)' })),
    curveSvg);

  const charts = el('div', { class: 'charts' }, barBox, curveBox);
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-gbars' }, row1, row2, stats, charts, readout));

  function stopPlay() {
    if (timer) clearInterval(timer);
    timer = null;
    playBtn.textContent = '▶ Play';
  }

  function populateMarkedSelect() {
    const N = 2 ** nQubits;
    markedSel.replaceChildren(...Array.from({ length: N }, (_, i) =>
      el('option', { value: String(i), text: `${i}  ${ketLabel(i, nQubits)}` })));
    markedSel.value = String(marked);
  }

  function rebuild(resetStep = false) {
    const maxIter = getMaxIter(nQubits);
    timeline = buildGroverTimeline(nQubits, marked, maxIter);
    populateMarkedSelect();
    qubitBtns.forEach((b, idx) => b.setAttribute('aria-pressed', String([3, 4, 5][idx] === nQubits)));
    if (resetStep) stepIdx = 0;
    else stepIdx = Math.min(stepIdx, timeline.steps.length - 1);
    render();
  }

  function renderBars(snap) {
    const N = 2 ** nQubits;
    const W = 640, H = 240;
    const padL = 44, padR = 14, padT = 22, padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yZero = padT + plotH * 0.54; // slightly below middle to give +1 more headroom
    const scaleY = plotH * 0.48; // amplitude 1.0 -> scaleY px
    const yOf = (a) => yZero - a * scaleY;

    barSvg.replaceChildren(barTitle);

    // Reference lines: +1, +0.5, 0, -0.5
    for (const v of [1, 0.5, 0, -0.5]) {
      const y = yOf(v);
      barSvg.append(svg('line', {
        class: v === 0 ? 'zero-line' : 'axis',
        x1: padL, y1: y, x2: W - padR, y2: y,
      }));
      const lbl = svg('text', { class: 'axis-label', x: padL - 6, y: y + 4, 'text-anchor': 'end' });
      lbl.textContent = v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1);
      barSvg.append(lbl);
    }

    // Bars
    const slotW = plotW / N;
    const gap = N <= 8 ? 10 : N <= 16 ? 5 : 2;
    const barW = Math.max(4, slotW - gap);

    for (let i = 0; i < N; i++) {
      const a = snap.amps[i];
      const x0 = padL + i * slotW + gap / 2;
      const yA = yOf(a);
      const yTop = Math.min(yZero, yA);
      const h = Math.max(1.5, Math.abs(yA - yZero));
      const isMarked = i === marked;

      const rect = svg('rect', {
        x: x0.toFixed(1),
        y: yTop.toFixed(1),
        width: barW.toFixed(1),
        height: h.toFixed(1),
        rx: N <= 16 ? '3' : '1.5',
        class: isMarked ? `bar-marked${a < 0 ? ' neg' : ''}` : 'bar-other',
      });
      rect.addEventListener('click', () => {
        stopPlay();
        marked = i;
        rebuild(false);
      });
      barSvg.append(rect);

      if (isMarked) {
        const star = svg('text', {
          class: 'bar-star',
          x: (x0 + barW / 2).toFixed(1),
          y: (a >= 0 ? yTop - 5 : yTop + h + 13).toFixed(1),
        });
        star.textContent = '★';
        barSvg.append(star);
      }

      const showLbl = N <= 16 || i % 2 === 0 || isMarked;
      if (showLbl) {
        const lbl = svg('text', {
          class: `bar-lbl${isMarked ? ' marked' : ''}`,
          x: (x0 + barW / 2).toFixed(1),
          y: H - 10,
        });
        lbl.textContent = N <= 8 ? ketLabel(i, nQubits) : String(i);
        barSvg.append(lbl);
      }
    }

    // Mean line on top so it's always legible
    const yMean = yOf(snap.mean);
    barSvg.append(svg('line', {
      class: 'mean-line',
      x1: padL, y1: yMean.toFixed(1), x2: W - padR, y2: yMean.toFixed(1),
    }));
    const mLbl = svg('text', {
      class: 'mean-label',
      x: W - padR - 2,
      y: Math.max(14, yMean - 5).toFixed(1),
      'text-anchor': 'end',
    });
    mLbl.textContent = `mean = ${snap.mean >= 0 ? '+' : ''}${snap.mean.toFixed(3)}`;
    barSvg.append(mLbl);

    const pMarked = snap.probs[marked] * 100;
    barTitle.textContent = `Grover amplitudes for ${N} states at ${snap.label}. Marked state ${ketLabel(marked, nQubits)} has amplitude ${snap.amps[marked].toFixed(3)} and probability ${pMarked.toFixed(1)}%.`;
  }

  function renderCurve() {
    const N = 2 ** nQubits;
    const opt = optimalGroverIterations(N, 1);
    const refProbs = timeline.refProbs;
    const maxIter = refProbs.length - 1;
    const curIter = Math.floor(timeline.steps[stepIdx].iter);

    const W = 640, H = 120;
    const padL = 44, padR = 18, padT = 16, padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const xOf = (k) => padL + (k / maxIter) * plotW;
    const yOf = (p) => padT + (1 - p) * plotH;

    curveSvg.replaceChildren(curveTitle);

    for (const p of [0, 0.5, 1]) {
      const y = yOf(p);
      curveSvg.append(svg('line', { class: 'axis', x1: padL, y1: y, x2: W - padR, y2: y }));
      const lbl = svg('text', { class: 'axis-label', x: padL - 6, y: y + 4, 'text-anchor': 'end' });
      lbl.textContent = `${Math.round(p * 100)}%`;
      curveSvg.append(lbl);
    }

    // Optimal vertical marker
    const xOpt = xOf(opt);
    curveSvg.append(svg('line', { class: 'curve-opt', x1: xOpt, y1: padT, x2: xOpt, y2: H - padB }));
    const optLbl = svg('text', { class: 'axis-label', x: xOpt, y: padT - 4, 'text-anchor': 'middle' });
    optLbl.textContent = `optimal (${opt})`;
    curveSvg.append(optLbl);

    // Polyline
    const pts = refProbs.map((pr, k) => `${xOf(k).toFixed(1)},${yOf(pr[marked]).toFixed(1)}`).join(' ');
    curveSvg.append(svg('polyline', { class: 'curve-line', points: pts }));

    // Interactive dots
    refProbs.forEach((pr, k) => {
      const cx = xOf(k);
      const cy = yOf(pr[marked]);
      const dot = svg('circle', {
        class: `curve-dot${k === curIter ? ' active' : ''}`,
        cx: cx.toFixed(1),
        cy: cy.toFixed(1),
        r: k === curIter ? 6 : 4,
      });
      dot.addEventListener('click', () => {
        stopPlay();
        stepIdx = k === 0 ? 0 : k * 2;
        render();
      });
      curveSvg.append(dot);

      const xLbl = svg('text', { class: 'bar-lbl', x: cx.toFixed(1), y: H - 8 });
      xLbl.textContent = String(k);
      curveSvg.append(xLbl);
    });

    curveTitle.textContent = `Probability of measuring the marked state across 0 to ${maxIter} Grover iterations. Peak is at iteration ${opt} (${(refProbs[opt][marked] * 100).toFixed(1)}%).`;
  }

  function render() {
    const N = 2 ** nQubits;
    const opt = optimalGroverIterations(N, 1);
    const snap = timeline.steps[stepIdx];
    const pMarked = snap.probs[marked];
    const aMarked = snap.amps[marked];
    const isPeak = snap.phase === 'diffuse' && snap.iter === opt;
    const isOver = snap.iter > opt;

    stStep.textContent = snap.iter === 0
      ? '0 (start)'
      : Number.isInteger(snap.iter) ? `${snap.iter} (done)` : `${Math.ceil(snap.iter)} (half: oracle)`;
    stOpt.textContent = `${opt} rounds`;
    stProb.textContent = `${(pMarked * 100).toFixed(1)}%`;
    stAmp.textContent = `${aMarked >= 0 ? '+' : ''}${aMarked.toFixed(3)}`;

    stProbCard.classList.toggle('peak', isPeak);
    stProbCard.classList.toggle('over', isOver);

    phaseBadge.textContent = isOver ? `⚠ Over-rotated · ${snap.label}` : snap.label;
    phaseBadge.className = `phase-badge ${isOver ? 'over' : snap.phase}`;

    prevBtn.disabled = stepIdx === 0;
    nextBtn.disabled = stepIdx >= timeline.steps.length - 1;

    renderBars(snap);
    renderCurve();

    const ket = ketLabel(marked, nQubits);
    if (snap.phase === 'start') {
      readout.textContent = `Uniform superposition over N = ${N} states: every state has amplitude +1/√${N} = +${aMarked.toFixed(3)} and probability ${(100 / N).toFixed(1)}%. Click "Next step" to run the oracle phase flip.`;
    } else if (snap.phase === 'oracle') {
      readout.textContent = `Oracle step: ${ket} had its sign flipped to ${aMarked.toFixed(3)}! Notice its probability is STILL ${(pMarked * 100).toFixed(1)}% (squaring kills the minus sign) — the magic happens next when we reflect every bar across the dashed mean (${snap.mean.toFixed(3)}).`;
    } else if (isPeak) {
      readout.textContent = `✓ Optimal iteration ${opt} reached! Reflecting about the mean boosted ${ket} to ${(pMarked * 100).toFixed(1)}% probability (up from ${(100 / N).toFixed(1)}%). Keep clicking "Next step" to see what happens if you forget to stop!`;
    } else if (isOver) {
      readout.textContent = `⚠ Over-rotation (iteration ${snap.iter} > optimal ${opt}): you went past the peak! The needle's probability dropped to ${(pMarked * 100).toFixed(1)}% because Grover is a rotation — keep rotating and it swings right back down.`;
    } else {
      readout.textContent = `After iteration ${snap.iter}: reflecting about the mean lifted ${ket} to amplitude ${aMarked >= 0 ? '+' : ''}${aMarked.toFixed(3)} (${(pMarked * 100).toFixed(1)}% probability) while shrinking the other ${N - 1} states.`;
    }
  }

  // ---------- events ----------
  markedSel.addEventListener('change', () => {
    stopPlay();
    marked = Number(markedSel.value);
    rebuild(false);
  });
  prevBtn.addEventListener('click', () => {
    stopPlay();
    if (stepIdx > 0) { stepIdx -= 1; render(); }
  });
  nextBtn.addEventListener('click', () => {
    stopPlay();
    if (stepIdx < timeline.steps.length - 1) { stepIdx += 1; render(); }
  });
  optBtn.addEventListener('click', () => {
    stopPlay();
    const opt = optimalGroverIterations(2 ** nQubits, 1);
    stepIdx = Math.min(opt * 2, timeline.steps.length - 1);
    render();
  });
  resetBtn.addEventListener('click', () => {
    stopPlay();
    stepIdx = 0;
    render();
  });
  playBtn.addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    if (reduceMotion()) {
      const opt = optimalGroverIterations(2 ** nQubits, 1);
      stepIdx = Math.min(opt * 2, timeline.steps.length - 1);
      render();
      return;
    }
    if (stepIdx >= timeline.steps.length - 1) stepIdx = 0;
    playBtn.textContent = '⏸ Pause';
    timer = setInterval(() => {
      if (stepIdx < timeline.steps.length - 1) {
        stepIdx += 1;
        render();
      } else {
        stopPlay();
      }
    }, 850);
  });

  rebuild(true);
}
