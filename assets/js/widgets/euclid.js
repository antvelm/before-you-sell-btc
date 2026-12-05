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
const ZOOM_THRESHOLD = 2.5; // show the close-up when the current strip would be ≥2.5× bigger in it
const ZOOM_MAX_PX = 288;    // matches .zoom svg max-height (18rem)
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
.w-euclid .zoom { margin-top: .75rem; border-top: 1px dashed var(--border); padding-top: .5rem; }
.w-euclid .zoom[hidden] { display: none; }
.w-euclid .zoom-cap { font-size: .9rem; color: var(--fg-muted); margin: 0; }
.w-euclid .zoom-cap strong { color: var(--fg); }
.w-euclid .zoom svg { max-height: 18rem; }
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

let panelUid = 0;
/** One SVG drawing surface with its own hatch/dot patterns (pattern ids must be unique per page). */
function makePanel(idBase) {
  idBase = `${idBase}-${++panelUid}`;
  const svgEl = svg('svg', { role: 'img', 'aria-labelledby': `${idBase}-t`, preserveAspectRatio: 'xMidYMid meet' });
  const title = svg('title', { id: `${idBase}-t` });
  const defs = svg('defs');
  const hatch = svg('pattern', { id: `${idBase}-hatch`, patternUnits: 'userSpaceOnUse', width: 8, height: 8, patternTransform: 'rotate(45)' });
  hatch.append(svg('line', { class: 'hatch-line', x1: 0, y1: 0, x2: 0, y2: 8 }));
  const dots = svg('pattern', { id: `${idBase}-dots`, patternUnits: 'userSpaceOnUse', width: 7, height: 7 });
  dots.append(svg('circle', { class: 'dots-fill', cx: 3.5, cy: 3.5, r: 1.3 }));
  defs.append(hatch, dots);
  const g = svg('g');
  svgEl.append(title, defs, g);
  return { svgEl, title, hatch, dots, g, idBase };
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

  const main = makePanel(`${id}-main`);
  const zoom = makePanel(`${id}-zoom`);
  const svgEl = main.svgEl;
  const zoomCap = el('p', { class: 'zoom-cap', 'aria-hidden': 'true' });
  const zoomWrap = el('div', { class: 'zoom' }, zoomCap, zoom.svgEl);
  zoomWrap.hidden = true;

  const stepsList = el('ol', { class: 'steps', 'aria-label': 'Steps so far' });
  const meta = el('p', { class: 'meta' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-euclid' }, row1, row2, warn, svgEl, zoomWrap, stepsList, meta, readout));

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

  /**
   * Draw every square cut so far into a panel, framed on `view` (a region of the rectangle).
   * Returns pixels per rectangle unit. `labelAll` labels every square, not just each step's first.
   */
  function paintPanel(P, view, cw, maxH, labelAll) {
    const { a, b, steps, geo, shown } = S;
    P.g.replaceChildren();
    const pad = Math.max(view.w, view.h) * 0.02;
    P.svgEl.setAttribute('viewBox', `${view.x - pad} ${view.y - pad} ${view.w + 2 * pad} ${view.h + 2 * pad}`);
    const ppu = Math.min(cw / (view.w + 2 * pad), maxH / (view.h + 2 * pad));
    const ns = { 'vector-effect': 'non-scaling-stroke' };
    // Patterns live in rectangle units; size them so they look the same on screen at any scale.
    const u = 1 / ppu;
    P.hatch.setAttribute('width', 8 * u); P.hatch.setAttribute('height', 8 * u);
    P.hatch.firstChild.setAttribute('y2', 8 * u);
    P.hatch.firstChild.style.strokeWidth = `${1.2 * u}`;
    P.dots.setAttribute('width', 7 * u); P.dots.setAttribute('height', 7 * u);
    for (const [k, v] of [['cx', 3.5], ['cy', 3.5], ['r', 1.3]]) P.dots.firstChild.setAttribute(k, v * u);

    P.g.append(svg('rect', { class: 'outer', x: 0, y: 0, width: a, height: b, ...ns }));
    for (let i = 0; i < shown; i++) {
      const g = geo[i];
      const isFinal = i === steps.length - 1;
      const cls = `sq ${isFinal ? 'final' : i % 2 ? 'even' : 'odd'}`;
      if (g.q > MAX_DRAWN_SQUARES) {
        const len = g.q * g.side;
        const r = g.horizontal
          ? { x: g.strip.x, y: g.strip.y, width: len, height: g.side }
          : { x: g.strip.x, y: g.strip.y, width: g.side, height: len };
        P.g.append(svg('rect', { class: cls, ...r, ...ns }));
        P.g.append(svg('rect', { ...r, fill: `url(#${P.idBase}-hatch)` }));
      } else {
        for (const sq of g.squares) {
          P.g.append(svg('rect', { class: cls, x: sq.x, y: sq.y, width: sq.s, height: sq.s, ...ns }));
          // Patterns as well as colour: even steps hatched, the final (gcd) step dotted.
          if (isFinal) P.g.append(svg('rect', { x: sq.x, y: sq.y, width: sq.s, height: sq.s, fill: `url(#${P.idBase}-dots)` }));
          else if (i % 2) P.g.append(svg('rect', { x: sq.x, y: sq.y, width: sq.s, height: sq.s, fill: `url(#${P.idBase}-hatch)` }));
        }
      }
      // Label squares that are big enough on screen: the first one of each step with "q×side"
      // (or "gcd"), and in the zoom view the others with their side length.
      const sidePx = g.side * ppu;
      const labelled = labelAll && g.q <= MAX_DRAWN_SQUARES ? g.squares : g.squares.slice(0, 1);
      labelled.forEach((sq, j) => {
        const options = j > 0 ? [fmt(g.side)]
          : isFinal ? [`gcd ${fmt(g.side)}`, fmt(g.side)] : [`${g.q}×${fmt(g.side)}`, fmt(g.side)];
        for (const text of options) {
          const fontPx = Math.min(16, sidePx * 0.55, (sidePx * 0.85) / (text.length * 0.62));
          if (fontPx >= 9) {
            const t = svg('text', { class: 'lbl', x: sq.x + g.side / 2, y: sq.y + g.side / 2, 'font-size': fontPx / ppu });
            t.textContent = text;
            P.g.append(t);
            break;
          }
        }
      });
    }
    if (shown > 0) {
      const st = geo[shown - 1].strip;
      P.g.append(svg('rect', { class: 'cur-outline', x: st.x, y: st.y, width: st.w, height: st.h, ...ns }));
    }
    return ppu;
  }

  function draw() {
    stepsList.replaceChildren();
    stepBtn.disabled = allBtn.disabled = !S || S.shown >= (S?.steps.length ?? 0);
    if (!S) {
      main.g.replaceChildren(); zoom.g.replaceChildren(); zoomWrap.hidden = true;
      meta.textContent = ''; svgEl.removeAttribute('viewBox'); return;
    }
    const { a, b, steps, geo, shown } = S;
    const cw = svgEl.clientWidth || 600;

    // Main view: the whole rectangle. Very thin rectangles get a taller canvas so they stay visible.
    const mainView = { x: 0, y: 0, w: a, h: Math.max(b, a / 12) };
    const mainPpu = paintPanel(main, mainView, cw, Infinity, false);

    // Zoom view: the strip being cut right now, magnified, whenever it's tiny in the main view.
    let zoomFactor = 0;
    if (shown > 0) {
      const st = geo[shown - 1].strip;
      const zoomPpu = Math.min(cw / (st.w * 1.04), ZOOM_MAX_PX / (st.h * 1.04));
      zoomFactor = zoomPpu / mainPpu;
      if (zoomFactor >= ZOOM_THRESHOLD) {
        zoomWrap.hidden = false;
        paintPanel(zoom, { x: st.x, y: st.y, w: st.w, h: st.h }, cw, ZOOM_MAX_PX, true);
        const z = zoomFactor >= 10 ? Math.round(zoomFactor) : zoomFactor.toFixed(1).replace(/\.0$/, '');
        zoomCap.innerHTML = `<strong>🔍 Zoomed in ×${z}</strong> on the outlined ${fmt(st.w)} × ${fmt(st.h)} strip, the part being cut in this step.`;
        zoom.title.textContent = `Close-up, ${z} times larger, of the ${st.w} by ${st.h} strip being cut in step ${shown}.`;
      }
    }
    if (!(zoomFactor >= ZOOM_THRESHOLD)) { zoomWrap.hidden = true; zoom.g.replaceChildren(); }

    if (shown === 0) {
      // Before the first cut, say what the rectangle is.
      const text = `${fmt(a)} × ${fmt(b)}`;
      const fontPx = Math.min(18, (b * mainPpu) * 0.4, (a * mainPpu * 0.8) / (text.length * 0.62));
      if (fontPx >= 9) {
        const t = svg('text', { class: 'lbl', x: a / 2, y: b / 2, 'font-size': fontPx / mainPpu });
        t.textContent = text;
        main.g.append(t);
      }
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
    main.title.textContent = `A ${a} by ${b} rectangle` + (shown ? `, with ${shown} of ${steps.length} rounds of squares cut off` : '') + (done ? `. The smallest squares are ${g} by ${g}: that's the gcd.` : '.');
    if (a / 12 > b) meta.textContent += ' (This rectangle is very thin, so it is drawn on a taller canvas.)';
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
