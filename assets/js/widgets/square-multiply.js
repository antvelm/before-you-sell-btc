/**
 * Widget: square-multiply. A race between computing y = g^x mod p forwards (square-and-multiply,
 * which knows x) and recovering x from y by guessing x = 1, 2, 3, … (which doesn't).
 * Both sides do one modular multiplication per tick. Afterwards the guesser can run at full
 * speed, and its measured speed is extrapolated to Bitcoin-sized numbers.
 * Options (data-*): g, p, x.
 */
import { modPow, isProbablePrime, randomBigIntBelow } from '../lib/modmath.js';

const STYLE_ID = 'w-sqm-style';
const MAX_P = 67_108_863; // < 2^26, so the full-speed guesser can use exact Number arithmetic
const TICK_MS = 140;
const CSS = `
.w-sqm .lanes { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: .75rem; }
.w-sqm .lane { border: 1px solid var(--border); border-radius: 8px; padding: .75rem; background: var(--bg); min-width: 0; }
.w-sqm .lane h4 { margin: 0 0 .25rem; font-size: 1rem; }
.w-sqm .lane .sub { margin: 0 0 .5rem; color: var(--fg-muted); font-size: .88rem; }
.w-sqm .bits { display: flex; flex-wrap: wrap; gap: 2px; font-family: var(--font-mono); margin: .25rem 0 .5rem; }
.w-sqm .bits span { min-width: 1.35em; text-align: center; border: 1px solid var(--border); border-radius: 4px; padding: 0 .1em; background: var(--bg-elev); }
.w-sqm .bits span.done { color: var(--fg-muted); text-decoration: line-through; text-decoration-color: var(--fg-muted); }
.w-sqm .bits span.cur { border: 2px solid var(--accent); font-weight: 700; color: var(--fg); text-decoration: none; }
.w-sqm .ops { list-style: none; margin: 0; padding: 0; max-height: 13.5rem; overflow-y: auto; font-family: var(--font-mono); font-size: .85rem; border-top: 1px solid var(--border); }
.w-sqm .ops li { display: grid; grid-template-columns: 4.6em 1fr auto; gap: .5em; padding: .15rem .1rem; border-bottom: 1px dashed var(--border); }
.w-sqm .ops li .exp { color: var(--fg-muted); }
.w-sqm .ops li.mul .kind { color: var(--c-classical); font-weight: 700; }
.w-sqm .ops li.sq .kind { font-style: italic; }
.w-sqm .count { font-family: var(--font-mono); font-size: 1.25rem; font-weight: 700; margin: .4rem 0 0; }
.w-sqm .status { margin: .25rem 0 0; font-size: .92rem; }
.w-sqm .status.win { color: var(--c-pq); font-weight: 700; }
.w-sqm .bar { position: relative; height: 1.1rem; background: var(--bg-sunk); border: 1px solid var(--border); border-radius: 999px; overflow: hidden; margin: .4rem 0; }
.w-sqm .bar > div { position: absolute; inset: 0 auto 0 0; width: 0; background: repeating-linear-gradient(45deg, var(--c-classical) 0 6px, color-mix(in srgb, var(--c-classical) 60%, var(--bg)) 6px 12px); }
.w-sqm .guess { font-family: var(--font-mono); font-size: .9rem; overflow-wrap: anywhere; }
.w-sqm .scale { margin-top: 1rem; border-top: 1px dashed var(--border); padding-top: .75rem; }
.w-sqm .scale p { margin: .25rem 0; }
.w-sqm .warn { color: var(--c-danger); font-size: .9rem; margin: .25rem 0; }
.w-sqm .controls input[type="number"] { width: 8.5rem; }
@media (max-width: 640px) { .w-sqm .lanes { grid-template-columns: 1fr; } }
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

/** "3.7 × 10<sup>60</sup>" style HTML for a positive number (only ever fed computed numbers). */
function sci(x) {
  if (!Number.isFinite(x) || x <= 0) return '?';
  if (x < 1e6) return fmt(Math.round(x));
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  return `${m.toFixed(1)} × 10<sup>${e}</sup>`;
}

/** Break modPow's per-bit trace into single multiplications, so each tick is one multiplication. */
function buildOps(g, x, p) {
  const trace = [];
  const y = modPow(g, x, p, trace);
  const ops = [];
  let exp = 0n;
  trace.forEach((t, i) => {
    if (i === 0) { // first bit is always 1: 1² · g = g, no real work
      exp = 1n;
      ops.push({ kind: 'start', bit: i, value: t.result, exp });
      return;
    }
    exp *= 2n;
    ops.push({ kind: 'sq', bit: i, value: t.squared, exp });
    if (t.multiplied) {
      exp += 1n;
      ops.push({ kind: 'mul', bit: i, value: t.result, exp });
    }
  });
  return { y, ops };
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `wsqm${++uid}`;

  // ---------- controls ----------
  const gIn = el('input', { type: 'number', id: `${id}-g`, min: 2, step: 1, value: opts.g ?? 2, inputmode: 'numeric' });
  const pIn = el('input', { type: 'number', id: `${id}-p`, min: 3, max: MAX_P, step: 1, value: opts.p ?? 1000003, inputmode: 'numeric' });
  const xIn = el('input', { type: 'number', id: `${id}-x`, min: 1, step: 1, value: opts.x ?? 777777, inputmode: 'numeric' });
  gIn.style.width = '5rem';
  const randBtn = el('button', { type: 'button', class: 'btn', text: 'Random x' });
  const raceBtn = el('button', { type: 'button', class: 'btn primary', text: 'Race!' });
  const tickBtn = el('button', { type: 'button', class: 'btn', text: 'One tick' });
  const fastBtn = el('button', { type: 'button', class: 'btn', text: 'Guess at full speed' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });
  const warn = el('p', { class: 'warn', role: 'status' });

  const inputs = el('div', { class: 'controls' },
    el('label', { for: `${id}-g` }, 'base g', gIn),
    el('label', { for: `${id}-p` }, 'prime p', pIn),
    el('label', { for: `${id}-x` }, 'secret x', xIn),
    randBtn);
  const buttons = el('div', { class: 'controls' }, raceBtn, tickBtn, fastBtn, resetBtn);

  // ---------- forward lane ----------
  const fwdSub = el('p', { class: 'sub' });
  const bitsEl = el('div', { class: 'bits', 'aria-hidden': 'true' });
  const bitsText = el('p', { class: 'sub' });
  const opsList = el('ol', { class: 'ops', 'aria-label': 'Square-and-multiply steps so far' });
  const fwdCount = el('p', { class: 'count' });
  const fwdStatus = el('p', { class: 'status' });
  const fwd = el('section', { class: 'lane', 'aria-label': 'Forward: square-and-multiply' },
    el('h4', { text: 'Forward: square-and-multiply' }), fwdSub, bitsText, bitsEl, opsList, fwdCount, fwdStatus);

  // ---------- backward lane ----------
  const bwdSub = el('p', { class: 'sub' });
  const barFill = el('div');
  const bar = el('div', { class: 'bar', 'aria-hidden': 'true' }, barFill);
  const guessEl = el('p', { class: 'guess' });
  const bwdCount = el('p', { class: 'count' });
  const bwdStatus = el('p', { class: 'status' });
  const bwd = el('section', { class: 'lane', 'aria-label': 'Backward: guess and check' },
    el('h4', { text: 'Backward: guess and check' }), bwdSub, bar, guessEl, bwdCount, bwdStatus);

  const scale = el('div', { class: 'scale' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-sqm' }, inputs, warn, buttons, el('div', { class: 'lanes' }, fwd, bwd), scale, readout));

  // ---------- state ----------
  let S = null;       // current puzzle
  let timer = null;   // race interval
  let fastRaf = 0;    // full-speed guesser
  let measuredRate = null; // tries per second, from the last full-speed run

  function stopAll() {
    if (timer) clearInterval(timer);
    timer = null;
    if (fastRaf) cancelAnimationFrame(fastRaf);
    fastRaf = 0;
  }

  /** Read and sanity-check the inputs. Returns null (with a message) if unusable. */
  function readInputs() {
    const p = Math.round(Number(pIn.value));
    const g = Math.round(Number(gIn.value));
    const x = Math.round(Number(xIn.value));
    if (!Number.isFinite(p) || p < 3 || p > MAX_P) {
      warn.textContent = `Pick p between 3 and ${fmt(MAX_P)}, so the guesser can keep up in your browser.`;
      return null;
    }
    if (!Number.isFinite(g) || g < 2 || g >= p) { warn.textContent = `Pick g between 2 and p − 1 = ${fmt(p - 1)}.`; return null; }
    if (!Number.isFinite(x) || x < 1 || x > 2 ** 32 - 1) { warn.textContent = 'Pick x between 1 and 4,294,967,295.'; return null; }
    const msgs = [];
    if (!isProbablePrime(p)) msgs.push(`${fmt(p)} isn't prime. The arithmetic still works, but crypto uses prime clocks.`);
    if (x >= p) msgs.push(`x is at least p, so the guesser will find a smaller exponent that gives the same answer (powers repeat after at most p − 1 steps).`);
    warn.textContent = msgs.join(' ');
    return { p, g, x };
  }

  function newPuzzle() {
    stopAll();
    const v = readInputs();
    if (!v) { S = null; render(); return; }
    const { y, ops } = buildOps(v.g, v.x, v.p);
    S = {
      ...v, y: Number(y), ops,
      fwdDone: 1,            // ops[0] ("start") costs nothing
      guess: 0, cur: 1,      // guesser: cur = g^guess mod p
      found: false,
    };
    render();
    readout.textContent = `New puzzle: the guesser is told y = ${fmt(S.y)} and must find x with ${S.g}^x ≡ ${fmt(S.y)} (mod ${fmt(S.p)}). Press Race!`;
  }

  const fwdMults = () => S.fwdDone - 1;
  const fwdFinished = () => S.fwdDone >= S.ops.length;

  /** One tick: one multiplication on each side. */
  function tick() {
    if (!fwdFinished()) S.fwdDone += 1;
    guessOnce();
  }
  function guessOnce() {
    if (S.found) return;
    S.guess += 1;
    S.cur = (S.cur * S.g) % S.p;
    if (S.cur === S.y) S.found = true;
  }

  // ---------- rendering ----------
  function render() {
    tickBtn.disabled = raceBtn.disabled = fastBtn.disabled = !S;
    if (!S) {
      bitsEl.replaceChildren(); opsList.replaceChildren();
      for (const e of [fwdSub, bitsText, fwdCount, fwdStatus, bwdSub, guessEl, bwdCount, bwdStatus]) e.textContent = '';
      scale.replaceChildren();
      return;
    }
    const bin = BigInt(S.x).toString(2);
    const curBit = fwdFinished() ? -1 : S.ops[S.fwdDone].bit;
    fwdSub.textContent = `Knows x = ${fmt(S.x)} and computes ${S.g}^x mod ${fmt(S.p)}.`;
    bitsText.textContent = `x in binary has ${bin.length} bits: ${bin}`
      + (curBit >= 0 ? `. Working on bit ${curBit + 1}.` : '. All bits done.');
    bitsEl.replaceChildren(...[...bin].map((b, i) => {
      const s = el('span', { text: b });
      if (i === curBit) s.className = 'cur';
      else if (curBit === -1 || i < curBit) s.className = 'done';
      return s;
    }));

    const shown = S.ops.slice(0, S.fwdDone);
    opsList.replaceChildren(...shown.map((o) => {
      const kind = o.kind === 'start' ? 'start' : o.kind === 'sq' ? 'square' : `× ${S.g}`;
      return el('li', { class: o.kind },
        el('span', { class: 'kind', text: kind }),
        el('span', { text: fmt(o.value) }),
        el('span', { class: 'exp', text: `${S.g}^${fmt(o.exp)}` }));
    }));
    opsList.scrollTop = opsList.scrollHeight;
    fwdCount.textContent = `${fwdMults()} multiplication${fwdMults() === 1 ? '' : 's'}`;
    const total = S.ops.length - 1;
    fwdStatus.className = 'status' + (fwdFinished() ? ' win' : '');
    fwdStatus.textContent = fwdFinished()
      ? `✓ Done: y = ${fmt(S.y)}, after ${total} multiplications.`
      : `${total - fwdMults()} to go (${total} in total, about 2 per bit).`;

    const space = S.p - 1;
    bwdSub.textContent = `Only sees y = ${fmt(S.y)}. Tries x = 1, 2, 3, … and checks each one.`;
    barFill.style.width = `${Math.min(100, (S.guess / space) * 100)}%`;
    guessEl.textContent = S.guess === 0
      ? 'No guesses yet.'
      : `Latest guess: x = ${fmt(S.guess)} gives ${fmt(S.cur)}${S.found ? ' = y ✓' : ' ≠ y'}`;
    bwdCount.textContent = `${fmt(S.guess)} tr${S.guess === 1 ? 'y' : 'ies'}`;
    bwdStatus.className = 'status' + (S.found ? ' win' : '');
    if (S.found) {
      bwdStatus.textContent = S.guess === S.x
        ? `✓ Found x = ${fmt(S.guess)} after ${fmt(S.guess)} tries.`
        : `✓ Found x = ${fmt(S.guess)}. Not your ${fmt(S.x)}, but just as good: ${S.g}^${fmt(S.guess)} ≡ ${S.g}^${fmt(S.x)}, because the powers of ${S.g} repeat.`;
    } else {
      bwdStatus.textContent = `Searched ${(S.guess / space * 100).toFixed(S.guess / space < 0.001 ? 4 : 1)}% of the up to ${fmt(space)} possibilities.`;
    }
    renderScale();
  }

  function renderScale() {
    const rate = measuredRate ?? 1e9;
    const years = 2 ** 256 / rate / 31_557_600;
    const rateText = measuredRate
      ? `At the speed your browser just managed (${sci(measuredRate)} guesses per second)`
      : 'At a billion guesses per second';
    scale.innerHTML = `
      <p><strong>Now make it Bitcoin-sized.</strong> With a 256-bit x, the forward side needs at most about
        <strong>510 multiplications</strong>. The guesser needs up to 2<sup>256</sup> ≈ 1.2 × 10<sup>77</sup> tries.</p>
      <p>${rateText}, that is about <strong>${sci(years)} years</strong>. The universe is about 1.4 × 10<sup>10</sup> years old.</p>`;
  }

  function finishRaceMessage() {
    const total = S.ops.length - 1;
    const left = (S.p - 1) - S.guess;
    const secs = (left * TICK_MS) / 1000;
    const pace = secs > 7200 ? `${(secs / 3600).toFixed(1)} hours` : secs > 120 ? `${Math.round(secs / 60)} minutes` : `${Math.round(secs)} seconds`;
    readout.textContent = S.found
      ? `Both done. Forward took ${total} multiplications; the guesser got lucky after ${fmt(S.guess)} tries. Try a bigger x.`
      : `Forward finished in ${total} multiplications. The guesser has tried ${fmt(S.guess)} of up to ${fmt(S.p - 1)} exponents; `
        + `at this pace, the worst case needs about ${pace} more. Want to see it at full speed?`;
  }

  // ---------- actions ----------
  function race() {
    if (!S) return;
    stopAll();
    // restart from scratch so the race is fair
    S.fwdDone = 1; S.guess = 0; S.cur = 1; S.found = false;
    if (reduceMotion()) {
      while (!fwdFinished()) tick();
      render(); finishRaceMessage();
      return;
    }
    render();
    readout.textContent = 'Race started: one multiplication per tick on each side.';
    timer = setInterval(() => {
      tick();
      render();
      if (fwdFinished()) { stopAll(); finishRaceMessage(); }
    }, TICK_MS);
  }

  function fullSpeed() {
    if (!S) return;
    stopAll();
    if (S.found) { readout.textContent = `The guesser already found x = ${fmt(S.guess)}. Pick a new x to try again.`; return; }
    let busy = 0; // milliseconds actually spent guessing (not waiting for frames)
    const startGuess = S.guess;
    const limit = S.p - 1;
    readout.textContent = 'Guessing at full speed…';
    const { g, p, y } = S;
    const step = () => {
      const chunkStart = performance.now();
      const deadline = chunkStart + 14;
      let { guess, cur } = S;
      let found = false;
      while (performance.now() < deadline) {
        for (let i = 0; i < 20000; i++) {
          guess += 1;
          cur = (cur * g) % p;
          if (cur === y) { found = true; break; }
          if (guess >= limit) break;
        }
        if (found || guess >= limit) break;
      }
      S.guess = guess; S.cur = cur; S.found = found;
      busy += performance.now() - chunkStart;
      const secs = Math.max(1e-3, busy / 1000);
      const tries = guess - startGuess;
      if (tries > 1000) measuredRate = tries / secs;
      if (reduceMotion() && !found && guess < limit) { fastRaf = requestAnimationFrame(step); return; }
      render();
      if (found || guess >= limit) {
        fastRaf = 0;
        readout.textContent = found
          ? `Found x = ${fmt(guess)} after ${fmt(guess)} tries in ${secs.toFixed(2)} s`
            + (measuredRate ? `, about ${fmt(Math.round(measuredRate))} guesses per second. ` : '. ')
            + `Easy on a ${fmt(p)}-hour clock. See below for Bitcoin's clock.`
          : `Tried every exponent without a match. That means y isn't a power of ${g}, which can't happen here, so please report a bug.`;
        return;
      }
      fastRaf = requestAnimationFrame(step);
    };
    fastRaf = requestAnimationFrame(step);
  }

  // ---------- events ----------
  for (const inp of [gIn, pIn, xIn]) {
    inp.addEventListener('change', newPuzzle);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { newPuzzle(); race(); } });
  }
  randBtn.addEventListener('click', () => {
    const p = Math.round(Number(pIn.value));
    if (Number.isFinite(p) && p >= 4 && p <= MAX_P) {
      xIn.value = String(Number(randomBigIntBelow(BigInt(p - 2))) + 1);
    }
    newPuzzle();
  });
  raceBtn.addEventListener('click', race);
  tickBtn.addEventListener('click', () => {
    if (!S) return;
    stopAll();
    tick(); render();
    readout.textContent = `Tick: forward is at ${fwdMults()} multiplications, the guesser at ${fmt(S.guess)} tries.`;
  });
  fastBtn.addEventListener('click', fullSpeed);
  resetBtn.addEventListener('click', newPuzzle);

  newPuzzle();
}
