/**
 * Widget: grover-mining. Interactive Bitcoin mining comparator contrasting parallel classical ASICs
 * (M machines → M× speedup) against serial Grover quantum miners (M machines → only √M× speedup,
 * Zalka's theorem) plus the clock-speed gap between GHz ASICs and fault-tolerant quantum gates.
 */
import { optimalGroverIterations } from '../lib/quantum.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-gmine-style';
const CSS = `
.w-gmine .controls label { font-size: .92rem; }
.w-gmine .presets .btn { font-size: .86rem; font-weight: 550; }
.w-gmine .presets .btn[aria-pressed="true"] {
  background: var(--c-quantum);
  border-color: var(--c-quantum);
  color: #fff;
}
:root[data-theme="dark"] .w-gmine .presets .btn[aria-pressed="true"] { color: #160e26; }
.w-gmine .grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14.5rem, 1fr));
  gap: .75rem;
  margin: .8rem 0;
}
.w-gmine .card {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
}
.w-gmine .card.classical { border-top: 4px solid var(--c-classical); }
.w-gmine .card.quantum { border-top: 4px solid var(--c-quantum); }
.w-gmine .card h4 { margin: 0 0 .3rem; font-size: .95rem; }
.w-gmine .card .big { font-family: var(--font-mono); font-size: clamp(1.15rem, 3.8vw, 1.45rem); font-weight: 700; margin: .15rem 0 .35rem; }
.w-gmine .card dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: .2rem .65rem; font-size: .86rem; }
.w-gmine .card dt { color: var(--fg-muted); }
.w-gmine .card dd { margin: 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
.w-gmine .chart-box {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .65rem .8rem;
  margin-bottom: .75rem;
}
.w-gmine .chart-box strong { display: block; font-size: .9rem; margin-bottom: .3rem; }
.w-gmine svg { width: 100%; height: auto; display: block; }
.w-gmine .axis { stroke: var(--border); stroke-width: 1; }
.w-gmine .lbl { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 11px; }
.w-gmine .line-cls { fill: none; stroke: var(--c-classical); stroke-width: 3; }
.w-gmine .line-q { fill: none; stroke: var(--c-quantum); stroke-width: 3; stroke-dasharray: 8 4; }
.w-gmine .marker { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 4 3; }
.w-gmine .verdict {
  padding: .7rem .9rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  font-size: .93rem;
}
.w-gmine .verdict.asic { background: var(--c-classical-bg); border-color: var(--c-classical); }
.w-gmine .verdict.quantum { background: var(--c-danger-bg); border-color: var(--c-danger); }
.w-gmine .verdict.tie { background: color-mix(in srgb, var(--accent) 12%, var(--bg-elev)); border-color: var(--accent); }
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

function fmtDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds < 1e-3) return `${(seconds * 1e6).toFixed(1)} µs`;
  if (seconds < 1) return `${(seconds * 1e3).toFixed(1)} ms`;
  if (seconds < 60) return `${seconds.toFixed(1)} sec`;
  if (seconds < 3600) return `${(seconds / 60).toFixed(1)} min`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} hours`;
  if (seconds < 31_557_600) return `${(seconds / 86400).toFixed(1)} days`;
  const yr = seconds / 31_557_600;
  if (yr < 1e6) return `${Math.round(yr).toLocaleString('en-US')} years`;
  const e = Math.floor(Math.log10(yr));
  const m = yr / 10 ** e;
  return `${m.toFixed(1)} × 10^${e} years`;
}

function fmtPow10(exp) {
  if (exp === 0) return '1';
  if (exp <= 6) return (10 ** exp).toLocaleString('en-US');
  return `10^${exp}`;
}

function fmtHz(exp) {
  const units = { 2: '100 Hz', 3: '1 kHz', 4: '10 kHz', 5: '100 kHz', 6: '1 MHz', 7: '10 MHz', 8: '100 MHz', 9: '1 GHz' };
  return units[exp] || `10^${exp} Hz`;
}

const SPEED_PRESETS = [
  { id: 'ftqc', label: 'Realistic FTQC (1 kHz)', qExp: 3 },
  { id: 'fast', label: 'Optimistic FTQC (1 MHz)', qExp: 6 },
  { id: 'scifi', label: 'Sci-fi (1 GHz)', qExp: 9 },
];

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wgmine${++uid}`;

  // Default: Bitcoin difficulty ~80 leading zero bits, 1,000 machines, 10 kHz quantum SHA-256d oracle
  let diffBits = 80;
  let logM = 3; // M = 10^logM machines (0..6 => 1 to 1,000,000)
  let qSpeedExp = 3; // 10^qSpeedExp SHA-256d oracle evaluations / sec
  const ASIC_RATE = 2e14; // 200 TH/s modern Bitcoin ASIC miner

  const diffIn = el('input', { type: 'range', id: `${id}-diff`, min: 52, max: 88, step: 2, value: diffBits });
  const diffOut = el('output', { for: `${id}-diff`, class: 'mono' });
  const mIn = el('input', { type: 'range', id: `${id}-m`, min: 0, max: 6, step: 1, value: logM });
  const mOut = el('output', { for: `${id}-m`, class: 'mono' });
  const qIn = el('input', { type: 'range', id: `${id}-q`, min: 2, max: 9, step: 1, value: qSpeedExp });
  const qOut = el('output', { for: `${id}-q`, class: 'mono' });

  const presetBtns = SPEED_PRESETS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(p.qExp === qSpeedExp), text: p.label });
    b.addEventListener('click', () => {
      qSpeedExp = p.qExp;
      qIn.value = String(qSpeedExp);
      render();
    });
    return b;
  });

  const row1 = el('div', { class: 'controls' },
    el('label', { for: `${id}-diff` }, 'Difficulty (zero bits)', diffIn, diffOut),
    el('label', { for: `${id}-m` }, 'Parallel machines M', mIn, mOut));
  const row2 = el('div', { class: 'controls' },
    el('label', { for: `${id}-q` }, 'Quantum SHA-256d speed', qIn, qOut));
  const row3 = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Quantum clock speed presets' },
    el('span', { text: 'Quantum clock:' }), ...presetBtns);

  // Comparison cards
  const clsTime = el('div', { class: 'big' });
  const clsWork = el('dd');
  const clsScale = el('dd');
  const clsRate = el('dd');

  const qTime = el('div', { class: 'big' });
  const qWork = el('dd');
  const qScale = el('dd');
  const qRate = el('dd');

  const grid = el('div', { class: 'grid' },
    el('div', { class: 'card classical' },
      el('h4', { text: 'Classical ASIC farm (200 TH/s each)' }),
      clsTime,
      el('dl', {},
        el('dt', { text: 'Total hashes' }), clsWork,
        el('dt', { text: 'M-machine speedup' }), clsScale,
        el('dt', { text: 'Combined rate' }), clsRate)),
    el('div', { class: 'card quantum' },
      el('h4', { text: 'Quantum Grover farm' }),
      qTime,
      el('dl', {},
        el('dt', { text: 'Steps per miner' }), qWork,
        el('dt', { text: 'M-machine speedup' }), qScale,
        el('dt', { text: 'Oracle clock' }), qRate)));

  // Parallelism SVG: M vs √M speedup curve
  const scaleSvg = svg('svg', { viewBox: '0 0 600 175', role: 'img', 'aria-labelledby': `${id}-stitle` });
  const scaleTitle = svg('title', { id: `${id}-stitle` });
  scaleSvg.append(scaleTitle);
  const chartBox = el('div', { class: 'chart-box' },
    el('strong', { text: 'Why parallel farms favour ASICs: M× classical speedup (solid) vs. √M× Grover speedup (dashed)' }),
    scaleSvg);

  const verdict = el('div', { class: 'verdict', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-gmine' }, row1, row2, row3, grid, chartBox, verdict));

  function drawChart(M) {
    const W = 600, H = 175;
    const padL = 56, padR = 24, padT = 18, padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const xOf = (e) => padL + (e / 6) * plotW; // log10(M) in 0..6
    const yOf = (e) => padT + (1 - e / 6) * plotH; // log10(speedup) in 0..6

    scaleSvg.replaceChildren(scaleTitle);

    for (const e of [0, 2, 4, 6]) {
      const y = yOf(e);
      scaleSvg.append(svg('line', { class: 'axis', x1: padL, y1: y, x2: W - padR, y2: y }));
      const ly = svg('text', { class: 'lbl', x: padL - 6, y: y + 4, 'text-anchor': 'end' });
      ly.textContent = `${fmtPow10(e)}×`;
      scaleSvg.append(ly);

      const x = xOf(e);
      scaleSvg.append(svg('line', { class: 'axis', x1: x, y1: padT, x2: x, y2: H - padB }));
      const lx = svg('text', { class: 'lbl', x, y: H - 10, 'text-anchor': 'middle' });
      lx.textContent = fmtPow10(e);
      scaleSvg.append(lx);
    }

    // Classical: y = x (M -> M×)
    scaleSvg.append(svg('line', {
      class: 'line-cls',
      x1: xOf(0), y1: yOf(0), x2: xOf(6), y2: yOf(6),
    }));
    // Grover: y = x/2 (M -> √M×)
    scaleSvg.append(svg('line', {
      class: 'line-q',
      x1: xOf(0), y1: yOf(0), x2: xOf(6), y2: yOf(3),
    }));

    // Current M marker
    const xm = xOf(logM);
    scaleSvg.append(svg('line', { class: 'marker', x1: xm, y1: padT, x2: xm, y2: H - padB }));
    scaleSvg.append(svg('circle', { cx: xm, cy: yOf(logM), r: 5, fill: 'var(--c-classical)' }));
    scaleSvg.append(svg('circle', { cx: xm, cy: yOf(logM / 2), r: 5, fill: 'var(--c-quantum)' }));

    const tCls = svg('text', { class: 'lbl', x: xOf(5.85), y: yOf(5.55), 'text-anchor': 'end' });
    tCls.textContent = 'Classical ASICs: M×';
    scaleSvg.append(tCls);
    const tQ = svg('text', { class: 'lbl', x: xOf(5.85), y: yOf(3.2), 'text-anchor': 'end' });
    tQ.textContent = 'Grover miners: √M×';
    scaleSvg.append(tQ);

    scaleTitle.textContent = `Log-log chart of parallel mining speedup for M = ${M.toLocaleString('en-US')} machines: classical ASICs get ${M.toLocaleString('en-US')}x speedup, while Grover gets only ${Math.round(Math.sqrt(M)).toLocaleString('en-US')}x.`;
  }

  function render() {
    const M = 10 ** logM;
    const sqrtM = Math.sqrt(M);
    const qRateHz = 10 ** qSpeedExp;

    diffOut.textContent = `${diffBits} bits`;
    mOut.textContent = `${M.toLocaleString('en-US')}`;
    qOut.textContent = fmtHz(qSpeedExp);
    presetBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(SPEED_PRESETS[i].qExp === qSpeedExp)));

    // Expected classical hashes: 2^diffBits. Time = 2^diffBits / (M * ASIC_RATE)
    const clsHashes = 2 ** diffBits;
    const clsSec = clsHashes / (M * ASIC_RATE);

    // Grover steps when splitting space of size N = 2^diffBits across M independent quantum miners:
    // each searches N/M items -> (π/4) * sqrt(N / M) = (π/4) * 2^(diffBits/2) / sqrt(M).
    // (Cross-checked with optimalGroverIterations for small spaces.)
    const groverSteps = (Math.PI / 4) * (2 ** (diffBits / 2)) / sqrtM;
    const qSec = groverSteps / qRateHz;

    clsTime.textContent = fmtDuration(clsSec);
    clsWork.textContent = `2^${diffBits} hashes`;
    clsScale.textContent = `${M.toLocaleString('en-US')}× (linear)`;
    clsRate.textContent = `${((M * ASIC_RATE) / 1e12).toLocaleString('en-US')} TH/s`;

    qTime.textContent = fmtDuration(qSec);
    qWork.textContent = `≈ ${groverSteps < 1e6 ? Math.round(groverSteps).toLocaleString('en-US') : `${(groverSteps / 10 ** Math.floor(Math.log10(groverSteps))).toFixed(1)} × 10^${Math.floor(Math.log10(groverSteps))}`} serial steps`;
    qScale.textContent = `${sqrtM >= 10 ? Math.round(sqrtM).toLocaleString('en-US') : sqrtM.toFixed(1)}× (√M only!)`;
    qRate.textContent = `${fmtHz(qSpeedExp)} / machine`;

    drawChart(M);

    // Compare against both the classical farm AND Bitcoin's 10-minute block interval (600 s)
    const ratio = qSec / clsSec;
    const breakEvenHz = groverSteps / 600;
    const beExp = Math.log10(breakEvenHz);
    const tinyRef = optimalGroverIterations(2 ** 12, 1);

    if (ratio > 1.25) {
      verdict.className = 'verdict asic';
      verdict.replaceChildren(
        el('strong', { text: '✓ Classical ASICs win here: ' }),
        document.createTextNode(
          `Even with Grover's √N shortcut, ${M.toLocaleString('en-US')} ASICs finish about ${ratio < 1000 ? `${ratio.toFixed(1)}×` : `10^${Math.log10(ratio).toFixed(1)}×`} faster than ${M.toLocaleString('en-US')} quantum miners at ${fmtHz(qSpeedExp)}. `
          + `To mine a ${diffBits}-bit block inside Bitcoin's 10-minute window with ${M.toLocaleString('en-US')} quantum miners, each would need ~10^${beExp.toFixed(1)} SHA-256d oracle calls/sec (ref: optimalGroverIterations(4096) = ${tinyRef}).`));
    } else if (ratio < 0.8) {
      verdict.className = 'verdict quantum';
      verdict.replaceChildren(
        el('strong', { text: '⚠ Quantum farm pulls ahead at these settings: ' }),
        document.createTextNode(
          `At ${fmtHz(qSpeedExp)} per quantum miner, Grover finishes ${(1 / ratio).toFixed(1)}× faster than ${M.toLocaleString('en-US')} ASICs. `
          + `Notice two things: (1) slide M up and watch classical ASICs catch right back up because M grows faster than √M, and (2) even if quantum miners joined the network, Bitcoin's difficulty adjustment would simply raise the target zero bits!`));
    } else {
      verdict.className = 'verdict tie';
      verdict.replaceChildren(
        el('strong', { text: '≈ Roughly neck-and-neck: ' }),
        document.createTextNode(
          `Both farms are within ~25% of each other at ${diffBits} bits and ${fmtHz(qSpeedExp)}. Try increasing M (more machines) to see linear M× parallelism outpace Grover's √M× scaling.`));
    }
  }

  diffIn.addEventListener('input', () => { diffBits = Number(diffIn.value); render(); });
  mIn.addEventListener('input', () => { logM = Number(mIn.value); render(); });
  qIn.addEventListener('input', () => { qSpeedExp = Number(qIn.value); render(); });

  render();
}
