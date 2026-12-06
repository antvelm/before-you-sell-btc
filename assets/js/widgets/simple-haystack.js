/**
 * Widget: simple-haystack (the no-math version, part 5).
 *
 * How much does a quantum computer help when there is no pattern to exploit, only a haystack to search?
 * A normal computer needs about N looks for N straws; Grover's algorithm needs about √N
 * (precisely about π/4 · √N, chapter 11). The reader slides the haystack size from a thousand straws
 * up to Bitcoin-sized, and sees both counts in words plus the time at a (generous) billion looks per
 * second for both machines.
 */
import { sayNumber, sayDuration } from '../lib/plain-numbers.js';

const RATE = 1e9;   // looks per second, for both machines (real quantum steps are far slower)
const PRESETS = [
  { label: 'A thousand straws', digits: 3 },
  { label: 'A million', digits: 6 },
  { label: 'A trillion', digits: 12 },
  { label: 'Bitcoin-sized', digits: 78 },
];

const STYLE_ID = 'w-shay-style';
const CSS = `
.w-shay .presets .btn[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
:root[data-theme="dark"] .w-shay .presets .btn[aria-pressed="true"] { color: #1a1205; }
.w-shay .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: .75rem; margin: .8rem 0; }
.w-shay .card { border: 1px solid var(--border); border-radius: 8px; padding: .7rem .85rem; background: var(--bg); }
.w-shay .card.classical { border-top: 4px solid var(--c-classical); }
.w-shay .card.quantum { border-top: 4px solid var(--c-quantum); }
.w-shay .card h4 { margin: 0 0 .3rem; font-size: .95rem; }
.w-shay .card .big { font-size: 1.25rem; font-weight: 700; margin: .1rem 0; }
.w-shay .card p { margin: .2rem 0; font-size: .92rem; }
.w-shay .verdict { font-weight: 650; margin: .3rem 0 0; }
.w-shay input[type="range"] { width: 100%; max-width: 26rem; }
`;

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.append(s);
  }
  const uid = `shay${Math.random().toString(36).slice(2, 8)}`;
  host.classList.add('w-shay');
  host.innerHTML = `
    <div class="controls presets" role="group" aria-label="Haystack size presets">
      ${PRESETS.map((p) => `<button type="button" class="btn" data-digits="${p.digits}">${p.label}</button>`).join('')}
    </div>
    <div class="controls">
      <label for="${uid}-size">Haystack size</label>
      <input type="range" id="${uid}-size" min="3" max="78" step="1" value="6">
      <output for="${uid}-size" data-out="size"></output>
    </div>
    <div class="cards">
      <div class="card classical">
        <h4>🖥️ Normal computer</h4>
        <p class="big" data-out="c-looks"></p>
        <p data-out="c-time"></p>
      </div>
      <div class="card quantum">
        <h4>⚛️ Quantum computer (Grover)</h4>
        <p class="big" data-out="q-looks"></p>
        <p data-out="q-time"></p>
      </div>
    </div>
    <p class="verdict" aria-live="polite"></p>
    <p class="muted">Both machines get a generous billion looks per second. Real quantum computers are much slower per step.</p>`;

  const slider = host.querySelector(`#${uid}-size`);
  const out = (n) => host.querySelector(`[data-out="${n}"]`);
  const presetBtns = [...host.querySelectorAll('[data-digits]')];

  function render() {
    const d = Number(slider.value);
    // Bitcoin-sized means 2^256 (78 digits). Otherwise 10^d straws.
    const N = d === 78 ? 2n ** 256n : 10n ** BigInt(d);
    const root = sqrtBig(N);
    const size = sayNumber(N);
    out('size').textContent = `${d === 78 ? 'Bitcoin-sized: ' : ''}${size}${size.startsWith('a ') ? ' of' : ''} straws`;
    out('c-looks').textContent = looks(N, false);
    out('q-looks').textContent = looks(root, root * root !== N);
    const cTime = Number(N) / RATE;
    const qTime = Number(root) / RATE;
    out('c-time').textContent = `Takes ${sayDuration(cTime)}.`;
    out('q-time').textContent = `Takes ${sayDuration(qTime)}.`;
    const yearSecs = 365.25 * 86400;
    host.querySelector('.verdict').textContent = qTime < 3600
      ? '✅ The quantum computer wins easily. A haystack this small is no place to hide.'
      : qTime < 100 * yearSecs
        ? '⚠️ The quantum computer helps a lot, but it is still a slog.'
        : '🛡️ Still hopeless, even for a quantum computer. This is why Bitcoin\'s fingerprints survive.';
    presetBtns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.digits) === d)));
  }
  slider.addEventListener('input', render);
  presetBtns.forEach((b) => b.addEventListener('click', () => { slider.value = b.dataset.digits; render(); }));
  render();
}

/** Integer square root (Newton's method, starting above the answer), so 78-digit haystacks stay exact. */
function sqrtBig(n) {
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) { x = y; y = (x + n / x) >> 1n; }
  return x;
}

/** "about 1,000 looks", "a 39-digit number of looks". */
function looks(n, approx) {
  const said = sayNumber(n);
  if (said.startsWith('a ')) return `${said} of looks`;
  return `${approx && !said.startsWith('about') ? 'about ' : ''}${said} looks`;
}
