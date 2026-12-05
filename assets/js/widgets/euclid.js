/**
 * Widget: euclid. Euclid's algorithm as a rectangle cut into squares.
 * An a × b rectangle loses as many b × b squares as fit (that's the quotient q); the leftover
 * strip is b × r, where r = a mod b. Repeat. The last square size, which tiles its strip
 * exactly, is gcd(a, b).
 * Options (data-*): a, b.
 */
import { gcdSteps } from '../lib/modmath.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-euclid-style';
const MAX = 1_000_000_000;
const MAX_DRAWN_SQUARES = 60; // more than this in one step are drawn as a single hatched strip
const PRESETS = [
  { a: 1071, b: 462, label: '1071 & 462' },
  { a: 89, b: 55, label: 'Fibonacci 89 & 55 (worst case)' },
  { a: 240, b: 46, label: '240 & 46' },
  { a: 40, b: 7, label: '40 & 7 (coprime)' },
];
const CSS = `
.w-euclid svg { width: 100%; height: auto; max-height: 26rem; display: block; margin: .75rem auto 0; touch-action: manipulation; }
.w-euclid .outer { fill: var(--bg-sunk); stroke: var(--fg-muted); stroke-width: 1.5; }
.w-euclid .sq { stroke: var(--bg-elev); stroke-width: 1.5; }
.w-euclid .sq.odd { fill: color-mix(in srgb, var(--c-classical) 30%, var(--bg-elev)); }
.w-euclid .sq.even { fill: color-mix(in srgb, var(--c-classical) 12%, var(--bg-elev)); }
.w-euclid .sq.final { fill: color-mix(in srgb, var(--c-pq) 35%, var(--bg-elev)); }
.w-euclid .cur-outline { fill: none; stroke: var(--accent); stroke-width: 3.5; }
.w-euclid .lbl { fill: var(--fg); font-family: var(--font-mono); text-anchor: middle; dominant-baseline: central; font-weight: 700; pointer-events: none; }
.w-euclid .hatch-line { stroke: var(--fg-muted); stroke-width: 1.2; }
.w-euclid .dots-fill { fill: var(--fg-muted); }
.w-euclid .steps { font-family: var(--font-mono); font-size: .95rem; padding-left: 0; list-style: none; margin: .75rem 0 0; }
.w-euclid .steps li { padding: .15rem .4rem; border-radius: 6px; overflow-wrap: anywhere; }
.w-euclid .steps li::before { content: "  "; white-space: pre; }
.w-euclid .steps li.cur { background: var(--bg-sunk); font-weight: 700; }
.w-euclid .steps li.cur::before { content: "▶ "; color: var(--accent); }
.w-euclid .steps li.answer { font-weight: 700; }
.w-euclid .steps li.answer::before { content: "✓ "; color: var(--c-pq); }
.w-euclid .meta { font-size: .9rem; color: var(--fg-muted); margin: .5rem 0 0; }
.w-euclid .controls input[type="number"] { width: 8.5rem; }
.w-euclid .presets .btn { font-weight: 500; font-size: .9rem; min-height: 2.75rem; padding: .25rem .7rem; }
.w-euclid .warn { color: var(--c-danger); font-size: .9rem; margin: .25rem 0; }
`;

let uid = 0;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const fmt = (x) => Number(x).toLocaleString('en-US');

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
 * Lay out every square of every step. Step i works on a strip whose long side is steps[i].a
 * and short side steps[i].b; it cuts q squares of side b and passes the leftover on.
 */
function layout(steps, a, b) {
  let x = 0, y = 0, w = a, h = b;
  return steps.map((s) => {
    const side = Number(s.b), q = Number(s.q);
    const horizontal = w >= h;
    const strip = { x, y, w, h };
    const squares = [];
    for (let j = 0; j < q; j++) {
      squares.push(horizontal ? { x: x + j * side, y, s: side } : { x, y: y + j * side, s: side });
    }
    if (horizontal) { x += q * side; w -= q * side; } else { y += q * side; h -= q * side; }
    return { side, q, horizontal, strip, squares };
  });
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `weuc${++uid}`;

  const aIn = el('input', { type: 'number', id: `${id}-a`, min: 1, max: MAX, step: 1, value: opts.a ?? 1071, inputmode: 'numeric' });
  const bIn = el('input', { type: 'number', id: `${id}-b`, min: 1, max: MAX, step: 1, value: opts.b ?? 462, inputmode: 'numeric' });
  const stepBtn = el('button', { type: 'button', class: 'btn primary', text: 'Next step' });
  const allBtn = el('button', { type: 'button', class: 'btn', text: 'Play all' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });
  const warn = el('p', { class: 'warn', role: 'status' });
  const presetBtns = PRESETS.map((p) => {
    const btn = el('button', { type: 'button', class: 'btn', text: p.label });
    btn.addEventListener('click', () => { aIn.value = p.a; bIn.value = p.b; load(); });
    return btn;
  });

  const row1 = el('div', { class: 'controls' },
    el('label', { for: `${id}-a` }, 'a', aIn),
    el('label', { for: `${id}-b` }, 'b', bIn),
    stepBtn, allBtn, resetBtn);
  const row2 = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Example pairs' },
    el('span', { text: 'Try:' }), ...presetBtns);

  const svgEl = svg('svg', { role: 'img', 'aria-labelledby': `${id}-svgt`, preserveAspectRatio: 'xMidYMid meet' });
  const title = svg('title', { id: `${id}-svgt` });
  const defs = svg('defs');
  const hatch = svg('pattern', { id: `${id}-hatch`, patternUnits: 'userSpaceOnUse', width: 8, height: 8, patternTransform: 'rotate(45)' });
  hatch.append(svg('line', { class: 'hatch-line', x1: 0, y1: 0, x2: 0, y2: 8 }));
  const dots = svg('pattern', { id: `${id}-dots`, patternUnits: 'userSpaceOnUse', width: 7, height: 7 });
  dots.append(svg('circle', { class: 'dots-fill', cx: 3.5, cy: 3.5, r: 1.3 }));
  defs.append(hatch, dots);
  const drawG = svg('g');
  svgEl.append(title, defs, drawG);

  const stepsList = el('ol', { class: 'steps', 'aria-label': 'Steps so far' });
  const meta = el('p', { class: 'meta' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-euclid' }, row1, row2, warn, svgEl, stepsList, meta, readout));

  let S = null;
  let timer = null;
  const stop = () => { if (timer) clearInterval(timer); timer = null; };

  function load() {
    stop();
    let a = Math.round(Number(aIn.value)), b = Math.round(Number(bIn.value));
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1 || a > MAX || b > MAX) {
      warn.textContent = `Use whole numbers from 1 to ${fmt(MAX)}.`;
      S = null; draw(); return;
    }
    warn.textContent = '';
    if (a < b) { [a, b] = [b, a]; warn.textContent = 'Swapped a and b so the bigger number comes first. (Euclid would do that for you in one extra step.)'; }
    const steps = gcdSteps(a, b);
    S = { a, b, steps, geo: layout(steps, a, b), shown: 0 };
    draw();
    readout.textContent = `A ${fmt(a)} × ${fmt(b)} rectangle. Press Next step to cut off the biggest squares that fit.`;
  }

  function draw() {
    drawG.replaceChildren();
    stepsList.replaceChildren();
    stepBtn.disabled = allBtn.disabled = !S || S.shown >= (S?.steps.length ?? 0);
    if (!S) { meta.textContent = ''; svgEl.removeAttribute('viewBox'); return; }
    const { a, b, steps, geo, shown } = S;
    // Pad the viewBox a little so outlines aren't clipped; keep very thin rectangles visible.
    const pad = a * 0.01;
    const vbH = Math.max(b, a / 12);
    svgEl.setAttribute('viewBox', `${-pad} ${-pad} ${a + 2 * pad} ${vbH + 2 * pad}`);
    const pxPerUnit = (svgEl.clientWidth || 600) / (a + 2 * pad);
    const ns = { 'vector-effect': 'non-scaling-stroke' };
    // Patterns live in rectangle units; size them so they look the same on screen at any scale.
    const u = 1 / pxPerUnit;
    hatch.setAttribute('width', 8 * u); hatch.setAttribute('height', 8 * u);
    hatch.firstChild.setAttribute('y2', 8 * u);
    hatch.firstChild.style.strokeWidth = `${1.2 * u}`;
    dots.setAttribute('width', 7 * u); dots.setAttribute('height', 7 * u);
    for (const [k, v] of [['cx', 3.5], ['cy', 3.5], ['r', 1.3]]) dots.firstChild.setAttribute(k, v * u);

    drawG.append(svg('rect', { class: 'outer', x: 0, y: 0, width: a, height: b, ...ns }));
    for (let i = 0; i < shown; i++) {
      const g = geo[i];
      const isFinal = i === steps.length - 1;
      const cls = `sq ${isFinal ? 'final' : i % 2 ? 'even' : 'odd'}`;
      if (g.q > MAX_DRAWN_SQUARES) {
        const len = g.q * g.side;
        const r = g.horizontal
          ? { x: g.strip.x, y: g.strip.y, width: len, height: g.side }
          : { x: g.strip.x, y: g.strip.y, width: g.side, height: len };
        drawG.append(svg('rect', { class: cls, ...r, ...ns }));
        drawG.append(svg('rect', { ...r, fill: `url(#${id}-hatch)` }));
      } else {
        for (const sq of g.squares) {
          drawG.append(svg('rect', { class: cls, x: sq.x, y: sq.y, width: sq.s, height: sq.s, ...ns }));
          // Patterns as well as colour: even steps hatched, the final (gcd) step dotted.
          if (isFinal) drawG.append(svg('rect', { x: sq.x, y: sq.y, width: sq.s, height: sq.s, fill: `url(#${id}-dots)` }));
          else if (i % 2) drawG.append(svg('rect', { x: sq.x, y: sq.y, width: sq.s, height: sq.s, fill: `url(#${id}-hatch)` }));
        }
      }
      // label the first square of the step if it's big enough on screen
      const first = g.squares[0];
      const sidePx = g.side * pxPerUnit;
      if (first) {
        // Pick the most informative text that fits: monospace glyphs are ~0.62em wide.
        const options = isFinal ? [`gcd ${fmt(g.side)}`, fmt(g.side)] : [`${g.q}×${fmt(g.side)}`, fmt(g.side)];
        for (const text of options) {
          const fontPx = Math.min(16, sidePx * 0.55, (sidePx * 0.85) / (text.length * 0.62));
          if (fontPx >= 9) {
            const t = svg('text', { class: 'lbl', x: first.x + g.side / 2, y: first.y + g.side / 2, 'font-size': fontPx / pxPerUnit });
            t.textContent = text;
            drawG.append(t);
            break;
          }
        }
      }
    }
    if (shown === 0) {
      // Before the first cut, say what the rectangle is.
      const text = `${fmt(a)} × ${fmt(b)}`;
      const fontPx = Math.min(18, (b * pxPerUnit) * 0.4, (a * pxPerUnit * 0.8) / (text.length * 0.62));
      if (fontPx >= 9) {
        const t = svg('text', { class: 'lbl', x: a / 2, y: b / 2, 'font-size': fontPx / pxPerUnit });
        t.textContent = text;
        drawG.append(t);
      }
    }
    if (shown > 0 && shown <= steps.length) {
      const st = geo[shown - 1].strip;
      drawG.append(svg('rect', { class: 'cur-outline', x: st.x, y: st.y, width: st.w, height: st.h, ...ns }));
    }

    steps.slice(0, shown).forEach((s, i) => {
      const li = el('li', { text: `${fmt(s.a)} = ${s.q} × ${fmt(s.b)} + ${fmt(s.r)}` });
      if (i === shown - 1) li.className = 'cur';
      stepsList.append(li);
    });
    const done = shown >= steps.length;
    const g = steps[steps.length - 1].b;
    if (done) stepsList.append(el('li', { class: 'answer', text: `Remainder 0, so gcd(${fmt(a)}, ${fmt(b)}) = ${fmt(g)}` }));

    const digits = String(b).length;
    meta.textContent = `${steps.length} step${steps.length === 1 ? '' : 's'} in total. Lamé's bound for a ${digits}-digit smaller number: at most ${5 * digits}.`;
    title.textContent = `A ${a} by ${b} rectangle` + (shown ? `, with ${shown} of ${steps.length} rounds of squares cut off` : '') + (done ? `. The smallest squares are ${g} by ${g}: that's the gcd.` : '.');
    if (vbH > b) meta.textContent += ' (This rectangle is very thin, so it is drawn on a taller canvas.)';
  }

  function describeStep(i) {
    const s = S.steps[i];
    const last = i === S.steps.length - 1;
    const base = `Step ${i + 1}: ${fmt(s.a)} = ${s.q} × ${fmt(s.b)} + ${fmt(s.r)}. Cut ${s.q} square${s.q === 1n ? '' : 's'} of side ${fmt(s.b)}`;
    return last
      ? `${base}, and nothing is left over. The ${fmt(s.b)} × ${fmt(s.b)} square tiles everything, so gcd(${fmt(S.a)}, ${fmt(S.b)}) = ${fmt(s.b)}.`
      : `${base}; a ${fmt(s.b)} × ${fmt(s.r)} strip is left. Next we cut that.`;
  }

  function next() {
    if (!S || S.shown >= S.steps.length) return false;
    S.shown += 1;
    draw();
    readout.textContent = describeStep(S.shown - 1);
    return S.shown < S.steps.length;
  }

  stepBtn.addEventListener('click', () => { stop(); next(); });
  allBtn.addEventListener('click', () => {
    stop();
    if (!S) return;
    if (reduceMotion()) {
      S.shown = S.steps.length; draw(); readout.textContent = describeStep(S.shown - 1);
      return;
    }
    if (next()) timer = setInterval(() => { if (!next()) stop(); }, 800);
  });
  resetBtn.addEventListener('click', load);
  for (const inp of [aIn, bIn]) {
    inp.addEventListener('change', load);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') load(); });
  }
  // Labels depend on the drawn size, so redraw when the widget is resized.
  if ('ResizeObserver' in window) {
    let lastW = 0;
    new ResizeObserver(() => {
      const w = svgEl.clientWidth;
      if (S && Math.abs(w - lastW) > 20) { lastW = w; draw(); }
    }).observe(svgEl);
  }

  load();
}
