/**
 * Widget: ec-scalar-hop.
 * Part 1: Scalar multiplication k·G hopping visualizer on toyCurve (y² = x³ + 7 mod 97, order 79)
 *         showing both the chaotic hop trail 1G → 2G → … → kG and the fast double-and-add trace.
 * Part 2: Real secp256k1 scalar multiplication sandbox showing 78-digit public key coordinates
 *         and compressed SEC 1 hex for any private key k, with toy-key warning.
 */
import { toyCurve, secp256k1, pointAdd, scalarMult, enumeratePoints, encodePoint } from '../lib/ec.js';
import { bytesToHex, bigintToBytes } from '../lib/bytes.js';
import { randomBigIntBelow, bitLength } from '../lib/modmath.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-echop-style';
const CSS = `
.w-echop .sec-head { margin: 0 0 .35rem; font-size: 1.05rem; display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
.w-echop .sec-sub { margin: 0 0 .65rem; font-size: .88rem; color: var(--fg-muted); }
.w-echop .stage { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1rem 1.25rem; align-items: start; margin-top: .5rem; }
.w-echop svg { width: 100%; height: auto; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 10px; }
.w-echop .frame { fill: none; stroke: var(--fg-muted); stroke-width: 1.1; }
.w-echop .dot { fill: var(--fg-muted); opacity: .45; }
.w-echop .trail { fill: none; stroke: var(--c-classical); stroke-width: 1.4; opacity: .55; stroke-linejoin: round; }
.w-echop .last-hop { fill: none; stroke: var(--accent); stroke-width: 2.3; stroke-dasharray: 5 3; }
.w-echop .pt-g { fill: var(--bg-elev); stroke: var(--accent); stroke-width: 2.5; }
.w-echop .pt-cur { fill: var(--c-pq); stroke: var(--bg-elev); stroke-width: 2.2; }
.w-echop .pt-lbl { font-family: var(--font-mono); font-size: 12px; font-weight: 700; fill: var(--fg); paint-order: stroke; stroke: var(--bg); stroke-width: 4px; stroke-linejoin: round; }
.w-echop .trace-box { border: 1px solid var(--border); border-radius: 8px; padding: .65rem .75rem; background: var(--bg); min-width: 0; }
.w-echop .trace-box h5 { margin: 0 0 .3rem; font-size: .92rem; }
.w-echop .trace-list { list-style: none; margin: .4rem 0 0; padding: 0; font-family: var(--font-mono); font-size: .8rem; max-height: 14rem; overflow-y: auto; border-top: 1px solid var(--border); }
.w-echop .trace-list li { display: grid; grid-template-columns: 2.2em 1fr auto; gap: .45em; padding: .22rem 0; border-bottom: 1px dashed var(--border); align-items: baseline; }
.w-echop .trace-list .bit { font-weight: 700; color: var(--accent); }
.w-echop .trace-list .pt { color: var(--fg); font-weight: 600; }
.w-echop .summary { font-family: var(--font-mono); font-size: .85rem; margin: .5rem 0 0; background: var(--bg-sunk); padding: .5rem .65rem; border-radius: 6px; overflow-wrap: anywhere; }
.w-echop .divider { border: 0; border-top: 2px dashed var(--border); margin: 1.35rem 0 1.15rem; }
.w-echop .danger-banner { background: var(--c-danger-bg); border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent); border-radius: 8px; padding: .55rem .8rem; font-size: .88rem; margin-bottom: .75rem; }
.w-echop .danger-banner strong { color: var(--c-danger); }
.w-echop .key-in { width: 100%; max-width: 100%; font-family: var(--font-mono); font-size: .88rem; }
.w-echop .key-presets .btn { font-size: .85rem; font-weight: 500; padding: .25rem .65rem; }
.w-echop .secp-out { display: grid; gap: .5rem; margin-top: .7rem; }
.w-echop .kv { border: 1px solid var(--border); border-radius: 8px; padding: .5rem .7rem; background: var(--bg); }
.w-echop .kv .k { font-size: .78rem; color: var(--fg-muted); margin: 0 0 .15rem; font-weight: 600; }
.w-echop .kv .v { font-family: var(--font-mono); font-size: .84rem; margin: 0; overflow-wrap: anywhere; }
.w-echop .err { color: var(--c-danger); font-size: .88rem; margin: .3rem 0; min-height: 1.1em; }
@media (max-width: 740px) { .w-echop .stage { grid-template-columns: 1fr; } }
`;

let uid = 0;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ptStr = (P) => (P ? `(${P.x}, ${P.y})` : '∞');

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
  const id = `wechop${++uid}`;
  const P_MOD = Number(toyCurve.p); // 97
  const ORDER = Number(toyCurve.n); // 79
  const allPts = enumeratePoints(toyCurve);

  // Precompute table 1G .. 79G for instant hopping
  const multiples = [null];
  let acc = null;
  for (let i = 1; i <= ORDER; i++) {
    acc = pointAdd(toyCurve, acc, toyCurve.G);
    multiples.push(acc);
  }

  // ==================== PART 1: TOY CURVE HOPPING ====================
  let kToy = 13;
  let animTimer = null;

  const kSlider = el('input', { type: 'range', id: `${id}-k`, min: 1, max: ORDER, step: 1, value: kToy });
  const kNum = el('input', { type: 'number', id: `${id}-kn`, min: 1, max: ORDER, step: 1, value: kToy, inputmode: 'numeric' });
  kNum.style.width = '4.8rem';
  const stepBtn = el('button', { type: 'button', class: 'btn', text: '+G (next)' });
  const animBtn = el('button', { type: 'button', class: 'btn primary', text: 'Animate 1G → kG' });
  const randToyBtn = el('button', { type: 'button', class: 'btn', text: 'Random k' });
  const orderBtn = el('button', { type: 'button', class: 'btn', text: 'k = 79 (∞)' });

  const SIZE = 360, PAD = 28, PLOT = SIZE - 2 * PAD;
  const toSx = (x) => PAD + (x / P_MOD) * PLOT;
  const toSy = (y) => PAD + PLOT - (y / P_MOD) * PLOT;

  const svgEl = svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img', 'aria-labelledby': `${id}-svgt` });
  const svgTitle = svg('title', { id: `${id}-svgt` });
  const bgG = svg('g');
  const trailG = svg('g');
  const hiG = svg('g');
  svgEl.append(svgTitle, bgG, trailG, hiG);

  bgG.append(svg('rect', { class: 'frame', x: PAD, y: PAD, width: PLOT, height: PLOT }));
  for (const pt of allPts) {
    bgG.append(svg('circle', { class: 'dot', cx: toSx(Number(pt.x)), cy: toSy(Number(pt.y)), r: 2.8 }));
  }

  const traceHeading = el('h5');
  const traceSub = el('p', { class: 'sec-sub' });
  const traceList = el('ol', { class: 'trace-list', 'aria-label': 'Double-and-add steps' });
  const toySummary = el('p', { class: 'summary', 'aria-live': 'polite' });
  const traceBox = el('div', { class: 'trace-box' }, traceHeading, traceSub, traceList, toySummary);

  const part1 = el('section', { 'aria-label': 'Toy curve scalar multiplication' },
    el('h4', { class: 'sec-head', text: 'Part 1 — Hopping on the toy curve (mod 97, order 79)' }),
    el('p', { class: 'sec-sub', text: 'Start at G = (1, 28) and compute k · G. Notice how the trail bounces chaotically across the grid — yet double-and-add reaches k · G in a handful of steps.' }),
    el('div', { class: 'controls' },
      el('label', { for: `${id}-k` }, 'Secret scalar k', kSlider, kNum),
      stepBtn, animBtn, randToyBtn, orderBtn),
    el('div', { class: 'stage' }, svgEl, traceBox));

  function stopAnim() {
    if (animTimer) clearInterval(animTimer);
    animTimer = null;
    animBtn.textContent = 'Animate 1G → kG';
  }

  function renderToy() {
    kSlider.value = String(kToy);
    kNum.value = String(kToy);
    trailG.replaceChildren();
    hiG.replaceChildren();

    // Trail polyline from 1G to min(kToy, ORDER - 1)
    const maxStep = Math.min(kToy, ORDER - 1);
    const coords = [];
    for (let i = 1; i <= maxStep; i++) {
      const p = multiples[i];
      if (p) coords.push(`${toSx(Number(p.x)).toFixed(1)},${toSy(Number(p.y)).toFixed(1)}`);
    }
    if (coords.length >= 2) {
      trailG.append(svg('polyline', { class: 'trail', points: coords.join(' ') }));
      const prev = multiples[maxStep - 1];
      const last = multiples[maxStep];
      if (prev && last) {
        trailG.append(svg('line', {
          class: 'last-hop',
          x1: toSx(Number(prev.x)), y1: toSy(Number(prev.y)),
          x2: toSx(Number(last.x)), y2: toSy(Number(last.y)),
        }));
      }
    }

    // Start G marker
    const gx = toSx(Number(toyCurve.G.x)), gy = toSy(Number(toyCurve.G.y));
    hiG.append(svg('circle', { class: 'pt-g', cx: gx, cy: gy, r: 6.5 }));
    const gLbl = svg('text', { class: 'pt-lbl', x: gx + 9, y: gy - 6 });
    gLbl.textContent = 'G';
    hiG.append(gLbl);

    // Current k·G marker
    const cur = multiples[kToy];
    if (cur) {
      const cx = toSx(Number(cur.x)), cy = toSy(Number(cur.y));
      const d = 8.5;
      hiG.append(svg('polygon', {
        class: 'pt-cur',
        points: `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`,
      }));
      const cLbl = svg('text', { class: 'pt-lbl', x: cx + 10, y: cy + 4 });
      cLbl.textContent = `${kToy}G`;
      hiG.append(cLbl);
    } else {
      const infLbl = svg('text', { class: 'pt-lbl', x: SIZE / 2, y: SIZE / 2, 'text-anchor': 'middle' });
      infLbl.textContent = '79 · G = ∞ (back to zero!)';
      hiG.append(infLbl);
    }

    // Double-and-add trace from real scalarMult
    const trace = [];
    const res = scalarMult(toyCurve, BigInt(kToy), toyCurve.G, trace);
    const bin = kToy.toString(2);
    let doubles = 0, adds = 0;
    traceHeading.textContent = `Double-and-Add trace for k = ${kToy} = ${bin}₂`;
    traceList.replaceChildren(...trace.map((t, idx) => {
      const isFirst = idx === 0;
      if (!isFirst) doubles += 1;
      if (!isFirst && t.added) adds += 1;
      const op = isFirst
        ? 'start with G'
        : (t.added ? `double → ${ptStr(t.doubled)}, then +G` : 'double only');
      return el('li', {},
        el('span', { class: 'bit', text: `b${idx}=${t.bit}` }),
        el('span', { text: op }),
        el('span', { class: 'pt', text: ptStr(t.result) }));
    }));
    const fastOps = doubles + adds;
    traceSub.textContent = `${bin.length} bits → ${doubles} doublings + ${adds} additions = ${fastOps} ops (vs ${kToy - 1} naive additions).`;
    toySummary.textContent = `${kToy} · G = ${ptStr(res)}`
      + (res === null ? ' — hitting order 79 wraps the whole group back to ∞!' : '. Given only this point, can you tell what k was without hopping?');
    svgTitle.textContent = `Toy curve scalar multiplication: ${kToy}·G = ${ptStr(res)}.`;
  }

  kSlider.addEventListener('input', () => { stopAnim(); kToy = Number(kSlider.value); renderToy(); });
  kNum.addEventListener('change', () => {
    stopAnim();
    const v = Math.round(Number(kNum.value));
    kToy = Number.isFinite(v) ? Math.min(ORDER, Math.max(1, v)) : 1;
    renderToy();
  });
  stepBtn.addEventListener('click', () => {
    stopAnim();
    kToy = kToy >= ORDER ? 1 : kToy + 1;
    renderToy();
  });
  randToyBtn.addEventListener('click', () => {
    stopAnim();
    kToy = 1 + Number(randomBigIntBelow(BigInt(ORDER - 1)));
    renderToy();
  });
  orderBtn.addEventListener('click', () => {
    stopAnim();
    kToy = ORDER;
    renderToy();
  });
  animBtn.addEventListener('click', () => {
    if (animTimer) { stopAnim(); return; }
    const target = kToy;
    if (reduceMotion() || target <= 1) { renderToy(); return; }
    kToy = 1;
    renderToy();
    animBtn.textContent = 'Stop';
    const ms = Math.max(60, Math.min(260, Math.floor(3200 / target)));
    animTimer = setInterval(() => {
      if (kToy >= target) { stopAnim(); return; }
      kToy += 1;
      renderToy();
    }, ms);
  });

  // ==================== PART 2: REAL SECP256K1 SANDBOX ====================
  const warnBanner = el('div', { class: 'danger-banner' });
  warnBanner.innerHTML = '<strong>Toy key playground:</strong> Never use these keys for real funds. '
    + 'This computes real Bitcoin <code>secp256k1</code> points in your browser for learning only.';

  const secpIn = el('input', {
    type: 'text', id: `${id}-sk`, class: 'key-in', value: '1',
    placeholder: 'Decimal or 0x hex integer in [1, n − 1]',
  });
  const secpErr = el('p', { class: 'err', role: 'status' });
  const secpOut = el('div', { class: 'secp-out', 'aria-live': 'polite' });

  const SECP_PRESETS = [
    { label: 'k = 1 (generator G)', val: '1' },
    { label: 'k = 2 (2G)', val: '2' },
    { label: 'k = 42', val: '42' },
    { label: 'k = n − 1 (−G)', val: (secp256k1.n - 1n).toString() },
  ];
  const secpPresetBtns = SECP_PRESETS.map((pr) => {
    const b = el('button', { type: 'button', class: 'btn', text: pr.label });
    b.addEventListener('click', () => { secpIn.value = pr.val; renderSecp(); });
    return b;
  });
  const randSecpBtn = el('button', { type: 'button', class: 'btn primary', text: 'Random 256-bit key' });
  randSecpBtn.addEventListener('click', () => {
    const k = 1n + randomBigIntBelow(secp256k1.n - 1n);
    secpIn.value = '0x' + bytesToHex(bigintToBytes(k, 32));
    renderSecp();
  });

  function parseScalar(raw) {
    const s = raw.trim().replace(/[,\s_]/g, '');
    if (!s) return null;
    try {
      if (/^0x[0-9a-fA-F]+$/.test(s)) return BigInt(s);
      if (/^\d+$/.test(s)) return BigInt(s);
      return null;
    } catch { return null; }
  }

  function kv(label, value) {
    return el('div', { class: 'kv' },
      el('p', { class: 'k', text: label }),
      el('p', { class: 'v', text: value }));
  }

  function renderSecp() {
    const k = parseScalar(secpIn.value);
    if (k === null || k < 1n || k >= secp256k1.n) {
      secpErr.textContent = 'Enter an integer (decimal or 0x hex) between 1 and secp256k1 order n − 1.';
      secpOut.replaceChildren();
      return;
    }
    secpErr.textContent = '';
    const t0 = performance.now();
    const trace = [];
    const Q = scalarMult(secp256k1, k, secp256k1.G, trace);
    const ms = performance.now() - t0;

    const doublings = Math.max(0, trace.length - 1);
    const additions = trace.slice(1).filter((t) => t.added).length;
    const kHex = bytesToHex(bigintToBytes(k, 32));
    const xHex = bytesToHex(bigintToBytes(Q.x, 32));
    const yHex = bytesToHex(bigintToBytes(Q.y, 32));
    const compHex = bytesToHex(encodePoint(secp256k1, Q, true));

    secpOut.replaceChildren(
      kv(`Private key k (${bitLength(k)} bits) — 32-byte hex`, kHex),
      kv('Double-and-add work (real secp256k1)', `${doublings} doublings + ${additions} additions = ${doublings + additions} point ops in ${ms.toFixed(1)} ms`),
      kv(`Public key Q.x (${Q.x.toString().length} decimal digits)`, `${Q.x.toString()}\nhex: ${xHex}`),
      kv(`Public key Q.y (${Q.y.toString().length} decimal digits)`, `${Q.y.toString()}\nhex: ${yHex}`),
      kv('Compressed Bitcoin public key (33 bytes SEC 1: 02=even y, 03=odd y)', compHex),
    );
  }

  secpIn.addEventListener('input', renderSecp);

  const part2 = el('section', { 'aria-label': 'Real secp256k1 public key sandbox' },
    el('h4', { class: 'sec-head', text: 'Part 2 — Real Bitcoin curve: secp256k1 (256-bit)' }),
    el('p', { class: 'sec-sub', text: 'Exact same double-and-add loop, now on Bitcoin’s 78-digit prime clock p = 2²⁵⁶ − 2³² − 977. Pick any private key k to compute the real public key point Q = k · G.' }),
    warnBanner,
    el('div', { class: 'controls key-presets', role: 'group', 'aria-label': 'secp256k1 private key presets' },
      ...secpPresetBtns, randSecpBtn),
    el('div', { class: 'controls' },
      el('label', { for: `${id}-sk`, style: 'width:100%;display:block;' }, 'Private key k (decimal or 0x hex)', secpIn)),
    secpErr, secpOut);

  host.append(el('div', { class: 'w-echop' }, part1, el('hr', { class: 'divider' }), part2));

  renderToy();
  renderSecp();
}
