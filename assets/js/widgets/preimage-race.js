/**
 * Widget: preimage-race. Real browser proof-of-work / partial-preimage search using sha256d().
 * Lets the reader hunt for a nonce whose double-SHA-256 hash starts with k zero bits, measures
 * their browser's real hash rate, and extrapolates to Bitcoin difficulty and a 256-bit preimage.
 */
import { sha256d } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex } from '../lib/bytes.js';

const STYLE_ID = 'w-preimage-style';
const CSS = `
.w-pre .prefix-in { width: 14rem; max-width: 100%; }
.w-pre .diff-btns .btn { font-size: .88rem; font-weight: 550; }
.w-pre .diff-btns .btn[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--bg-elev); }
.w-pre .panel {
  margin-top: .75rem;
  padding: .85rem 1rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
}
.w-pre .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: .6rem; margin-bottom: .7rem; }
.w-pre .stat { background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; padding: .45rem .65rem; }
.w-pre .stat small { display: block; color: var(--fg-muted); font-size: .78rem; }
.w-pre .stat strong { font-family: var(--font-mono); font-size: 1.05rem; }
.w-pre .hash-out { font-family: var(--font-mono); font-size: .88rem; overflow-wrap: anywhere; background: var(--bg-sunk); padding: .55rem .75rem; border-radius: 8px; margin: .4rem 0; }
.w-pre .z-ok { color: var(--c-pq); font-weight: 800; text-decoration: underline; }
.w-pre .z-miss { color: var(--c-danger); font-weight: 700; }
.w-pre .scale { margin-top: .85rem; padding-top: .75rem; border-top: 1px dashed var(--border); font-size: .94rem; }
.w-pre .scale p { margin: .3rem 0; }
.w-pre .readout { margin-top: .65rem; }
`;

let uid = 0;
const fmt = (x) => Math.round(x).toLocaleString('en-US');

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

function sci(x) {
  if (!Number.isFinite(x) || x <= 0) return '?';
  if (x < 1e6) return fmt(x);
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  return `${m.toFixed(1)} × 10<sup>${e}</sup>`;
}

/** Count leading zero bits in a Uint8Array hash. */
function leadingZeroBits(bytes) {
  let count = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0) { count += 8; continue; }
    for (let bit = 7; bit >= 0; bit--) {
      if ((b & (1 << bit)) === 0) count += 1;
      else return count;
    }
  }
  return count;
}

function firstBits(bytes, nBits) {
  let s = '';
  for (let i = 0; i < bytes.length && s.length < nBits; i++) {
    s += bytes[i].toString(2).padStart(8, '0');
  }
  return s.slice(0, nBits);
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `wpre${++uid}`;

  let targetBits = Number(opts.bits) || 12;
  let nonce = 0;
  let tries = 0;
  let bestZeros = 0;
  let lastHash = null;
  let found = false;
  let raf = 0;
  let busyMs = 0;
  let measuredRate = null;

  const prefixIn = el('input', { type: 'text', id: `${id}-pfx`, class: 'prefix-in', value: opts.prefix ?? 'block:satoshi', autocomplete: 'off', spellcheck: 'false' });
  const mineBtn = el('button', { type: 'button', class: 'btn primary', text: 'Mine!' });
  const stepBtn = el('button', { type: 'button', class: 'btn', text: 'Try 1 nonce' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });

  const difficulties = [4, 8, 12, 16];
  const diffBtns = difficulties.map((k) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(k === targetBits), text: `${k} zero bits (~${fmt(2 ** k)})` });
    b.addEventListener('click', () => {
      targetBits = k;
      diffBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(difficulties[i] === targetBits)));
      reset();
    });
    return b;
  });

  const row1 = el('div', { class: 'controls' }, el('label', { for: `${id}-pfx` }, 'Block header text', prefixIn), mineBtn, stepBtn, resetBtn);
  const row2 = el('div', { class: 'controls diff-btns', role: 'group', 'aria-label': 'Target leading zero bits' },
    el('span', { text: 'Target:' }), ...diffBtns);

  const stTries = el('strong', { text: '0' });
  const stExpected = el('strong', { text: fmt(2 ** targetBits) });
  const stBest = el('strong', { text: '0' });
  const stRate = el('strong', { text: '—' });
  const stats = el('div', { class: 'stats' },
    el('div', { class: 'stat' }, el('small', { text: 'Hashes tried' }), stTries),
    el('div', { class: 'stat' }, el('small', { text: 'Expected average' }), stExpected),
    el('div', { class: 'stat' }, el('small', { text: 'Best zero prefix' }), stBest),
    el('div', { class: 'stat' }, el('small', { text: 'Browser speed' }), stRate));

  const hashHexEl = el('div', { class: 'hash-out' });
  const hashBitsEl = el('div', { class: 'hash-out' });
  const scaleEl = el('div', { class: 'scale' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  const panel = el('div', { class: 'panel' }, stats, hashHexEl, hashBitsEl, scaleEl);
  host.append(el('div', { class: 'w-pre' }, row1, row2, panel, readout));

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    mineBtn.textContent = 'Mine!';
  }

  function tryOne() {
    const input = `${prefixIn.value}:${nonce}`;
    const h = sha256d(utf8ToBytes(input));
    const z = leadingZeroBits(h);
    tries += 1;
    if (z > bestZeros) bestZeros = z;
    lastHash = { input, nonce, bytes: h, zeros: z };
    if (z >= targetBits) { found = true; return true; }
    nonce += 1;
    return false;
  }

  function renderScale() {
    const rate = measuredRate ?? 30_000;
    const rateLabel = measuredRate ? `your browser's speed (${fmt(rate)} SHA-256d/s)` : '30,000 SHA-256d/s';
    const btcYears = 2 ** 80 / rate / 31_557_600;
    const fullYears = 2 ** 256 / rate / 31_557_600;
    const groverSteps = 2 ** 128;
    const groverYears = groverSteps / 1e9 / 31_557_600;
    scaleEl.innerHTML = `
      <p><strong>Scale up:</strong> each extra leading zero bit doubles the work.</p>
      <p>At ${rateLabel}, finding a real Bitcoin block (~80 leading zero bits) takes about <strong>${sci(btcYears)} years</strong>.
        Finding a full 256-bit preimage takes about <strong>${sci(fullYears)} years</strong>.</p>
      <p>Even with <span class="t-quantum">Grover's quantum algorithm</span> cutting \(2^{256}\) to \(2^{128}\) sequential evaluations,
        at a billion quantum steps per second that is still <strong>${sci(groverYears)} years</strong>
        (the universe is 1.4 × 10<sup>10</sup> years old).</p>`;
    if (opts.typeset) opts.typeset(scaleEl);
  }

  function render() {
    stTries.textContent = fmt(tries);
    stExpected.textContent = fmt(2 ** targetBits);
    stBest.textContent = `${bestZeros} / ${targetBits} bits`;
    stRate.textContent = measuredRate ? `${fmt(measuredRate)} /s` : '—';

    if (!lastHash) {
      hashHexEl.textContent = `Double-SHA-256("${prefixIn.value}:0") will appear here.`;
      hashBitsEl.textContent = `Looking for ${targetBits} leading 0 bits in binary.`;
    } else {
      const hex = bytesToHex(lastHash.bytes);
      const bin = firstBits(lastHash.bytes, 32);
      const ok = lastHash.zeros >= targetBits;
      hashHexEl.replaceChildren(
        el('strong', { text: `${lastHash.input} → ` }),
        document.createTextNode(hex));
      const lead = bin.slice(0, lastHash.zeros);
      const rest = bin.slice(lastHash.zeros);
      hashBitsEl.replaceChildren(
        document.createTextNode('Leading 32 bits: '),
        el('span', { class: 'z-ok', text: lead }),
        el('span', { class: ok ? '' : 'z-miss', text: rest.slice(0, 1) }),
        document.createTextNode(`${rest.slice(1)}… (${lastHash.zeros} leading zero${lastHash.zeros === 1 ? '' : 's'})`));
    }
    renderScale();
  }

  function reset() {
    stop();
    nonce = 0; tries = 0; bestZeros = 0; lastHash = null; found = false; busyMs = 0;
    render();
    readout.textContent = `Ready: hunt for a nonce so SHA-256d("${prefixIn.value}:nonce") starts with ${targetBits} zero bits (expected ~${fmt(2 ** targetBits)} hashes). Press Mine!`;
  }

  function runLoop() {
    const start = performance.now();
    const deadline = start + 12;
    while (performance.now() < deadline) {
      for (let i = 0; i < 64; i++) {
        if (tryOne()) break;
      }
      if (found) break;
    }
    busyMs += performance.now() - start;
    if (tries >= 200 && busyMs > 0) measuredRate = tries / (busyMs / 1000);
    render();
    if (found) {
      stop();
      readout.textContent = `✓ Found a match at nonce ${fmt(lastHash.nonce)} after ${fmt(tries)} tries (${lastHash.zeros} leading zero bits)!`
        + (measuredRate ? ` Your browser averaged ~${fmt(measuredRate)} double-SHA-256 hashes per second.` : '');
      return;
    }
    raf = requestAnimationFrame(runLoop);
  }

  mineBtn.addEventListener('click', () => {
    if (raf) { stop(); readout.textContent = `Paused at ${fmt(tries)} tries. Best so far: ${bestZeros} zero bits.`; return; }
    if (found) reset();
    mineBtn.textContent = 'Stop';
    readout.textContent = `Mining for ${targetBits} leading zero bits…`;
    raf = requestAnimationFrame(runLoop);
  });
  stepBtn.addEventListener('click', () => {
    stop();
    if (found) reset();
    tryOne();
    render();
    readout.textContent = found
      ? `✓ Lucky hit on nonce ${fmt(lastHash.nonce)}! ${lastHash.zeros} leading zero bits.`
      : `Tried nonce ${fmt(lastHash.nonce)}: got ${lastHash.zeros} leading zero bit${lastHash.zeros === 1 ? '' : 's'} (need ${targetBits}).`;
  });
  resetBtn.addEventListener('click', reset);
  prefixIn.addEventListener('input', reset);

  reset();
}
