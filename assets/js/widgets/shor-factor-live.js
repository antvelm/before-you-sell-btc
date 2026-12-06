/**
 * Widget: shor-factor-live. Runs real state-vector Shor's algorithm in the browser
 * on N = 15 (12 qubits) or N = 21 (15 qubits) using shorFactor and
 * continuedFractionConvergents from lib/quantum.js.
 * Shows the sampled QFT spike y / 2^t, continued-fraction convergents recovering r,
 * and gcd(a^(r/2) ± 1, N) revealing the prime factors.
 */
import {
  shorFactor,
  continuedFractionConvergents,
  modPow,
  gcd,
  seededRandom,
} from '../lib/quantum.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-shor-live-style';
const CSS = `
.w-sl .ctrl-row { display: flex; flex-wrap: wrap; gap: .5rem .8rem; align-items: center; margin-bottom: .75rem; }
.w-sl .ctrl-row select.input { width: auto; min-width: 6.5rem; }
.w-sl .banner {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .5rem 1rem;
  background: var(--c-pq-bg); border: 1px solid color-mix(in srgb, var(--c-pq) 45%, var(--border));
  border-radius: 8px; padding: .65rem .9rem; margin-bottom: .8rem;
}
.w-sl .banner.fail { background: var(--c-danger-bg); border-color: color-mix(in srgb, var(--c-danger) 45%, var(--border)); }
.w-sl .banner .big { font-family: var(--font-mono); font-size: 1.25rem; font-weight: 800; color: var(--fg); }
.w-sl .banner .meta { font-family: var(--font-mono); font-size: .85rem; color: var(--fg-muted); }
.w-sl .attempt-tabs { display: flex; flex-wrap: wrap; gap: .35rem; margin-bottom: .65rem; }
.w-sl .attempt-tabs .btn { min-height: 2.75rem; font-size: .85rem; font-family: var(--font-mono); padding: .25rem .65rem; }
.w-sl .attempt-tabs .btn[aria-pressed="true"] { border-color: var(--accent); background: var(--bg-elev); box-shadow: inset 0 0 0 1.5px var(--accent); }
.w-sl .steps { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.w-sl .step { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .7rem .8rem; }
.w-sl .step.quantum { border-top: 3px solid var(--c-quantum); }
.w-sl .step.classical { border-top: 3px solid var(--c-classical); }
.w-sl .step h4 { margin: 0 0 .4rem; font-size: .92rem; display: flex; align-items: center; gap: .4rem; }
.w-sl .step p { margin: .3rem 0; font-size: .9rem; line-height: 1.45; }
.w-sl .step svg { width: 100%; height: auto; display: block; margin-top: .45rem; }
.w-sl .spark-bar { fill: var(--c-quantum); opacity: .75; }
.w-sl .spark-hit { fill: var(--accent); }
.w-sl .spark-axis { stroke: var(--border); stroke-width: 1.2; }
.w-sl .spark-lbl { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 10px; }
.w-sl .cf-table { width: 100%; font-size: .84rem; margin: .45rem 0 0; font-family: var(--font-mono); }
.w-sl .cf-table th, .w-sl .cf-table td { padding: .28rem .4rem; }
.w-sl .cf-table tr.hit { background: var(--c-pq-bg); font-weight: 700; }
.w-sl .cf-lab { margin-top: .85rem; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .7rem .85rem; }
.w-sl .cf-lab h4 { margin: 0 0 .45rem; font-size: .92rem; }
.w-sl .cf-inputs { display: flex; flex-wrap: wrap; gap: .45rem .65rem; align-items: center; font-size: .9rem; }
.w-sl .cf-inputs input[type="number"] { width: 5.5rem; }
.w-sl .cf-chips { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .5rem; }
.w-sl .cf-chip { font-family: var(--font-mono); font-size: .84rem; padding: .2rem .55rem; border-radius: 6px; border: 1px solid var(--border); background: var(--bg-sunk); }
.w-sl .readout { margin-top: .7rem; }
@media (max-width: 720px) { .w-sl .steps { grid-template-columns: 1fr; } }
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

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wsl${++uid}`;

  let N = 15;
  let fixedA = 'auto';
  let lastResult = null;
  let selectedAttempt = 0;

  const nSel = el(
    'select',
    { id: `${id}-n`, class: 'input' },
    el('option', { value: '15', text: 'N = 15 (12 qubits)' }),
    el('option', { value: '21', text: 'N = 21 (15 qubits)' }),
  );
  const aSel = el('select', { id: `${id}-a`, class: 'input' });
  const runBtn = el('button', { type: 'button', class: 'btn primary', text: 'Run live quantum simulation' });

  function populateBases() {
    const opts = N === 15 ? [2, 4, 7, 11, 13] : [2, 4, 5, 8, 10, 11];
    aSel.replaceChildren(
      el('option', { value: 'auto', text: 'Random a' }),
      ...opts.map((v) => el('option', { value: String(v), text: `a = ${v}` })),
    );
    aSel.value = fixedA === 'auto' || opts.includes(Number(fixedA)) ? fixedA : 'auto';
    fixedA = aSel.value;
  }

  const ctrlRow = el(
    'div',
    { class: 'ctrl-row' },
    el('label', { for: `${id}-n`, text: 'Factor:' }),
    nSel,
    el('label', { for: `${id}-a`, text: 'Base:' }),
    aSel,
    runBtn,
  );

  const banner = el('div', { class: 'banner' });
  const attemptTabs = el('div', { class: 'attempt-tabs', role: 'group', 'aria-label': 'Inspect individual attempts' });
  const stepsEl = el('div', { class: 'steps' });

  // ---------- Interactive continued-fractions scratchpad ----------
  const cfNum = el('input', { type: 'number', id: `${id}-cfn`, min: '1', max: '4095', value: '171', inputmode: 'numeric' });
  const cfDen = el('input', { type: 'number', id: `${id}-cfd`, min: '2', max: '4096', value: '1024', inputmode: 'numeric' });
  const cfLim = el('input', { type: 'number', id: `${id}-cfl`, min: '2', max: '500', value: '20', inputmode: 'numeric' });
  const cfChips = el('div', { class: 'cf-chips', 'aria-live': 'polite' });
  const cfLab = el(
    'div',
    { class: 'cf-lab' },
    el('h4', { text: 'Continued-fraction snap test: turn any noisy QFT reading y / 2ᵗ into s / r' }),
    el(
      'div',
      { class: 'cf-inputs' },
      el('label', { for: `${id}-cfn`, text: 'y =' }),
      cfNum,
      el('label', { for: `${id}-cfd`, text: '/ 2ᵗ =' }),
      cfDen,
      el('label', { for: `${id}-cfl`, text: 'max denom (< N):' }),
      cfLim,
    ),
    cfChips,
  );

  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-sl' }, ctrlRow, banner, attemptTabs, stepsEl, cfLab, readout));

  function renderCfLab() {
    const num = Math.max(0, Math.min(4095, Math.round(Number(cfNum.value) || 0)));
    const den = Math.max(1, Math.min(4096, Math.round(Number(cfDen.value) || 1)));
    const lim = Math.max(1, Math.min(500, Math.round(Number(cfLim.value) || 20)));
    const convs = continuedFractionConvergents([num, den], lim);
    const exact = num / den;
    cfChips.replaceChildren(
      el('span', { class: 'cf-chip', text: `${num}/${den} = ${exact.toFixed(5)} →` }),
      ...convs.map((c) => {
        const err = Math.abs(c.numerator / c.denominator - exact);
        return el('span', {
          class: 'cf-chip',
          text: `${c.numerator}/${c.denominator} (err ${err.toFixed(4)})`,
        });
      }),
    );
  }

  function makeSparkline(att) {
    const W = 280;
    const H = 86;
    const PAD = { l: 8, r: 8, t: 14, b: 18 };
    const PW = W - PAD.l - PAD.r;
    const PH = H - PAD.t - PAD.b;
    const dist = att.distribution;
    const Q = dist.length;
    let maxP = 0;
    for (let i = 0; i < Q; i++) if (dist[i] > maxP) maxP = dist[i];

    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `QFT distribution with sampled spike at y = ${att.measured} out of ${Q}` });
    s.append(svg('line', { class: 'spark-axis', x1: PAD.l, y1: PAD.t + PH, x2: PAD.l + PW, y2: PAD.t + PH }));

    const bw = Math.max(2.2, (PW / Q) * 1.5);
    for (let i = 0; i < Q; i++) {
      if (dist[i] < 0.002 && i !== att.measured) continue;
      const x = PAD.l + (i / (Q - 1)) * PW - bw / 2;
      const h = (dist[i] / Math.max(0.05, maxP)) * PH;
      const isHit = i === att.measured;
      s.append(svg('rect', { class: isHit ? 'spark-hit' : 'spark-bar', x: x.toFixed(1), y: (PAD.t + PH - h).toFixed(1), width: (isHit ? bw + 1.5 : bw).toFixed(1), height: Math.max(2, h).toFixed(1) }));
    }
    const hitX = Math.min(W - 44, Math.max(PAD.l + 4, PAD.l + (att.measured / (Q - 1)) * PW));
    const hitLbl = svg('text', { class: 'spark-lbl', x: hitX, y: 10 });
    hitLbl.textContent = `y=${att.measured}`;
    const endLbl = svg('text', { class: 'spark-lbl', x: W - 4, y: H - 4, 'text-anchor': 'end' });
    endLbl.textContent = `2^${att.countingQubits}=${Q}`;
    const startLbl = svg('text', { class: 'spark-lbl', x: PAD.l, y: H - 4 });
    startLbl.textContent = '0';
    s.append(hitLbl, startLbl, endLbl);
    return s;
  }

  function renderAttempt() {
    if (!lastResult) return;
    const atts = lastResult.attempts;
    const att = atts[selectedAttempt] || atts[atts.length - 1];

    attemptTabs.replaceChildren(
      ...atts.map((item, idx) => {
        const tag = item.outcome === 'success' || item.outcome === 'lucky-gcd' ? '✓' : '↺';
        const b = el('button', {
          type: 'button',
          class: 'btn',
          'aria-pressed': String(idx === selectedAttempt),
          text: `Try ${item.attempt} (a=${item.a}) ${tag}`,
        });
        b.addEventListener('click', () => {
          selectedAttempt = idx;
          renderAttempt();
        });
        return b;
      }),
    );

    // Step 1: Classical setup
    const s1 = el(
      'div',
      { class: 'step classical' },
      el('h4', { text: '1. Classical setup' }),
      el('p', { text: `Picked a = ${att.a} for N = ${lastResult.N}.` }),
      el('p', {
        text:
          att.gcd > 1
            ? `Lucky hit! gcd(${att.a}, ${lastResult.N}) = ${att.gcd} immediately splits ${lastResult.N} without even running the quantum circuit.`
            : `gcd(${att.a}, ${lastResult.N}) = 1 (coprime), so we hand f(x) = ${att.a}ˣ mod ${lastResult.N} to the quantum period-finder.`,
      }),
    );

    if (att.outcome === 'lucky-gcd') {
      stepsEl.replaceChildren(s1);
      return;
    }

    const Q = 2 ** att.countingQubits;

    // Step 2: Quantum simulation
    const s2 = el(
      'div',
      { class: 'step quantum' },
      el('h4', { text: '2. Quantum QFT measurement' }),
      el('p', {
        text: `Simulated ${att.totalQubits} qubits (${(2 ** att.totalQubits).toLocaleString()} amplitudes). Measured counting register y = ${att.measured} out of ${Q} (phase φ = ${att.phase.toFixed(4)}).`,
      }),
      makeSparkline(att),
    );

    // Step 3: Continued fractions
    const tbody = el('tbody');
    const convs = att.convergents || [];
    for (const c of convs) {
      const check = modPow(att.a, c.denominator, lastResult.N);
      const isWinner = att.r !== null && (c.denominator === att.r || (att.r % c.denominator === 0 && check === 1));
      const tr = el(
        'tr',
        { class: isWinner ? 'hit' : '' },
        el('td', { text: `${c.numerator}/${c.denominator}` }),
        el('td', { text: (c.numerator / c.denominator).toFixed(4) }),
        el('td', { text: `${att.a}^${c.denominator} ≡ ${check}` }),
      );
      tbody.append(tr);
    }
    const cfTable = el(
      'table',
      { class: 'cf-table' },
      el('thead', {}, el('tr', {}, el('th', { text: 'p/q' }), el('th', { text: 'value' }), el('th', { text: `mod ${lastResult.N}` }))),
      tbody,
    );
    const s3 = el(
      'div',
      { class: 'step classical' },
      el('h4', { text: '3. Continued fractions → period r' }),
      el('p', {
        text:
          att.r !== null
            ? `Convergents of ${att.measured}/${Q} recover period r = ${att.r} (${att.a}^${att.r} ≡ 1 mod ${lastResult.N}).`
            : `Measured y = ${att.measured} gave no valid period (e.g., landed on y = 0 or a shared factor cancelled r). Quantum step simply runs again.`,
      }),
      cfTable,
    );

    // Step 4: GCD factor extraction
    let s4Text;
    if (att.r === null) {
      s4Text = 'Skipped — need a valid period r first.';
    } else if (att.outcome === 'odd-period') {
      s4Text = `r = ${att.r} is odd, so a^(r/2) is not an integer. Try a different base a.`;
    } else if (att.outcome === 'trivial-root') {
      s4Text = `${att.a}^${att.r / 2} ≡ ${att.halfPower} ≡ −1 (mod ${lastResult.N}), giving only trivial factors. Try another a.`;
    } else {
      const [p, q] = att.factors;
      s4Text =
        `${att.a}^(${att.r}/2) mod ${lastResult.N} = ${att.halfPower}. ` +
        `gcd(${att.halfPower} − 1, ${lastResult.N}) = ${p}, gcd(${att.halfPower} + 1, ${lastResult.N}) = ${q} → ` +
        `${lastResult.N} = ${lastResult.factors[0]} × ${lastResult.factors[1]}!`;
    }
    const s4 = el(
      'div',
      { class: 'step classical' },
      el('h4', { text: '4. Euclid’s gcd finishes the job' }),
      el('p', { text: s4Text }),
    );

    stepsEl.replaceChildren(s1, s2, s3, s4);

    // Sync scratchpad to this measurement
    if (att.measured > 0) {
      cfNum.value = String(att.measured);
      cfDen.value = String(Q);
      cfLim.value = String(lastResult.N - 1);
      renderCfLab();
    }
  }

  function runSimulation(rng = Math.random) {
    const aOpt = fixedA === 'auto' ? undefined : Number(fixedA);
    lastResult = shorFactor(N, { a: aOpt, rng, maxAttempts: 12 });
    selectedAttempt = Math.max(0, lastResult.attempts.length - 1);

    banner.className = `banner${lastResult.success ? '' : ' fail'}`;
    if (lastResult.success) {
      banner.replaceChildren(
        el('span', { class: 'big', text: `✓ ${N} = ${lastResult.factors[0]} × ${lastResult.factors[1]}` }),
        el('span', {
          class: 'meta',
          text: `${lastResult.attempts.length} attempt${lastResult.attempts.length === 1 ? '' : 's'} · simulated in ${lastResult.elapsedMs} ms`,
        }),
      );
    } else {
      banner.replaceChildren(
        el('span', { class: 'big', text: `✗ Base a = ${aOpt} cannot factor ${N} (odd period or trivial root)` }),
        el('span', { class: 'meta', text: 'Switch base to Random a or another coprime base.' }),
      );
    }

    renderAttempt();
    readout.textContent = lastResult.log.join('\n');
  }

  nSel.addEventListener('change', () => {
    N = Number(nSel.value);
    populateBases();
    runSimulation(Math.random);
  });
  aSel.addEventListener('change', () => {
    fixedA = aSel.value;
    runSimulation(Math.random);
  });
  runBtn.addEventListener('click', () => runSimulation(Math.random));
  for (const inp of [cfNum, cfDen, cfLim]) inp.addEventListener('input', renderCfLab);

  populateBases();
  // Seeded initial run on N = 21 with a = 2 so learners immediately see a non-trivial continued fraction (r = 6)
  N = 21;
  nSel.value = '21';
  populateBases();
  fixedA = '2';
  aSel.value = '2';
  runSimulation(seededRandom(4));
}
