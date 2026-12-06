/**
 * Widget: clock-mod. An SVG clock with n hours (2–24). Add or multiply and watch the hand travel.
 *   Add a + b:      start at hour a, walk b hours clockwise.
 *   Multiply a × b: start at 0, make b jumps of a hours each; every landing is marked and
 *                   joined by dashed chords, so the multiples of a draw a polygon or a star.
 * Options (from data-* attributes): n (default 12), a, b, op ("add" | "mul").
 */
import { mod, gcd } from '../lib/modmath.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-clock-style';
const CSS = `
.w-clock .stage { display: grid; grid-template-columns: minmax(0, 20rem) minmax(0, 1fr); gap: 1rem 1.5rem; align-items: center; margin-top: .75rem; }
.w-clock svg { width: 100%; height: auto; display: block; touch-action: manipulation; }
.w-clock .face { fill: var(--bg-sunk); stroke: var(--border); stroke-width: 2; }
.w-clock .tick { stroke: var(--fg-muted); stroke-width: 2; }
.w-clock .hour { fill: var(--fg-muted); font-family: var(--font-mono); text-anchor: middle; dominant-baseline: central; }
.w-clock .hour.landed { fill: var(--fg); font-weight: 700; }
.w-clock .dot { fill: var(--fg-muted); }
.w-clock .dot.landed { fill: var(--c-classical); stroke: var(--bg-elev); stroke-width: 2; }
.w-clock .start-ring { fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-dasharray: 4 3; }
.w-clock .chord { fill: none; stroke: var(--c-classical); stroke-width: 2; stroke-dasharray: 6 5; stroke-linejoin: round; opacity: .8; }
.w-clock .hand { stroke: var(--accent); stroke-width: 5; stroke-linecap: round; }
.w-clock .pivot { fill: var(--accent); }
.w-clock .eq { font-family: var(--font-mono); font-size: clamp(1.15rem, 4.5vw, 1.5rem); font-weight: 700; overflow-wrap: anywhere; margin: 0 0 .5rem; }
.w-clock dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: .25rem .75rem; font-size: .95rem; }
.w-clock dt { color: var(--fg-muted); }
.w-clock dd { margin: 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
.w-clock .legend { font-size: .85rem; color: var(--fg-muted); margin: .5rem 0 0; }
.w-clock .legend .swatch { display: inline-block; width: .8em; height: .8em; border-radius: 50%; background: var(--c-classical); vertical-align: -.05em; }
.w-clock .legend .ring { display: inline-block; width: .9em; height: .9em; border-radius: 50%; border: 2px dashed var(--accent); vertical-align: -.1em; }
.w-clock .readout { margin-top: .75rem; }
.w-clock .presets .btn { font-weight: 500; font-size: .9rem; min-height: 2.75rem; padding: .25rem .7rem; }
.w-clock input[type="range"] { min-width: 8rem; }
@media (max-width: 600px) { .w-clock .stage { grid-template-columns: 1fr; } .w-clock svg { max-width: 20rem; margin: 0 auto; } }
`;

let uid = 0;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clampInt = (v, lo, hi, dflt) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : dflt;
};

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

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wclock${++uid}`;
  const state = {
    n: clampInt(opts.n, 2, 24, 12),
    op: opts.op === 'add' ? 'add' : 'mul',
    a: clampInt(opts.a ?? 4, 0, 99, 4),
    b: clampInt(opts.b ?? 6, 0, 99, 6),
    done: 0,          // hops completed
    travelled: 0,     // hours the hand has moved so far (can exceed n: laps)
    anim: null,
  };

  // ---------- controls ----------
  const nInput = el('input', { type: 'range', id: `${id}-n`, min: 2, max: 24, step: 1, value: state.n });
  const nOut = el('output', { for: `${id}-n`, class: 'mono', text: String(state.n) });
  const opSel = el('select', { id: `${id}-op`, class: 'input' },
    el('option', { value: 'add', text: 'add  a + b' }),
    el('option', { value: 'mul', text: 'multiply  a × b' }));
  opSel.value = state.op;
  opSel.style.width = 'auto';
  const aInput = el('input', { type: 'number', id: `${id}-a`, min: 0, max: 99, step: 1, value: state.a, inputmode: 'numeric' });
  const bInput = el('input', { type: 'number', id: `${id}-b`, min: 0, max: 99, step: 1, value: state.b, inputmode: 'numeric' });
  aInput.style.width = bInput.style.width = '5rem';

  const goBtn = el('button', { type: 'button', class: 'btn primary', text: 'Animate' });
  const stepBtn = el('button', { type: 'button', class: 'btn', text: 'One step' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });

  const PRESETS = [
    { label: '4 × 6 mod 12', n: 12, op: 'mul', a: 4, b: 6 },
    { label: '4 × 6 mod 13', n: 13, op: 'mul', a: 4, b: 6 },
    { label: '5 × 12 mod 12 (star)', n: 12, op: 'mul', a: 5, b: 12 },
    { label: '10 + 17 mod 12', n: 12, op: 'add', a: 10, b: 17 },
  ];
  const presetBtns = PRESETS.map((p) => {
    const btn = el('button', { type: 'button', class: 'btn', text: p.label });
    btn.addEventListener('click', () => {
      state.n = p.n; state.op = p.op; state.a = p.a; state.b = p.b;
      nInput.value = String(p.n); nOut.textContent = String(p.n);
      opSel.value = p.op; aInput.value = String(p.a); bInput.value = String(p.b);
      drawFace(); showComplete();
    });
    return btn;
  });

  const row1 = el('div', { class: 'controls' },
    el('label', { for: `${id}-n` }, 'Hours on the clock, n', nInput, nOut),
    el('label', { for: `${id}-op` }, 'Operation', opSel));
  const row2 = el('div', { class: 'controls' },
    el('label', { for: `${id}-a` }, 'a', aInput),
    el('label', { for: `${id}-b` }, 'b', bInput),
    goBtn, stepBtn, resetBtn);
  const row3 = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Example clock calculations' },
    el('span', { text: 'Try:' }), ...presetBtns);

  // ---------- clock face ----------
  const C = 160, R = 110, LABEL_R = 141;
  const svgEl = svg('svg', { viewBox: '0 0 320 320', role: 'img', 'aria-labelledby': `${id}-svgdesc` });
  const svgDesc = svg('title', { id: `${id}-svgdesc` });
  const face = svg('circle', { class: 'face', cx: C, cy: C, r: R });
  const ticksG = svg('g');
  const chord = svg('polyline', { class: 'chord', points: '' });
  const startRing = svg('circle', { class: 'start-ring', r: 13 });
  const hand = svg('line', { class: 'hand', x1: C, y1: C, x2: C, y2: C - (R - 26) });
  const pivot = svg('circle', { class: 'pivot', cx: C, cy: C, r: 7 });
  svgEl.append(svgDesc, face, chord, ticksG, startRing, hand, pivot);

  // ---------- side panel ----------
  const eq = el('p', { class: 'eq' });
  const ddTotal = el('dd'), ddLaps = el('dd'), ddLand = el('dd');
  const dtLand = el('dt', { text: 'Landed on' });
  const dl = el('dl', {}, el('dt', { text: 'Plain total' }), ddTotal,
    el('dt', { text: 'Full laps' }), ddLaps, dtLand, ddLand);
  const legend = el('p', { class: 'legend' });
  legend.innerHTML = '<span class="ring" aria-hidden="true"></span> start &nbsp; '
    + '<span class="swatch" aria-hidden="true"></span> big dot + bold number = landed there';
  const panel = el('div', {}, eq, dl, legend);
  const stage = el('div', { class: 'stage' }, svgEl, panel);
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-clock' }, row1, row2, row3, stage, readout));

  // ---------- geometry ----------
  const angleOf = (hours) => (hours / state.n) * 2 * Math.PI - Math.PI / 2;
  const at = (hours, r) => [C + r * Math.cos(angleOf(hours)), C + r * Math.sin(angleOf(hours))];
  let dots = [], labels = [];

  function drawFace() {
    ticksG.replaceChildren();
    dots = []; labels = [];
    const fs = state.n <= 12 ? 17 : state.n <= 18 ? 15 : 13;
    for (let k = 0; k < state.n; k++) {
      const [x1, y1] = at(k, R - 8), [x2, y2] = at(k, R + 2);
      ticksG.append(svg('line', { class: 'tick', x1, y1, x2, y2 }));
      const [dx, dy] = at(k, R);
      const dot = svg('circle', { class: 'dot', cx: dx, cy: dy, r: 3 });
      const [lx, ly] = at(k, LABEL_R);
      const label = svg('text', { class: 'hour', x: lx, y: ly, 'font-size': fs });
      label.textContent = String(k);
      ticksG.append(dot, label);
      dots.push(dot); labels.push(label);
    }
  }

  // ---------- the model: start s, hop size h, hop count k ----------
  const plan = () => state.op === 'add'
    ? { s: state.a % state.n, h: 1, k: state.b }
    : { s: 0, h: state.a, k: state.b };

  function landings(upTo) {
    const { s, h } = plan();
    const out = [];
    for (let i = 1; i <= upTo; i++) out.push(Number(mod(s + i * h, state.n)));
    return out;
  }

  function setHand(hoursFromStart) {
    const { s } = plan();
    const deg = ((s + hoursFromStart) / state.n) * 360;
    hand.setAttribute('transform', `rotate(${deg} ${C} ${C})`);
  }

  function render() {
    const { s, h, k } = plan();
    const n = state.n;
    const isAdd = state.op === 'add';
    const [sx, sy] = at(s, R);
    startRing.setAttribute('cx', sx); startRing.setAttribute('cy', sy);
    setHand(state.travelled);

    // mark landings (for add, only the final position counts as a landing)
    const lands = isAdd ? (state.done > 0 ? [Number(mod(s + state.done, n))] : []) : landings(state.done);
    const landedSet = new Set(lands);
    dots.forEach((d, i) => {
      const on = landedSet.has(i);
      d.classList.toggle('landed', on);
      d.setAttribute('r', on ? 9 : 3);
      labels[i].classList.toggle('landed', on);
    });
    if (!isAdd && lands.length) {
      chord.setAttribute('points', [s, ...lands].map((v) => at(v, R).join(',')).join(' '));
    } else chord.setAttribute('points', '');

    // numbers
    const sym = isAdd ? '+' : '×';
    const total = isAdd ? state.a + state.b : state.a * state.b;
    const finished = state.done >= k;
    const result = Number(mod(total, n));
    const partialTotal = isAdd ? state.a + state.done : state.a * state.done;
    const shownTotal = finished ? total : partialTotal;
    const laps = Math.floor(shownTotal / n);
    const rem = shownTotal % n;
    eq.textContent = finished
      ? `${state.a} ${sym} ${state.b} ≡ ${result} (mod ${n})`
      : `${state.a} ${sym} ${state.b} ≡ ? (mod ${n})`;
    ddTotal.textContent = finished
      ? `${total} = ${laps} × ${n} + ${rem}`
      : `${partialTotal} so far (step ${state.done} of ${k})`;
    ddLaps.textContent = `${laps}`;
    dtLand.textContent = isAdd ? 'Now at' : 'Landed on';
    ddLand.textContent = isAdd
      ? String(Number(mod(s + state.done, n)))
      : (lands.length ? lands.join(', ') : 'nothing yet');

    svgDesc.textContent = `Clock with ${n} hours, numbered 0 to ${n - 1}. The hand points at ${Number(mod(s + (isAdd ? state.done : state.done * h), n))}.`
      + (lands.length && !isAdd ? ` Hours landed on: ${[...landedSet].sort((x, y) => x - y).join(', ')}.` : '');
    stepBtn.disabled = k === 0;
  }

  function announce() {
    const { k } = plan();
    const n = state.n;
    if (state.done < k) {
      readout.textContent = state.op === 'add'
        ? `Step ${state.done} of ${k}: the hand is at ${Number(mod(state.a + state.done, n))}.`
        : `Jump ${state.done} of ${k}: landed on ${Number(mod(state.a * state.done, n))}.`;
      return;
    }
    if (state.op === 'add') {
      const t = state.a + state.b;
      const q = Math.floor(t / n);
      readout.textContent = `${state.a} + ${state.b} = ${t} = ${q} × ${n} + ${t % n}: `
        + `${q} full lap${q === 1 ? '' : 's'} of the clock, then ${t % n} more. `
        + `So ${state.a} + ${state.b} ≡ ${t % n} (mod ${n}).`;
    } else {
      const t = state.a * state.b;
      const reached = new Set(landings(k)).size;
      const g = Number(gcd(state.a, n));
      const orbit = state.a % n === 0 ? 1 : n / g;
      readout.textContent = `${state.a} × ${state.b} = ${t} = ${Math.floor(t / n)} × ${n} + ${t % n}, so ${state.a} × ${state.b} ≡ ${t % n} (mod ${n}). `
        + `Jumps of ${state.a} visited ${reached} different hour${reached === 1 ? '' : 's'}. `
        + (orbit === n
          ? `Keep jumping and you'd reach all ${n} hours, because ${state.a} and ${n} share no factor.`
          : `Keep jumping and you'd only ever reach ${orbit} of the ${n} hours, because ${state.a} and ${n} share the factor ${g}.`);
    }
  }

  // ---------- animation ----------
  function stopAnim() {
    if (state.anim) cancelAnimationFrame(state.anim.raf);
    state.anim = null;
  }

  /** Animate the hand from the current position through `hops` more hops. */
  function runHops(hops) {
    stopAnim();
    const { h, k } = plan();
    const target = Math.min(k, state.done + hops);
    if (target === state.done) return;
    if (reduceMotion()) {
      state.done = target;
      state.travelled = target * h;
      render(); announce();
      return;
    }
    const count = target - state.done;
    // Each hop sweeps h hours. Keep the whole run under ~5 s.
    const perHop = Math.max(90, Math.min(state.op === 'add' ? 160 : 650, 5000 / count));
    const anim = { raf: 0 };
    state.anim = anim;
    let hopStart = null;
    const tick = (t) => {
      if (state.anim !== anim) return;
      if (hopStart === null) hopStart = t;
      const p = Math.min(1, (t - hopStart) / perHop);
      const ease = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      state.travelled = (state.done + ease) * h;
      setHand(state.travelled);
      if (p >= 1) {
        state.done += 1;
        state.travelled = state.done * h;
        hopStart = t;
        render();
        if (state.done >= target) {
          state.anim = null;
          announce();
          return;
        }
      }
      anim.raf = requestAnimationFrame(tick);
    };
    anim.raf = requestAnimationFrame(tick);
  }

  function reset() {
    stopAnim();
    state.done = 0;
    state.travelled = 0;
    render();
    const { s } = plan();
    readout.textContent = state.op === 'add'
      ? `Ready: start at ${s} and walk ${state.b} hour${state.b === 1 ? '' : 's'} on a ${state.n}-hour clock. Press Animate or One step.`
      : `Ready: start at 0 and jump ${state.a} hour${state.a === 1 ? '' : 's'}, ${state.b} time${state.b === 1 ? '' : 's'}, on a ${state.n}-hour clock. Press Animate or One step.`;
  }

  /** Jump straight to the finished pattern so changes and initial load aren't blank. */
  function showComplete() {
    stopAnim();
    const { h, k } = plan();
    state.done = k;
    state.travelled = k * h;
    render();
    announce();
  }

  // ---------- events ----------
  nInput.addEventListener('input', () => {
    state.n = clampInt(nInput.value, 2, 24, 12);
    nOut.textContent = String(state.n);
    drawFace(); showComplete();
  });
  opSel.addEventListener('change', () => { state.op = opSel.value; showComplete(); });
  const numChange = () => {
    state.a = clampInt(aInput.value, 0, 99, 0);
    state.b = clampInt(bInput.value, 0, 99, 0);
    showComplete();
  };
  aInput.addEventListener('change', () => { numChange(); aInput.value = state.a; });
  bInput.addEventListener('change', () => { numChange(); bInput.value = state.b; });
  aInput.addEventListener('input', numChange);
  bInput.addEventListener('input', numChange);
  for (const inp of [aInput, bInput]) {
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { numChange(); goBtn.click(); } });
  }
  goBtn.addEventListener('click', () => {
    const { k } = plan();
    if (state.done >= k || state.anim) { stopAnim(); state.done = 0; state.travelled = 0; render(); }
    if (k === 0) { announce(); return; }
    runHops(k);
  });
  stepBtn.addEventListener('click', () => {
    if (state.anim) return;
    const { k } = plan();
    if (k === 0) return;
    if (state.done >= k) { state.done = 0; state.travelled = 0; render(); }
    runHops(1);
  });
  resetBtn.addEventListener('click', reset);

  drawFace();
  showComplete();
}
