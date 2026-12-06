/**
 * Widget: sha256-rounds. Round-by-round explorer of real SHA-256 compression using sha256Trace().
 * Optionally compares against a 1-bit-flipped twin input so you can watch a single differing bit
 * spread across all 8 working registers (a..h) within the first dozen rounds.
 */
import { sha256Trace } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex } from '../lib/bytes.js';

const STYLE_ID = 'w-sha256r-style';
const CSS = `
.w-sha256r .msg-in { width: 14rem; max-width: 100%; }
.w-sha256r .presets .btn { font-size: .88rem; font-weight: 550; }
.w-sha256r .round-bar { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem 1rem; margin: .6rem 0; }
.w-sha256r .round-bar input[type="range"] { flex: 1; min-width: 9rem; }
.w-sha256r .meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
  gap: .5rem;
  margin: .6rem 0;
}
.w-sha256r .meta-card {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .45rem .65rem;
  font-family: var(--font-mono);
  font-size: .84rem;
}
.w-sha256r .meta-card small { display: block; font-family: var(--font-ui); color: var(--fg-muted); font-size: .76rem; }
.w-sha256r .regs { display: grid; gap: .35rem; margin: .65rem 0; }
.w-sha256r .reg {
  display: grid;
  grid-template-columns: 2.1rem 6.2rem 1fr auto;
  gap: .5rem;
  align-items: center;
  padding: .3rem .55rem;
  border-radius: 6px;
  background: var(--bg);
  border: 1px solid var(--border);
  font-family: var(--font-mono);
  font-size: .84rem;
}
.w-sha256r .reg.changed { border-color: var(--c-classical); background: color-mix(in srgb, var(--c-classical) 8%, var(--bg)); }
.w-sha256r .reg .name { font-weight: 800; color: var(--accent); }
.w-sha256r .reg .bits { font-size: .74rem; letter-spacing: .03em; overflow-wrap: anywhere; color: var(--fg-muted); }
.w-sha256r .reg .bits .d { color: var(--c-danger); font-weight: 800; text-decoration: underline; }
.w-sha256r .reg .dc { font-family: var(--font-ui); font-size: .78rem; color: var(--fg-muted); white-space: nowrap; }
.w-sha256r .diff-bar-wrap { margin: .6rem 0; }
.w-sha256r .diff-head { display: flex; justify-content: space-between; gap: .5rem; font-size: .88rem; margin-bottom: .25rem; }
.w-sha256r .diff-track { position: relative; height: .75rem; border-radius: 999px; background: var(--bg-sunk); border: 1px solid var(--border); overflow: hidden; }
.w-sha256r .diff-fill { height: 100%; background: var(--c-classical); }
.w-sha256r .diff-mid { position: absolute; inset: 0 auto 0 50%; width: 2px; background: var(--accent); }
.w-sha256r .readout { margin-top: .65rem; }
@media (max-width: 600px) {
  .w-sha256r .reg { grid-template-columns: 1.8rem 5.8rem auto; }
  .w-sha256r .reg .bits { grid-column: 1 / -1; }
}
`;

let uid = 0;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const hex32 = (n) => (n >>> 0).toString(16).padStart(8, '0');
const bin32 = (n) => (n >>> 0).toString(2).padStart(32, '0');
const REG_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

function flipLastBit(str) {
  if (!str.length) return 'a';
  const c = str.charCodeAt(str.length - 1);
  const f = c ^ 1;
  return str.slice(0, -1) + String.fromCharCode(f >= 32 && f <= 126 ? f : c ^ 2);
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `wsha${++uid}`;

  let step = 0; // -1 = initial H0..H7, 0..63 = after round t, 64 = final H + state
  let timer = null;
  let compare = true;
  let traceA = null;
  let traceB = null;
  let twinText = '';

  const msgIn = el('input', { type: 'text', id: `${id}-msg`, class: 'msg-in', value: opts.msg ?? 'abc', maxlength: 55, autocomplete: 'off', spellcheck: 'false' });
  const cmpChk = el('input', { type: 'checkbox', id: `${id}-cmp` });
  cmpChk.checked = true;
  const cmpLbl = el('label', { for: `${id}-cmp` }, cmpChk, 'Compare vs. 1-bit-flipped twin');

  const presets = ['abc', 'Bitcoin', 'Satoshi', ''].map((s) => {
    const b = el('button', { type: 'button', class: 'btn', text: s === '' ? '(empty)' : `"${s}"` });
    b.addEventListener('click', () => { msgIn.value = s; rebuild(); });
    return b;
  });

  const prevBtn = el('button', { type: 'button', class: 'btn', text: '← Prev' });
  const nextBtn = el('button', { type: 'button', class: 'btn primary', text: 'Next round →' });
  const playBtn = el('button', { type: 'button', class: 'btn', text: 'Play' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });
  const slider = el('input', { type: 'range', id: `${id}-step`, min: -1, max: 64, step: 1, value: 0 });
  const stepOut = el('output', { for: `${id}-step`, class: 'mono', text: 'Round 0' });

  const row1 = el('div', { class: 'controls' }, el('label', { for: `${id}-msg` }, 'Message (1 block, ≤55 B)', msgIn), cmpLbl);
  const row2 = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Example messages' }, el('span', { text: 'Try:' }), ...presets);
  const row3 = el('div', { class: 'controls' }, prevBtn, nextBtn, playBtn, resetBtn);
  const roundBar = el('div', { class: 'round-bar' }, el('label', { for: `${id}-step`, text: 'Stage' }), slider, stepOut);

  const metaGrid = el('div', { class: 'meta-grid' });
  const diffWrap = el('div', { class: 'diff-bar-wrap' });
  const diffHead = el('div', { class: 'diff-head' });
  const diffFill = el('div', { class: 'diff-fill' });
  const diffTrack = el('div', { class: 'diff-track', role: 'img' }, diffFill, el('div', { class: 'diff-mid' }));
  diffWrap.append(diffHead, diffTrack);

  const regsEl = el('div', { class: 'regs' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-sha256r' }, row1, row2, row3, roundBar, metaGrid, diffWrap, regsEl, readout));

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    playBtn.textContent = 'Play';
  }

  function stateAt(trace, s) {
    const blk = trace.blocks[0];
    if (s < 0) return blk.before;
    if (s >= 64) return blk.after;
    return blk.rounds[s].state;
  }

  function rebuild() {
    stop();
    const text = msgIn.value;
    twinText = flipLastBit(text);
    traceA = sha256Trace(utf8ToBytes(text));
    traceB = sha256Trace(utf8ToBytes(twinText));
    step = 0;
    slider.value = '0';
    render();
  }

  function render() {
    const blkA = traceA.blocks[0];
    const stA = stateAt(traceA, step);
    const stB = stateAt(traceB, step);

    slider.value = String(step);
    prevBtn.disabled = step <= -1;
    nextBtn.disabled = step >= 64;

    if (step < 0) {
      stepOut.textContent = 'Init (H₀…H₇)';
      metaGrid.replaceChildren(
        el('div', { class: 'meta-card' }, el('small', { text: 'Stage' }), 'Initial values (√primes)'),
        el('div', { class: 'meta-card' }, el('small', { text: 'Padded block' }), `${traceA.padded.length} bytes`),
        el('div', { class: 'meta-card' }, el('small', { text: 'Final SHA-256' }), `${bytesToHex(traceA.digest).slice(0, 16)}…`));
    } else if (step < 64) {
      const r = blkA.rounds[step];
      stepOut.textContent = `Round ${step} / 63`;
      metaGrid.replaceChildren(
        el('div', { class: 'meta-card' }, el('small', { text: `Message word W[${step}]` }), `0x${hex32(r.W)}`),
        el('div', { class: 'meta-card' }, el('small', { text: `Constant K[${step}]` }), `0x${hex32(r.K)}`),
        el('div', { class: 'meta-card' }, el('small', { text: 'Temp T₁ = h+Σ₁+Ch+K+W' }), `0x${hex32(r.T1)}`),
        el('div', { class: 'meta-card' }, el('small', { text: 'Temp T₂ = Σ₀+Maj' }), `0x${hex32(r.T2)}`));
    } else {
      stepOut.textContent = 'Final (H + state)';
      metaGrid.replaceChildren(
        el('div', { class: 'meta-card' }, el('small', { text: 'Stage' }), 'Feed-forward: Hᵢ + stateᵢ mod 2³²'),
        el('div', { class: 'meta-card' }, el('small', { text: 'Full digest' }), bytesToHex(traceA.digest)));
    }

    let totalDiff = 0;
    regsEl.replaceChildren(...REG_NAMES.map((name, i) => {
      const wA = stA[i];
      const wB = stB[i];
      const bA = bin32(wA);
      const bB = bin32(wB);
      let regDiff = 0;
      const bitsSpan = el('span', { class: 'bits' });
      for (let bit = 0; bit < 32; bit++) {
        const diff = compare && bA[bit] !== bB[bit];
        if (diff) regDiff += 1;
        if (diff) bitsSpan.append(el('span', { class: 'd', text: bA[bit] }));
        else bitsSpan.append(document.createTextNode(bA[bit]));
        if (bit % 8 === 7 && bit < 31) bitsSpan.append(document.createTextNode(' '));
      }
      totalDiff += regDiff;
      const label = step === 64 ? `H${i}` : name;
      return el('div', { class: `reg${compare && regDiff > 0 ? ' changed' : ''}` },
        el('span', { class: 'name', text: label }),
        el('span', { text: hex32(wA) }),
        bitsSpan,
        el('span', { class: 'dc', text: compare ? `${regDiff}/32 diff` : '' }));
    }));

    diffWrap.hidden = !compare;
    if (compare) {
      const pct = ((totalDiff / 256) * 100).toFixed(1);
      diffHead.replaceChildren(
        el('span', {}, 'Diffusion vs. 1-bit twin ', el('code', { text: `"${twinText}"` })),
        el('strong', { class: 'mono', text: `${totalDiff} / 256 bits differ (${pct}%)` }));
      diffFill.style.width = `${pct}%`;
      diffTrack.setAttribute('aria-label', `${totalDiff} of 256 state bits differ from 1-bit twin`);
    }

    if (step < 0) {
      readout.textContent = 'Before round 0: all eight registers hold the fixed initial constants (fractional parts of square roots of the first 8 primes). Both inputs start identical here.';
    } else if (step < 64) {
      readout.textContent = `After round ${step}: a = T₁ + T₂ and e = d + T₁, while the other registers shift down by one slot.`
        + (compare ? ` Across all 8 registers, ${totalDiff} of 256 bits now differ from "${twinText}".` : '');
    } else {
      readout.textContent = `Done! Adding the initial H₀…H₇ back into the final registers destroys invertibility and gives the digest ${bytesToHex(traceA.digest)}.`;
    }
  }

  msgIn.addEventListener('input', rebuild);
  cmpChk.addEventListener('change', () => { compare = cmpChk.checked; render(); });
  slider.addEventListener('input', () => { stop(); step = Number(slider.value); render(); });
  prevBtn.addEventListener('click', () => { stop(); if (step > -1) { step -= 1; render(); } });
  nextBtn.addEventListener('click', () => { stop(); if (step < 64) { step += 1; render(); } });
  resetBtn.addEventListener('click', () => { stop(); step = -1; render(); });
  playBtn.addEventListener('click', () => {
    if (timer) { stop(); return; }
    if (step >= 64) step = -1;
    if (reduceMotion()) { step = 64; render(); return; }
    playBtn.textContent = 'Pause';
    timer = setInterval(() => {
      step += 1;
      render();
      if (step >= 64) stop();
    }, 220);
  });

  rebuild();
}
