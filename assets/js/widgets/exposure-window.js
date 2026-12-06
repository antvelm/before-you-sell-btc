/**
 * Widget: exposure-window. Interactive short-exposure vs long-exposure mempool race
 * simulator. Computes the exact Erlang/exponential probability P(T_k > t_attack) that
 * a Bitcoin transaction waiting for k blocks (mean 10 min/block) stays unconfirmed
 * longer than a hypothetical quantum attacker needs to recover the private key.
 * Loads resource-estimate presets from data/state-of-play.json.
 */

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-window-style';
const DATA_URL = new URL('../../../data/state-of-play.json', import.meta.url);
const MEAN_BLOCK_MIN = 10;

const CSS = `
.w-window .presets {
  display: flex;
  flex-wrap: wrap;
  gap: .45rem;
  margin-bottom: .75rem;
}
.w-window .presets .btn { font-size: .84rem; font-weight: 550; }
.w-window .presets .btn[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
  background: var(--bg-elev);
}
.w-window .sliders {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: .75rem 1.25rem;
  margin-bottom: .9rem;
}
.w-window .field {
  display: flex;
  flex-direction: column;
  gap: .2rem;
}
.w-window .field-head {
  display: flex;
  justify-content: space-between;
  gap: .5rem;
  font-size: .92rem;
}
.w-window .field input[type="range"] { width: 100%; min-width: 0; }
.w-window .compare {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: .65rem;
  margin-bottom: .9rem;
}
.w-window .metric {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .7rem .85rem;
  background: var(--bg-sunk);
}
.w-window .metric.short { border-left: 4px solid var(--c-quantum); }
.w-window .metric.long { border-left: 4px solid var(--c-danger); }
.w-window .metric .k { font-size: .82rem; color: var(--fg-muted); }
.w-window .metric .v { font-family: var(--font-mono); font-size: 1.45rem; font-weight: 700; margin: .1rem 0; }
.w-window .metric .sub { font-size: .84rem; color: var(--fg-muted); }

.w-window .chart-wrap {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  padding: .6rem;
  margin-bottom: .8rem;
}
.w-window svg { width: 100%; height: auto; display: block; }
.w-window .axis { stroke: var(--border); stroke-width: 1.5; }
.w-window .grid { stroke: var(--border); stroke-width: 1; stroke-dasharray: 3 4; opacity: .7; }
.w-window .curve { fill: none; stroke: var(--c-classical); stroke-width: 3; }
.w-window .area-risk { fill: var(--c-quantum); opacity: .18; }
.w-window .marker-line { stroke: var(--c-danger); stroke-width: 2.2; stroke-dasharray: 5 4; }
.w-window .marker-dot { fill: var(--c-danger); stroke: var(--bg-elev); stroke-width: 2.5; }
.w-window .lbl { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 11px; }
.w-window .lbl-strong { fill: var(--fg); font-family: var(--font-ui); font-weight: 700; font-size: 12px; }

.w-window .sim-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .6rem;
  margin-top: .65rem;
}
.w-window .trials {
  display: flex;
  flex-wrap: wrap;
  gap: .35rem;
  margin-top: .6rem;
}
.w-window .trial {
  font-family: var(--font-mono);
  font-size: .8rem;
  padding: .2rem .48rem;
  border-radius: 6px;
  border: 1px solid var(--border);
}
.w-window .trial.safe { background: var(--c-pq-bg); border-color: color-mix(in srgb, var(--c-pq) 45%, var(--border)); color: var(--fg); }
.w-window .trial.stolen { background: var(--c-danger-bg); border-color: color-mix(in srgb, var(--c-danger) 50%, var(--border)); color: var(--fg); }
.w-window .asof { font-size: .84rem; color: var(--fg-muted); margin: .75rem 0 0; }
`;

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
 * Exact survival probability P(T_k > t) for an Erlang(k, rate = 1/10) confirmation time:
 *   P(T_k > t) = e^(-t/10) * sum_{j=0}^{k-1} ((t/10)^j / j!)
 */
function survivalProb(tMin, blocks) {
  const x = Math.max(0, tMin) / MEAN_BLOCK_MIN;
  let sum = 0;
  let term = 1;
  for (let j = 0; j < blocks; j++) {
    if (j > 0) term *= x / j;
    sum += term;
  }
  return Math.min(1, Math.max(0, Math.exp(-x) * sum));
}

/** Draw one Erlang(k, 1/10) sample (sum of k independent Exp(1/10) block times). */
function sampleConfirmMinutes(blocks) {
  let total = 0;
  for (let i = 0; i < blocks; i++) {
    const u = Math.max(1e-9, Math.random());
    total += -MEAN_BLOCK_MIN * Math.log(u);
  }
  return total;
}

let uid = 0;

export async function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  let data = {
    asOf: '2026-12-05',
    quantumResourceEstimates: [],
    largestQuantumEccBreak: { bits: 15, date: '2026-04-24' },
  };
  try {
    const res = await fetch(DATA_URL);
    if (res.ok) data = await res.json();
  } catch {
    /* keep fallback */
  }

  const googleEst = (data.quantumResourceEstimates || []).find((e) => e.who.includes('Google') && e.target.includes('secp256k1'));
  const abEst = (data.quantumResourceEstimates || []).find((e) => e.who.includes('Alice'));

  const id = `wwin${++uid}`;
  const state = { tAttack: 9, blocks: 1, preset: 'google-primed' };

  const PRESETS = [
    { key: 'google-primed', label: 'Google primed (~9 min) · 1 block', tAttack: 9, blocks: 1 },
    { key: 'google-scratch', label: 'Google from scratch (~20 min) · 1 block', tAttack: 20, blocks: 1 },
    { key: 'busy-mempool', label: 'Google (~20 min) · 3 blocks (busy)', tAttack: 20, blocks: 3 },
    { key: 'cat-qubits', label: 'Alice & Bob (~62 min) · 6 blocks (congested)', tAttack: 62, blocks: 6 },
  ];

  const presetRow = el('div', { class: 'presets', role: 'group', 'aria-label': 'Scenario presets' });
  const presetBtns = PRESETS.map((p) => {
    const b = el('button', {
      type: 'button',
      class: 'btn',
      'aria-pressed': String(p.key === state.preset),
      text: p.label,
    });
    b.addEventListener('click', () => {
      state.tAttack = p.tAttack;
      state.blocks = p.blocks;
      state.preset = p.key;
      tSlider.value = String(state.tAttack);
      kSlider.value = String(state.blocks);
      render();
    });
    presetRow.append(b);
    return b;
  });

  const tSlider = el('input', { type: 'range', id: `${id}-t`, min: 1, max: 120, step: 1, value: state.tAttack });
  const tOut = el('output', { for: `${id}-t`, class: 'mono' });
  const kSlider = el('input', { type: 'range', id: `${id}-k`, min: 1, max: 6, step: 1, value: state.blocks });
  const kOut = el('output', { for: `${id}-k`, class: 'mono' });

  const sliders = el('div', { class: 'sliders' },
    el('div', { class: 'field' },
      el('div', { class: 'field-head' },
        el('label', { for: `${id}-t`, text: 'Assumed quantum attack time' }),
        tOut),
      tSlider),
    el('div', { class: 'field' },
      el('div', { class: 'field-head' },
        el('label', { for: `${id}-k`, text: 'Confirmation wait (fee tier)' }),
        kOut),
      kSlider),
  );

  const shortVal = el('div', { class: 'v t-quantum' });
  const shortSub = el('div', { class: 'sub' });
  const longSub = el('div', { class: 'sub', text: 'Public key is already on-chain for months or years — no mempool race needed.' });

  const compare = el('div', { class: 'compare' },
    el('div', { class: 'metric short' },
      el('div', { class: 'k', text: 'Short exposure (fresh hashed address, mempool race)' }),
      shortVal,
      shortSub),
    el('div', { class: 'metric long' },
      el('div', { class: 'k', text: 'Long exposure (P2PK / P2TR / reused address)' }),
      el('div', { class: 'v t-danger', text: '100%' }),
      longSub),
  );

  // ---------- SVG chart ----------
  const W = 560, H = 220, PL = 48, PR = 20, PT = 22, PB = 36;
  const PW = W - PL - PR, PH = H - PT - PB;
  const TMAX = 120;
  const xOf = (t) => PL + (t / TMAX) * PW;
  const yOf = (p) => PT + (1 - p) * PH;

  const svgEl = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-labelledby': `${id}-charttitle` });
  const svgTitle = svg('title', { id: `${id}-charttitle` });
  const gridG = svg('g');
  for (const pct of [0, 0.25, 0.5, 0.75, 1]) {
    const y = yOf(pct);
    gridG.append(svg('line', { class: pct === 0 ? 'axis' : 'grid', x1: PL, y1: y, x2: W - PR, y2: y }));
    const tx = svg('text', { class: 'lbl', x: PL - 6, y: y + 4, 'text-anchor': 'end' });
    tx.textContent = `${Math.round(pct * 100)}%`;
    gridG.append(tx);
  }
  for (const t of [0, 20, 40, 60, 80, 100, 120]) {
    const x = xOf(t);
    gridG.append(svg('line', { class: t === 0 ? 'axis' : 'grid', x1: x, y1: PT, x2: x, y2: H - PB }));
    const tx = svg('text', { class: 'lbl', x, y: H - PB + 16, 'text-anchor': 'middle' });
    tx.textContent = `${t}m`;
    gridG.append(tx);
  }
  const xCaption = svg('text', { class: 'lbl', x: PL + PW / 2, y: H - 4, 'text-anchor': 'middle' });
  xCaption.textContent = 'Attack time t (minutes)';
  gridG.append(xCaption);

  const areaPath = svg('path', { class: 'area-risk' });
  const curvePath = svg('path', { class: 'curve' });
  const markerLine = svg('line', { class: 'marker-line' });
  const markerDot = svg('circle', { class: 'marker-dot', r: 5.5 });
  const markerLbl = svg('text', { class: 'lbl-strong' });
  svgEl.append(svgTitle, gridG, areaPath, curvePath, markerLine, markerDot, markerLbl);

  const chartWrap = el('div', { class: 'chart-wrap' }, svgEl);
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  const simBtn = el('button', { type: 'button', class: 'btn primary', text: 'Simulate 10 mempool races' });
  const simSummary = el('span', { class: 'muted' });
  const trialsEl = el('div', { class: 'trials', 'aria-live': 'polite' });

  function runSimulation() {
    let attackerWins = 0;
    const chips = [];
    for (let i = 0; i < 10; i++) {
      const wait = sampleConfirmMinutes(state.blocks);
      const stolen = wait > state.tAttack;
      if (stolen) attackerWins += 1;
      chips.push(el('span', {
        class: `trial ${stolen ? 'stolen' : 'safe'}`,
        text: `${stolen ? '✗' : '✓'} ${wait.toFixed(1)}m`,
        title: stolen
          ? `Confirmed in ${wait.toFixed(1)} min (> ${state.tAttack} min attack): attacker wins race`
          : `Confirmed in ${wait.toFixed(1)} min (≤ ${state.tAttack} min attack): your tx confirms first`,
      }));
    }
    trialsEl.replaceChildren(...chips);
    simSummary.textContent = `Random draw: ${attackerWins} of 10 spends stayed in the mempool longer than ${state.tAttack} min (✗ = attacker had enough time, ✓ = confirmed first).`;
  }
  simBtn.addEventListener('click', runSimulation);

  function render() {
    presetBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].key === state.preset)));
    const p = survivalProb(state.tAttack, state.blocks);
    const pct = p * 100;
    const meanWait = state.blocks * MEAN_BLOCK_MIN;

    tOut.textContent = `${state.tAttack} min`;
    kOut.textContent = `${state.blocks} block${state.blocks === 1 ? '' : 's'} (avg ${meanWait} min)`;

    shortVal.textContent = `${pct < 0.1 && pct > 0 ? '<0.1' : pct.toFixed(1)}%`;
    shortSub.textContent = `Chance confirmation takes > ${state.tAttack} min (avg wait ${meanWait} min).`;

    // Build curve points
    const pts = [];
    for (let t = 0; t <= TMAX; t += 1) {
      pts.push([xOf(t), yOf(survivalProb(t, state.blocks))]);
    }
    curvePath.setAttribute('d', pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt[0].toFixed(1)},${pt[1].toFixed(1)}`).join(' '));

    // Shade from tAttack to TMAX? Actually P(T_k > tAttack) is the height AT tAttack,
    // so shading the curve left of tAttack would confuse PDF vs survival function.
    // Instead shade a clean vertical bar / rectangle under (tAttack, p) to (0, p) showing the probability height!
    const mx = xOf(state.tAttack);
    const my = yOf(p);
    areaPath.setAttribute('d', `M${PL},${my.toFixed(1)} L${mx.toFixed(1)},${my.toFixed(1)} L${mx.toFixed(1)},${yOf(0).toFixed(1)} L${PL},${yOf(0).toFixed(1)} Z`);
    markerLine.setAttribute('x1', mx);
    markerLine.setAttribute('x2', mx);
    markerLine.setAttribute('y1', PT);
    markerLine.setAttribute('y2', yOf(0));
    markerDot.setAttribute('cx', mx);
    markerDot.setAttribute('cy', my);

    const anchorRight = state.tAttack > 82;
    markerLbl.setAttribute('x', anchorRight ? mx - 8 : mx + 8);
    markerLbl.setAttribute('y', Math.max(PT + 14, my - 8));
    markerLbl.setAttribute('text-anchor', anchorRight ? 'end' : 'start');
    markerLbl.textContent = `t = ${state.tAttack}m → ${pct.toFixed(1)}%`;

    svgTitle.textContent = `Probability a Bitcoin transaction waiting for ${state.blocks} block(s) takes longer than t minutes to confirm. At t = ${state.tAttack} minutes, the probability is ${pct.toFixed(1)} percent.`;

    const outOf100 = Math.round(pct);
    const formulaText = state.blocks === 1
      ? `e^(-${state.tAttack}/10) = ${p.toFixed(3)}`
      : `Erlang(${state.blocks}, 1/10) tail at ${state.tAttack} min = ${p.toFixed(3)}`;
    readout.textContent = `Formula: ${formulaText} (${pct.toFixed(1)}%). `
      + `Roughly ${outOf100} out of 100 spends at this fee tier wait longer than ${state.tAttack} minutes — `
      + `remember this only applies AFTER a fast fault-tolerant quantum computer actually exists (today's largest quantum ECC break is ${data.largestQuantumEccBreak?.bits ?? 15} bits).`;
  }

  tSlider.addEventListener('input', () => {
    state.tAttack = Number(tSlider.value);
    state.preset = 'custom';
    render();
  });
  kSlider.addEventListener('input', () => {
    state.blocks = Number(kSlider.value);
    state.preset = 'custom';
    render();
  });

  const srcLinks = [];
  if (googleEst) {
    srcLinks.push(el('a', { href: googleEst.source, rel: 'noopener', target: '_blank', text: `Google Quantum AI (${googleEst.date}, ${googleEst.confidence}) ↗` }));
  }
  if (abEst) {
    srcLinks.push(el('span', { text: ' · ' }));
    srcLinks.push(el('a', { href: abEst.source, rel: 'noopener', target: '_blank', text: `Alice & Bob (${abEst.date}, ${abEst.confidence}) ↗` }));
  }

  const asof = el('p', { class: 'asof' },
    `Presets from data/state-of-play.json (as of ${data.asOf}): `,
    ...srcLinks);

  host.append(
    el('div', { class: 'w-window' },
      presetRow,
      sliders,
      compare,
      chartWrap,
      readout,
      el('div', { class: 'sim-row' }, simBtn, simSummary),
      trialsEl,
      asof),
  );

  render();
  runSimulation();
}
