/**
 * Widget: dlog-bruteforce. Compares naive brute-force discrete log O(p) against
 * Baby-Step Giant-Step (BSGS) O(√p) on small prime clocks, and connects the result to why
 * plain mod-p crypto needs ≥ 2048-bit primes (index calculus) while elliptic curves stay at 256 bits.
 */
import { modPow, modInverse, isProbablePrime, randomBigIntBelow } from '../lib/modmath.js';

const STYLE_ID = 'w-dlog-style';
const MAX_P = 10_000_019;
const CSS = `
.w-dlog .presets .btn { font-size: .88rem; font-weight: 500; padding: .25rem .7rem; }
.w-dlog .controls input[type="number"] { width: 8rem; }
.w-dlog .warn { color: var(--c-danger); font-size: .88rem; margin: .25rem 0; min-height: 1.2em; }
.w-dlog .target { font-family: var(--font-mono); font-size: .95rem; background: var(--bg-sunk); border: 1px solid var(--border); border-radius: 8px; padding: .55rem .75rem; margin: .5rem 0 .75rem; overflow-wrap: anywhere; }
.w-dlog .lanes { display: grid; grid-template-columns: 1fr 1fr; gap: .9rem; }
.w-dlog .lane { border: 1px solid var(--border); border-radius: 10px; padding: .8rem; background: var(--bg); min-width: 0; }
.w-dlog .lane h4 { margin: 0 0 .25rem; font-size: 1rem; display: flex; justify-content: space-between; gap: .4rem; flex-wrap: wrap; }
.w-dlog .lane .big-o { font-family: var(--font-mono); font-size: .8rem; padding: .08rem .45rem; border-radius: 999px; border: 1px solid var(--border); color: var(--fg-muted); }
.w-dlog .lane .sub { margin: 0 0 .5rem; font-size: .86rem; color: var(--fg-muted); }
.w-dlog .bar { position: relative; height: 1rem; background: var(--bg-sunk); border: 1px solid var(--border); border-radius: 999px; overflow: hidden; margin: .45rem 0; }
.w-dlog .bar > div { position: absolute; inset: 0 auto 0 0; width: 0; background: repeating-linear-gradient(45deg, var(--c-classical) 0 6px, color-mix(in srgb, var(--c-classical) 55%, var(--bg)) 6px 12px); }
.w-dlog .bar.bsgs > div { background: repeating-linear-gradient(-45deg, var(--c-pq) 0 6px, color-mix(in srgb, var(--c-pq) 55%, var(--bg)) 6px 12px); }
.w-dlog .metric { font-family: var(--font-mono); font-size: 1.2rem; font-weight: 700; margin: .35rem 0 .2rem; }
.w-dlog .detail { font-family: var(--font-mono); font-size: .82rem; color: var(--fg-muted); margin: .2rem 0; overflow-wrap: anywhere; }
.w-dlog .result { font-size: .9rem; margin: .35rem 0 0; font-weight: 600; }
.w-dlog .result.ok { color: var(--c-pq); }
.w-dlog .speedup { margin-top: .85rem; padding: .7rem .85rem; border-radius: 8px; border: 1px solid var(--border); background: var(--bg-sunk); font-size: .92rem; }
.w-dlog .scale-wrap { margin-top: .85rem; overflow-x: auto; }
.w-dlog .scale-wrap table { margin: .35rem 0 0; font-size: .86rem; }
@media (max-width: 680px) { .w-dlog .lanes { grid-template-columns: 1fr; } }
`;

let uid = 0;
const fmt = (n) => Number(n).toLocaleString('en-US');

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

const PRESETS = [
  { label: 'p = 23', p: 23, g: 5, x: 15 },
  { label: 'p = 997', p: 997, g: 7, x: 742 },
  { label: 'p = 100,003', p: 100003, g: 2, x: 78431 },
  { label: 'p = 1,000,003', p: 1000003, g: 2, x: 842109 },
  { label: 'p = 10,000,019', p: 10000019, g: 6, x: 7654321 },
];

/**
 * Baby-Step Giant-Step for g^x ≡ y (mod p) with exact Number math (safe for p <= 10^7, p^2 < 2^53).
 */
function solveBSGS(g, y, p) {
  const t0 = performance.now();
  const m = Math.ceil(Math.sqrt(p - 1));
  const table = new Map();
  let cur = 1;
  for (let j = 0; j < m; j++) {
    if (!table.has(cur)) table.set(cur, j);
    cur = (cur * g) % p;
  }
  // factor = g^(-m) mod p
  const gm = Number(modPow(BigInt(g), BigInt(m), BigInt(p)));
  const factor = Number(modInverse(BigInt(gm), BigInt(p)));
  let gamma = y % p;
  for (let i = 0; i <= m; i++) {
    const j = table.get(gamma);
    if (j !== undefined) {
      const x = i * m + j;
      const ms = performance.now() - t0;
      return { found: true, x, m, i, j, babySteps: m, giantSteps: i + 1, totalSteps: m + i + 1, ms };
    }
    gamma = (gamma * factor) % p;
  }
  return { found: false, m, babySteps: m, giantSteps: m + 1, totalSteps: 2 * m + 1, ms: performance.now() - t0 };
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wdlog${++uid}`;
  let rafId = 0;

  const pIn = el('input', { type: 'number', id: `${id}-p`, min: 5, max: MAX_P, step: 1, value: opts.p ?? 1000003, inputmode: 'numeric' });
  const gIn = el('input', { type: 'number', id: `${id}-g`, min: 2, step: 1, value: opts.g ?? 2, inputmode: 'numeric' });
  const xIn = el('input', { type: 'number', id: `${id}-x`, min: 1, step: 1, value: opts.x ?? 842109, inputmode: 'numeric' });
  gIn.style.width = '5rem';

  const randBtn = el('button', { type: 'button', class: 'btn', text: 'Random secret x' });
  const runBtn = el('button', { type: 'button', class: 'btn primary', text: 'Solve with both' });
  const stopBtn = el('button', { type: 'button', class: 'btn', text: 'Stop brute force' });
  stopBtn.disabled = true;

  const presetBtns = PRESETS.map((pr) => {
    const b = el('button', { type: 'button', class: 'btn', text: pr.label });
    b.addEventListener('click', () => {
      stopBrute();
      pIn.value = String(pr.p);
      gIn.value = String(pr.g);
      xIn.value = String(pr.x);
      resetAndSolve();
    });
    return b;
  });

  const warn = el('p', { class: 'warn', role: 'status' });
  const targetBox = el('div', { class: 'target' });

  // Brute lane
  const bfBarFill = el('div');
  const bfMetric = el('p', { class: 'metric', text: '—' });
  const bfDetail = el('p', { class: 'detail', text: 'Tries x = 0, 1, 2, … one multiplication at a time.' });
  const bfResult = el('p', { class: 'result' });
  const bfLane = el('section', { class: 'lane', 'aria-label': 'Naive brute force solver' },
    el('h4', {}, '1. Brute force', el('span', { class: 'big-o', text: 'O(p) time · O(1) RAM' })),
    el('p', { class: 'sub', text: 'Checks every exponent sequentially until g^x ≡ y.' }),
    el('div', { class: 'bar', 'aria-hidden': 'true' }, bfBarFill),
    bfMetric, bfDetail, bfResult);

  // BSGS lane
  const bsBarFill = el('div');
  const bsMetric = el('p', { class: 'metric', text: '—' });
  const bsDetail = el('p', { class: 'detail', text: 'Splits x = i·m + j with m = ⌈√(p−1)⌉.' });
  const bsResult = el('p', { class: 'result' });
  const bsLane = el('section', { class: 'lane', 'aria-label': 'Baby-Step Giant-Step solver' },
    el('h4', {}, '2. Baby-Step Giant-Step', el('span', { class: 'big-o', text: 'O(√p) time & RAM' })),
    el('p', { class: 'sub', text: 'Precomputes √p baby steps, then leaps in giant strides of √p.' }),
    el('div', { class: 'bar bsgs', 'aria-hidden': 'true' }, bsBarFill),
    bsMetric, bsDetail, bsResult);

  const speedup = el('div', { class: 'speedup', 'aria-live': 'polite' });

  const scaleWrap = el('div', { class: 'scale-wrap' });
  scaleWrap.innerHTML = `
    <table>
      <caption><strong>Why Bitcoin moved from mod-p clocks to elliptic curves (for ~128-bit classical security)</strong></caption>
      <thead>
        <tr>
          <th scope="col">Group</th>
          <th scope="col">Best classical attack</th>
          <th scope="col">Key size for ~2<sup>128</sup> work</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Plain integers mod <em>p</em> (classical DH)</td>
          <td>Index calculus / Number Field Sieve (sub-exponential, far faster than √<em>p</em>)</td>
          <td><strong>≥ 2048–3072 bits</strong></td>
        </tr>
        <tr>
          <td>Elliptic curve (Bitcoin’s <code>secp256k1</code>)</td>
          <td>Generic square-root only (Pollard’s rho / BSGS: ~√<em>n</em>)</td>
          <td><strong>256 bits</strong></td>
        </tr>
      </tbody>
    </table>`;

  host.append(el('div', { class: 'w-dlog' },
    el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Clock size presets' },
      el('span', { text: 'Clock size:' }), ...presetBtns),
    el('div', { class: 'controls' },
      el('label', { for: `${id}-p` }, 'prime p', pIn),
      el('label', { for: `${id}-g` }, 'base g', gIn),
      el('label', { for: `${id}-x` }, 'hidden x', xIn),
      randBtn),
    el('div', { class: 'controls' }, runBtn, stopBtn),
    warn, targetBox, el('div', { class: 'lanes' }, bfLane, bsLane), speedup, scaleWrap));

  function stopBrute() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    stopBtn.disabled = true;
  }

  function readPuzzle() {
    const p = Math.round(Number(pIn.value));
    const g = Math.round(Number(gIn.value));
    const x = Math.round(Number(xIn.value));
    if (!Number.isFinite(p) || p < 5 || p > MAX_P) {
      warn.textContent = `Pick a prime p between 5 and ${fmt(MAX_P)} so your browser can run the comparison.`;
      return null;
    }
    if (!Number.isFinite(g) || g < 2 || g >= p) {
      warn.textContent = `Pick g between 2 and p − 1 = ${fmt(p - 1)}.`;
      return null;
    }
    if (!Number.isFinite(x) || x < 1 || x >= p) {
      warn.textContent = `Pick hidden x between 1 and p − 1 = ${fmt(p - 1)}.`;
      return null;
    }
    warn.textContent = isProbablePrime(BigInt(p))
      ? ''
      : `Note: ${fmt(p)} is not prime — the solvers still try, though real DH uses a prime clock.`;
    const y = Number(modPow(BigInt(g), BigInt(x), BigInt(p)));
    return { p, g, x, y };
  }

  function showTarget(pz) {
    targetBox.textContent = `Challenge for Eve: given p = ${fmt(pz.p)}, g = ${pz.g}, and public key y = g^x mod p = ${fmt(pz.y)}, recover x!`;
  }

  function resetAndSolve() {
    stopBrute();
    const pz = readPuzzle();
    if (!pz) return;
    showTarget(pz);

    // 1. Run BSGS immediately (takes < ~15ms even for p = 10,000,019!)
    const bs = solveBSGS(pz.g, pz.y, pz.p);
    bsBarFill.style.width = '100%';
    bsMetric.textContent = `${fmt(bs.totalSteps)} steps`;
    bsDetail.textContent = `m = ⌈√${fmt(pz.p - 1)}⌉ = ${fmt(bs.m)}: ${fmt(bs.babySteps)} baby steps + ${fmt(bs.giantSteps)} giant steps (${bs.ms.toFixed(1)} ms).`;
    bsResult.className = 'result' + (bs.found ? ' ok' : '');
    bsResult.textContent = bs.found
      ? `✓ Found x = ${fmt(bs.i)} × ${fmt(bs.m)} + ${fmt(bs.j)} = ${fmt(bs.x)} (check: ${pz.g}^${fmt(bs.x)} ≡ ${fmt(pz.y)}).`
      : 'No solution found (check that p is prime and g generates y).';

    // 2. Run brute force in responsive chunks so 10M doesn't freeze the page
    let k = 0;
    let cur = 1;
    let busyMs = 0;
    const limit = pz.p;
    let found = false;
    stopBtn.disabled = false;

    const finishBrute = (stopped) => {
      stopBrute();
      const pct = Math.min(100, (k / (pz.p - 1)) * 100);
      bfBarFill.style.width = `${pct.toFixed(2)}%`;
      bfMetric.textContent = `${fmt(k)} steps`;
      bfDetail.textContent = `Tried ${pct.toFixed(pct < 1 ? 2 : 1)}% of p − 1 = ${fmt(pz.p - 1)} (${busyMs.toFixed(1)} ms).`;
      bfResult.className = 'result' + (found ? ' ok' : '');
      if (found) {
        bfResult.textContent = `✓ Found x = ${fmt(k)} after ${fmt(k)} multiplications.`;
        const ratio = bs.totalSteps > 0 ? (k / bs.totalSteps) : 1;
        speedup.innerHTML = `<strong>Scoreboard:</strong> Brute force needed <strong>${fmt(k)}</strong> steps; `
          + `Baby-Step Giant-Step needed <strong>${fmt(bs.totalSteps)}</strong> steps — `
          + `<strong>${ratio >= 1 ? ratio.toFixed(1) + '× fewer operations' : 'about the same (tiny clock!)'}</strong>. `
          + (pz.p >= 100000 ? 'Notice the square-root gap: on a 10-million clock, √p is only ~3,163!' : 'Try a bigger clock preset to watch the square-root gap explode!');
      } else if (stopped) {
        bfResult.textContent = `Stopped at x = ${fmt(k)} (BSGS already finished in ${fmt(bs.totalSteps)} steps!).`;
        speedup.innerHTML = `<strong>Stopped early:</strong> BSGS finished in <strong>${fmt(bs.totalSteps)}</strong> steps while brute force had already burned <strong>${fmt(k)}</strong> steps without finding x.`;
      } else {
        bfResult.textContent = `Exhausted all exponents without finding y.`;
      }
    };

    const chunk = () => {
      const t0 = performance.now();
      const deadline = t0 + 12;
      while (performance.now() < deadline) {
        for (let step = 0; step < 25000; step++) {
          if (cur === pz.y && k > 0) { found = true; break; }
          k += 1;
          cur = (cur * pz.g) % pz.p;
          if (cur === pz.y) { found = true; break; }
          if (k >= limit) break;
        }
        if (found || k >= limit) break;
      }
      busyMs += performance.now() - t0;
      if (found || k >= limit) {
        finishBrute(false);
        return;
      }
      const pct = Math.min(100, (k / (pz.p - 1)) * 100);
      bfBarFill.style.width = `${pct.toFixed(2)}%`;
      bfMetric.textContent = `${fmt(k)} steps…`;
      bfDetail.textContent = `Searching… ${pct.toFixed(1)}% of ${fmt(pz.p - 1)} (${busyMs.toFixed(0)} ms).`;
      bfResult.textContent = 'Still searching while BSGS is already done!';
      rafId = requestAnimationFrame(chunk);
    };

    speedup.textContent = 'BSGS finished immediately — brute force is searching…';
    rafId = requestAnimationFrame(chunk);

    stopBtn.onclick = () => finishBrute(true);
  }

  runBtn.addEventListener('click', resetAndSolve);
  randBtn.addEventListener('click', () => {
    const p = Math.round(Number(pIn.value));
    if (Number.isFinite(p) && p >= 5 && p <= MAX_P) {
      xIn.value = String(1 + Number(randomBigIntBelow(BigInt(p - 2))));
    }
    resetAndSolve();
  });
  for (const inp of [pIn, gIn, xIn]) {
    inp.addEventListener('change', resetAndSolve);
  }

  resetAndSolve();
}
