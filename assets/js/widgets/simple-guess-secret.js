/**
 * Widget: simple-guess-secret (the no-math version, part 3).
 *
 * A toy one-way machine: secret number → public number, computed as 3^secret on a clock of size
 * 2^61 − 1 (a prime). Going forwards is instant, even for a 78-digit secret. Going backwards, the
 * computer can only count 1, 2, 3, … until the public number matches. The reader picks how many
 * digits the secret has, watches the guessing, and gets the time a Bitcoin-sized secret would take
 * at the speed their own device just measured.
 *
 * It is not Bitcoin's real machine (that is an elliptic curve, chapter 6), but it behaves the same way.
 */
import { modPow, randomBigIntBelow } from '../lib/modmath.js';
import { withCommas, sayDuration } from '../lib/plain-numbers.js';

const P = (1n << 61n) - 1n;   // the clock size: a prime, 2^61 − 1
const G = 3n;                 // the number we keep multiplying by
const BITCOIN_KEYS = 2n ** 256n;

const STYLE_ID = 'w-sgs-style';
const CSS = `
.w-sgs .sizes .btn[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
:root[data-theme="dark"] .w-sgs .sizes .btn[aria-pressed="true"] { color: #1a1205; }
.w-sgs .machine { display: grid; grid-template-columns: 1fr auto 1fr; gap: .6rem; align-items: center; margin: .8rem 0; }
.w-sgs .box { border: 1px solid var(--border); border-radius: 8px; padding: .6rem .75rem; background: var(--bg); min-width: 0; }
.w-sgs .box .lbl { font-size: .85rem; color: var(--fg-muted); font-weight: 650; margin: 0 0 .2rem; }
.w-sgs .box .val { font-family: var(--font-mono); font-size: 1.05rem; font-weight: 700; overflow-wrap: anywhere; margin: 0; }
.w-sgs .box.secret { border-style: dashed; }
.w-sgs .arrow { text-align: center; font-size: .85rem; color: var(--fg-muted); }
.w-sgs .arrow b { display: block; font-size: 1.4rem; color: var(--fg); }
.w-sgs .status { min-height: 2.5em; }
.w-sgs .bitcoin { margin-top: .8rem; padding: .7rem .85rem; border-radius: 8px; background: var(--bg-sunk); border: 1px solid var(--border); }
.w-sgs .bitcoin p { margin: .25rem 0; }
@media (max-width: 600px) { .w-sgs .machine { grid-template-columns: 1fr; } .w-sgs .arrow b { transform: rotate(90deg); display: inline-block; } }
`;

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.append(s);
  }
  host.classList.add('w-sgs');
  host.innerHTML = `
    <div class="controls sizes" role="group" aria-label="How many digits the secret has">
      <span>Secret size:</span>
      ${[4, 6, 8, 10].map((d) => `<button type="button" class="btn" data-digits="${d}" aria-pressed="${d === 6}">${d} digits</button>`).join('')}
    </div>
    <div class="machine">
      <div class="box secret"><p class="lbl">🔒 Secret key (hidden)</p><p class="val" data-out="secret">•••••</p></div>
      <div class="arrow"><b aria-hidden="true">→</b><span data-out="fwd"></span></div>
      <div class="box"><p class="lbl">🔓 Public key (everyone sees it)</p><p class="val" data-out="public"></p></div>
    </div>
    <div class="controls">
      <button type="button" class="btn primary" data-act="crack">🔍 Let the computer guess backwards</button>
      <button type="button" class="btn" data-act="new">🎲 New secret</button>
    </div>
    <p class="status" aria-live="polite"></p>
    <div class="bitcoin" aria-live="polite" hidden></div>`;

  const $ = (sel) => host.querySelector(sel);
  const out = (name) => $(`[data-out="${name}"]`);
  const crackBtn = $('[data-act="crack"]');
  const status = $('.status');
  const bitcoin = $('.bitcoin');
  let digits = 6;
  let secret = 0n, pub = 0n;
  let job = null;

  function newSecret() {
    stop();
    secret = 10n ** BigInt(digits - 1) + randomBigIntBelow(9n * 10n ** BigInt(digits - 1));   // exactly `digits` digits
    const t0 = performance.now();
    pub = modPow(G, secret, P);
    const ms = performance.now() - t0;
    out('secret').textContent = '•'.repeat(digits);
    out('public').textContent = withCommas(pub);
    out('fwd').textContent = `forwards: ${sayDuration(ms / 1000)}`;
    status.textContent = `There are about ${withCommas(10n ** BigInt(digits))} possible ${digits}-digit secrets. Which one is it?${digits >= 10 ? ' This one can take minutes: press Stop whenever you have seen enough.' : ''}`;
    bitcoin.hidden = true;
  }

  function stop() {
    if (job) clearTimeout(job.timer);
    job = null;
    crackBtn.textContent = '🔍 Let the computer guess backwards';
  }

  crackBtn.addEventListener('click', () => {
    if (job) { const tries = job.tries; stop(); status.textContent = `Gave up after ${withCommas(tries)} guesses.`; return; }
    crackBtn.textContent = '■ Stop';
    job = { x: 0n, acc: 1n, tries: 0, start: performance.now(), timer: 0 };
    const step = () => {
      const until = performance.now() + 30;     // short slices keep the page responsive
      while (performance.now() < until) {
        for (let i = 0; i < 5000; i++) {        // try x = 1, 2, 3, …: multiply by 3 once per guess
          job.x += 1n; job.acc = (job.acc * G) % P; job.tries++;
          if (job.acc === pub) return found();
        }
      }
      status.textContent = `Guessed ${withCommas(job.tries)} of up to ${withCommas(10n ** BigInt(digits))} secrets so far… (each extra digit means 10 times more to try)`;
      job.timer = setTimeout(step, 0);
    };
    const found = () => {
      const secs = Math.max((performance.now() - job.start) / 1000, 1e-4);
      const rate = job.tries / secs;
      const tries = job.tries;
      stop();
      out('secret').textContent = withCommas(secret);
      status.textContent = `Found it: ${withCommas(secret)}, after ${withCommas(tries)} guesses in ${sayDuration(secs)}. `
        + `Your device checks about ${withCommas(Math.round(rate))} guesses per second.`;
      showBitcoin(rate);
    };
    step();
  });

  /** Scale up: how long would the same guessing take for a Bitcoin-sized secret? */
  function showBitcoin(rate) {
    const big = randomBigIntBelow(BITCOIN_KEYS);
    const t0 = performance.now();
    modPow(G, big, P);
    const fwd = (performance.now() - t0) / 1000;
    const avgGuesses = Number(BITCOIN_KEYS / 2n);
    bitcoin.hidden = false;
    bitcoin.innerHTML = `
      <p><strong>Now make it Bitcoin-sized.</strong> Bitcoin's secret keys have <strong>78 digits</strong>.</p>
      <p>Forwards, a 78-digit secret still takes your device ${sayDuration(fwd)}.</p>
      <p>Backwards, at this speed, guessing it would take <strong>${sayDuration(avgGuesses / rate)}</strong>.</p>
      <p class="muted">Each extra digit makes guessing about 10 times slower, but barely slows down the forward direction. That gap is the whole trick.</p>`;
  }

  host.querySelectorAll('[data-digits]').forEach((b) => b.addEventListener('click', () => {
    digits = Number(b.dataset.digits);
    host.querySelectorAll('[data-digits]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    newSecret();
  }));
  $('[data-act="new"]').addEventListener('click', newSecret);
  newSecret();
}
