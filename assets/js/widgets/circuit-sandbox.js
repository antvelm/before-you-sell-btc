/**
 * Widget: circuit-sandbox. Interactive 3-qubit quantum circuit sandbox.
 * Uses createState(3), h, x, z, cnot, measure, amplitudes, probabilities, ketLabel from lib/quantum.js.
 * Supports presets (Superposition, Bell pair |Φ+⟩, GHZ state, H–Z–H interference),
 * adding single-qubit & CNOT gates to q0/q1/q2, inspecting all 8 basis amplitudes (magnitude + phase),
 * and single-shot collapse or 100-shot sampling.
 */
import {
  createState,
  cloneState,
  h,
  x,
  z,
  cnot,
  measure,
  amplitudes,
  probabilities,
  ketLabel,
} from '../lib/quantum.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-circuit-sandbox-style';
const CSS = `
.w-cs .presets { display: flex; flex-wrap: wrap; gap: .45rem; margin-bottom: .75rem; }
.w-cs .presets .btn { font-size: .88rem; min-height: 2.75rem; padding: .3rem .7rem; }
.w-cs .presets .btn[aria-pressed="true"] { border-color: var(--c-quantum); background: var(--c-quantum-bg); }
.w-cs .builder { display: grid; gap: .55rem; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .7rem; margin-bottom: .75rem; }
.w-cs .q-row { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
.w-cs .q-lbl { font-family: var(--font-mono); font-weight: 700; min-width: 2.2rem; color: var(--fg); }
.w-cs .g-btn { min-width: 2.75rem; min-height: 2.75rem; padding: .25rem .65rem; font-family: var(--font-mono); font-weight: 700; font-size: .92rem; }
.w-cs .cnot-row { display: flex; flex-wrap: wrap; gap: .45rem .65rem; align-items: center; padding-top: .4rem; border-top: 1px dashed var(--border); font-size: .9rem; }
.w-cs .cnot-row select.input { width: auto; min-width: 4.5rem; }
.w-cs .circuit-wrap { overflow-x: auto; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .5rem .6rem; margin-bottom: .75rem; }
.w-cs .circuit-wrap svg { display: block; height: auto; min-width: 18rem; }
.w-cs .wire { stroke: var(--fg-muted); stroke-width: 1.75; }
.w-cs .wire-lbl { fill: var(--fg); font-family: var(--font-mono); font-size: 12px; font-weight: 700; dominant-baseline: central; }
.w-cs .gate-rect { fill: var(--c-quantum-bg); stroke: var(--c-quantum); stroke-width: 1.8; rx: 5; }
.w-cs .gate-txt { fill: var(--fg); font-family: var(--font-mono); font-size: 12px; font-weight: 700; text-anchor: middle; dominant-baseline: central; }
.w-cs .cnot-line { stroke: var(--c-classical); stroke-width: 2.2; }
.w-cs .cnot-dot { fill: var(--c-classical); }
.w-cs .cnot-targ { fill: var(--bg-elev); stroke: var(--c-classical); stroke-width: 2.2; }
.w-cs .states { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .5rem; margin-bottom: .75rem; }
.w-cs .st-card { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: .5rem; display: flex; flex-direction: column; gap: .3rem; }
.w-cs .st-card.active { border-color: var(--c-quantum); background: color-mix(in srgb, var(--c-quantum-bg) 55%, var(--bg)); }
.w-cs .st-top { display: flex; justify-content: space-between; align-items: center; font-family: var(--font-mono); font-size: .88rem; }
.w-cs .st-ket { font-weight: 700; }
.w-cs .st-mid { display: flex; align-items: center; gap: .45rem; }
.w-cs .st-mid svg { width: 2.4rem; height: 2.4rem; flex: 0 0 2.4rem; }
.w-cs .st-amp { font-family: var(--font-mono); font-size: .78rem; color: var(--fg-muted); line-height: 1.3; overflow-wrap: anywhere; }
.w-cs .st-bar { height: 7px; background: var(--bg-sunk); border-radius: 999px; overflow: hidden; }
.w-cs .st-fill { height: 100%; background: var(--c-quantum); }
.w-cs .badge { display: inline-block; font-family: var(--font-ui); font-size: .8rem; font-weight: 650; padding: .15rem .55rem; border-radius: 999px; border: 1px solid var(--border); }
.w-cs .badge.ent { color: var(--c-quantum); border-color: var(--c-quantum); background: var(--c-quantum-bg); }
.w-cs .badge.sep { color: var(--c-classical); border-color: var(--c-classical); background: var(--c-classical-bg); }
.w-cs .actions { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin-bottom: .65rem; }
.w-cs .readout { margin-top: .35rem; }
@media (max-width: 720px) { .w-cs .states { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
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

/**
 * Exact entanglement check for a pure 3-qubit state: a pure state is fully separable
 * iff every single-qubit reduced density matrix ρ_k has purity Tr(ρ_k²) = 1.
 */
function isEntangled3(state) {
  for (let q = 0; q < 3; q++) {
    const bit = 1 << q;
    let r00 = 0;
    let r11 = 0;
    let r01re = 0;
    let r01im = 0;
    for (let i = 0; i < 8; i++) {
      if ((i & bit) !== 0) continue;
      const j = i | bit;
      r00 += state.re[i] ** 2 + state.im[i] ** 2;
      r11 += state.re[j] ** 2 + state.im[j] ** 2;
      // ρ_01 = Σ a_i · conj(a_j)
      r01re += state.re[i] * state.re[j] + state.im[i] * state.im[j];
      r01im += state.im[i] * state.re[j] - state.re[i] * state.im[j];
    }
    const purity = r00 * r00 + r11 * r11 + 2 * (r01re * r01re + r01im * r01im);
    if (purity < 1 - 1e-6) return true;
  }
  return false;
}

function fmtAmp(a) {
  const r = Math.abs(a.re) < 1e-9 ? 0 : a.re;
  const i = Math.abs(a.im) < 1e-9 ? 0 : a.im;
  if (r === 0 && i === 0) return '0';
  if (i === 0) return (r > 0 ? '+' : '−') + Math.abs(r).toFixed(3);
  if (r === 0) return (i > 0 ? '+' : '−') + Math.abs(i).toFixed(3) + 'i';
  return `${r.toFixed(2)}${i >= 0 ? '+' : '−'}${Math.abs(i).toFixed(2)}i`;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wcs${++uid}`;

  const PRESETS = [
    {
      key: 'bell',
      label: 'Bell pair |Φ+⟩',
      ops: [{ type: 'H', q: 0 }, { type: 'CNOT', c: 0, t: 1 }],
      note: 'Bell pair on q0 & q1: (|000⟩ + |011⟩)/√2. Measure q0 and q1 always agrees!',
    },
    {
      key: 'ghz',
      label: 'GHZ state',
      ops: [{ type: 'H', q: 0 }, { type: 'CNOT', c: 0, t: 1 }, { type: 'CNOT', c: 1, t: 2 }],
      note: '3-qubit GHZ state: (|000⟩ + |111⟩)/√2. All three qubits are locked together.',
    },
    {
      key: 'super',
      label: 'Superposition',
      ops: [{ type: 'H', q: 0 }, { type: 'H', q: 1 }, { type: 'H', q: 2 }],
      note: 'Uniform superposition over all 8 basis states (12.5% each), completely unentangled.',
    },
    {
      key: 'hzh',
      label: 'H–Z–H interference',
      ops: [{ type: 'H', q: 0 }, { type: 'Z', q: 0 }, { type: 'H', q: 0 }],
      note: 'H·Z·H on q0: negative amplitude cancels |000⟩ and lands 100% on |001⟩.',
    },
    {
      key: 'clear',
      label: 'Reset |000⟩',
      ops: [],
      note: 'Empty circuit: all probability sits on |000⟩.',
    },
  ];

  let ops = [...PRESETS[0].ops];
  let activePreset = 'bell';
  let collapsedState = null; // non-null after single-shot measurement

  // ---------- presets ----------
  const presetBtns = PRESETS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(p.key === activePreset), text: p.label });
    b.addEventListener('click', () => {
      ops = p.ops.map((o) => ({ ...o }));
      activePreset = p.key;
      collapsedState = null;
      render(p.note);
    });
    return b;
  });
  const presetRow = el('div', { class: 'presets', role: 'group', 'aria-label': 'Circuit presets' }, ...presetBtns);

  // ---------- gate builder ----------
  const builder = el('div', { class: 'builder' });
  for (let q = 0; q < 3; q++) {
    const row = el('div', { class: 'q-row' }, el('span', { class: 'q-lbl', text: `q${q}:` }));
    for (const g of ['H', 'X', 'Z']) {
      const b = el('button', {
        type: 'button',
        class: 'btn g-btn',
        'aria-label': `Apply ${g} to qubit ${q}`,
        text: g,
      });
      b.addEventListener('click', () => {
        ops.push({ type: g, q });
        activePreset = null;
        collapsedState = null;
        render(`Added ${g} on q${q}.`);
      });
      row.append(b);
    }
    builder.append(row);
  }

  const ctrlSel = el('select', { id: `${id}-ctrl`, class: 'input' },
    el('option', { value: '0', text: 'q0' }),
    el('option', { value: '1', text: 'q1' }),
    el('option', { value: '2', text: 'q2' }));
  const targSel = el('select', { id: `${id}-targ`, class: 'input' },
    el('option', { value: '0', text: 'q0' }),
    el('option', { value: '1', text: 'q1' }),
    el('option', { value: '2', text: 'q2' }));
  targSel.value = '1';

  const addCnotBtn = el('button', { type: 'button', class: 'btn', text: '+ Add CNOT' });
  addCnotBtn.addEventListener('click', () => {
    const c = Number(ctrlSel.value);
    const t = Number(targSel.value);
    if (c === t) {
      readout.textContent = 'Control and target qubits must be different for CNOT.';
      return;
    }
    ops.push({ type: 'CNOT', c, t });
    activePreset = null;
    collapsedState = null;
    render(`Added CNOT (control q${c} → target q${t}).`);
  });

  builder.append(
    el(
      'div',
      { class: 'cnot-row' },
      el('label', { for: `${id}-ctrl`, text: 'CNOT control:' }),
      ctrlSel,
      el('label', { for: `${id}-targ`, text: 'target:' }),
      targSel,
      addCnotBtn,
    ),
  );

  // ---------- circuit diagram ----------
  const circuitWrap = el('div', { class: 'circuit-wrap' });
  const circuitSvg = svg('svg', { role: 'img', 'aria-labelledby': `${id}-ctitle` });
  const circuitTitle = svg('title', { id: `${id}-ctitle` });
  circuitWrap.append(circuitSvg);

  // ---------- action row ----------
  const undoBtn = el('button', { type: 'button', class: 'btn', text: 'Undo gate' });
  const measBtn = el('button', { type: 'button', class: 'btn primary', text: 'Measure (collapse)' });
  const sampleBtn = el('button', { type: 'button', class: 'btn', text: 'Sample 100×' });
  const entBadge = el('span', { class: 'badge' });
  const actions = el('div', { class: 'actions' }, undoBtn, measBtn, sampleBtn, entBadge);

  // ---------- 8 basis state cards ----------
  const statesGrid = el('div', { class: 'states' });
  const cards = Array.from({ length: 8 }, (_, idx) => {
    const ket = el('span', { class: 'st-ket', text: ketLabel(idx, 3) });
    const pct = el('span', { text: '0%' });
    const dial = svg('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true' });
    dial.append(
      svg('circle', { cx: 20, cy: 20, r: 17, fill: 'var(--bg-sunk)', stroke: 'var(--border)', 'stroke-width': 1.2 }),
      svg('line', { x1: 3, y1: 20, x2: 37, y2: 20, stroke: 'var(--border)', 'stroke-width': 0.8 }),
      svg('line', { x1: 20, y1: 3, x2: 20, y2: 37, stroke: 'var(--border)', 'stroke-width': 0.8 }),
    );
    const arrow = svg('line', { x1: 20, y1: 20, x2: 20, y2: 20, stroke: 'var(--c-quantum)', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
    const tip = svg('circle', { cx: 20, cy: 20, r: 2, fill: 'var(--c-quantum)' });
    dial.append(arrow, tip);
    const amp = el('div', { class: 'st-amp' });
    const fill = el('div', { class: 'st-fill', style: 'width:0%' });
    const card = el(
      'div',
      { class: 'st-card' },
      el('div', { class: 'st-top' }, ket, pct),
      el('div', { class: 'st-mid' }, dial, amp),
      el('div', { class: 'st-bar' }, fill),
    );
    statesGrid.append(card);
    return { card, pct, arrow, tip, amp, fill };
  });

  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-cs' }, presetRow, builder, circuitWrap, actions, statesGrid, readout));

  function computeState() {
    const st = createState(3);
    for (const op of ops) {
      if (op.type === 'H') h(st, op.q);
      else if (op.type === 'X') x(st, op.q);
      else if (op.type === 'Z') z(st, op.q);
      else if (op.type === 'CNOT') cnot(st, op.c, op.t);
    }
    return st;
  }

  function drawCircuit() {
    const cols = Math.max(5, ops.length + 1);
    const step = 46;
    const left = 56;
    const width = left + cols * step + 20;
    const ys = [26, 64, 102]; // q0 top, q1 middle, q2 bottom
    circuitSvg.setAttribute('viewBox', `0 0 ${width} 128`);
    circuitSvg.replaceChildren(circuitTitle);

    for (let q = 0; q < 3; q++) {
      const lbl = svg('text', { class: 'wire-lbl', x: 8, y: ys[q] });
      lbl.textContent = `q${q} |0⟩`;
      circuitSvg.append(
        lbl,
        svg('line', { class: 'wire', x1: left - 6, y1: ys[q], x2: width - 12, y2: ys[q] }),
      );
    }

    ops.forEach((op, i) => {
      const cx = left + 22 + i * step;
      if (op.type === 'CNOT') {
        const y1 = ys[op.c];
        const y2 = ys[op.t];
        circuitSvg.append(
          svg('line', { class: 'cnot-line', x1: cx, y1, x2: cx, y2 }),
          svg('circle', { class: 'cnot-dot', cx, cy: y1, r: 5.5 }),
          svg('circle', { class: 'cnot-targ', cx, cy: y2, r: 12 }),
          svg('line', { class: 'cnot-line', x1: cx - 7, y1: y2, x2: cx + 7, y2 }),
          svg('line', { class: 'cnot-line', x1: cx, y1: y2 - 7, x2: cx, y2: y2 + 7 }),
        );
      } else {
        const cy = ys[op.q];
        const txt = svg('text', { class: 'gate-txt', x: cx, y: cy });
        txt.textContent = op.type;
        circuitSvg.append(
          svg('rect', { class: 'gate-rect', x: cx - 14, y: cy - 14, width: 28, height: 28 }),
          txt,
        );
      }
    });

    circuitTitle.textContent = ops.length
      ? `3-qubit circuit with ${ops.length} gate${ops.length === 1 ? '' : 's'}: ` +
        ops.map((o) => (o.type === 'CNOT' ? `CNOT(q${o.c}→q${o.t})` : `${o.type}(q${o.q})`)).join(', ')
      : 'Empty 3-qubit circuit starting in |000⟩.';
  }

  function render(note) {
    presetBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].key === activePreset)));
    undoBtn.disabled = ops.length === 0;
    drawCircuit();

    const st = collapsedState || computeState();
    const amps = amplitudes(st);
    const probs = probabilities(st);
    const ent = isEntangled3(st);

    entBadge.className = `badge ${ent ? 'ent' : 'sep'}`;
    entBadge.textContent = collapsedState
      ? 'Collapsed (classical basis state)'
      : ent
        ? 'Entangled state'
        : 'Separable (unentangled)';

    amps.forEach((a, i) => {
      const c = cards[i];
      const p = probs[i];
      const mag = Math.hypot(a.re, a.im);
      const ang = mag > 1e-9 ? Math.atan2(a.im, a.re) : 0;
      const r = mag * 15;
      const x2 = 20 + r * Math.cos(ang);
      const y2 = 20 - r * Math.sin(ang);
      c.card.classList.toggle('active', p > 1e-4);
      c.pct.textContent = `${(p * 100).toFixed(1)}%`;
      c.arrow.setAttribute('x2', x2.toFixed(1));
      c.arrow.setAttribute('y2', y2.toFixed(1));
      c.tip.setAttribute('cx', x2.toFixed(1));
      c.tip.setAttribute('cy', y2.toFixed(1));
      c.tip.setAttribute('opacity', mag > 1e-4 ? '1' : '0.25');
      c.amp.textContent = `amp ${fmtAmp(a)}`;
      c.fill.style.width = `${(p * 100).toFixed(1)}%`;
    });

    const nonZero = amps
      .map((a, i) => ({ i, p: probs[i] }))
      .filter((x) => x.p > 1e-4)
      .map((x) => `${ketLabel(x.i, 3)} ${(x.p * 100).toFixed(1)}%`)
      .join(', ');
    readout.textContent = note
      ? `${note}\nKet order is |q2 q1 q0⟩ · Non-zero states: ${nonZero}`
      : `Ket order is |q2 q1 q0⟩ · Non-zero states: ${nonZero}`;
  }

  undoBtn.addEventListener('click', () => {
    if (!ops.length) return;
    ops.pop();
    activePreset = null;
    collapsedState = null;
    render('Removed last gate.');
  });

  measBtn.addEventListener('click', () => {
    const st = computeState();
    const { outcome, probability } = measure(st);
    collapsedState = st;
    render(
      `Measured ${ketLabel(outcome, 3)} (had ${(probability * 100).toFixed(1)}% probability). Click again or add a gate to re-run from the circuit.`,
    );
  });

  sampleBtn.addEventListener('click', () => {
    collapsedState = null;
    const base = computeState();
    const counts = new Array(8).fill(0);
    for (let k = 0; k < 100; k++) {
      counts[measure(cloneState(base)).outcome]++;
    }
    const summary = counts
      .map((c, i) => (c > 0 ? `${ketLabel(i, 3)}: ${c}` : null))
      .filter(Boolean)
      .join(' · ');
    render(`100 independent runs → ${summary}`);
  });

  render(PRESETS[0].note);
}
