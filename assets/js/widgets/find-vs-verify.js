/**
 * Widget: find-vs-verify. Interactive race between verifying a witness (instant)
 * and finding a solution by brute force (exponential growth).
 * Modes:
 *   - Subset Sum: choose size n (8, 12, 16, 20), verify a candidate subset in O(n)
 *     additions vs. exhaustive subset search over 2^n combinations.
 *   - Integer Factoring: choose bit length (16, 24, 32, 40, 44 bits), verify p * q = N
 *     in 1 multiplication vs. trial division up to sqrt(N).
 */
import { isProbablePrime, randomPrime, bitLength } from '../lib/modmath.js';

const STYLE_ID = 'w-fvv-style';
const CSS = `
.w-fvv { display: grid; gap: .85rem; }
.w-fvv .mode-bar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
.w-fvv .seg { display: inline-flex; flex-wrap: wrap; gap: .35rem; }
.w-fvv .seg button[aria-pressed="true"] {
  background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical);
}
.w-fvv .puzzle-box {
  background: var(--bg-sunk); border: 1px solid var(--border); border-radius: 8px;
  padding: .75rem .9rem;
}
.w-fvv .puzzle-label { font-size: .82rem; text-transform: uppercase; letter-spacing: .06em; color: var(--fg-muted); margin: 0 0 .35rem; font-weight: 700; }
.w-fvv .puzzle-main { font-family: var(--font-mono); font-size: 1rem; margin: 0; overflow-wrap: anywhere; }
.w-fvv .chips { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .5rem; }
.w-fvv .chip {
  font-family: var(--font-mono); font-size: .86rem; padding: .2rem .5rem; border-radius: 6px;
  border: 1px solid var(--border); background: var(--bg-elev); color: var(--fg);
  min-height: 2.75rem; min-width: 2.75rem; cursor: pointer; font-weight: 600;
}
.w-fvv .chip[aria-pressed="true"] {
  background: var(--c-pq-bg); border: 2px solid var(--c-pq); color: var(--c-pq);
}
.w-fvv .chip.found {
  background: var(--c-danger-bg); border: 2px dashed var(--c-danger); color: var(--c-danger);
}
.w-fvv .arena {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .85rem;
}
.w-fvv .lane {
  border: 1px solid var(--border); border-radius: 8px; padding: .85rem;
  background: var(--bg); display: flex; flex-direction: column; gap: .55rem;
}
.w-fvv .lane.verify { border-top: 4px solid var(--c-pq); }
.w-fvv .lane.find { border-top: 4px solid var(--c-danger); }
.w-fvv .lane h4 { margin: 0; font-size: 1rem; display: flex; align-items: center; gap: .4rem; flex-wrap: wrap; }
.w-fvv .badge {
  font-size: .74rem; font-weight: 700; padding: .1rem .45rem; border-radius: 999px;
  border: 1px solid currentColor;
}
.w-fvv .badge.pq { color: var(--c-pq); background: var(--c-pq-bg); }
.w-fvv .badge.danger { color: var(--c-danger); background: var(--c-danger-bg); }
.w-fvv .badge.classical { color: var(--c-classical); background: var(--c-classical-bg); }
.w-fvv .stat-grid {
  display: grid; grid-template-columns: auto 1fr; gap: .2rem .6rem; margin: 0; font-size: .9rem;
}
.w-fvv .stat-grid dt { color: var(--fg-muted); }
.w-fvv .stat-grid dd { margin: 0; font-family: var(--font-mono); font-weight: 600; overflow-wrap: anywhere; }
.w-fvv .bar-wrap { height: 10px; border-radius: 5px; background: var(--bg-sunk); overflow: hidden; border: 1px solid var(--border); }
.w-fvv .bar-fill { height: 100%; width: 0%; background: var(--c-danger); }
.w-fvv .bar-fill.done { background: var(--c-classical); }
.w-fvv .verdict {
  font-family: var(--font-mono); font-size: .9rem; padding: .45rem .65rem; border-radius: 6px;
  border: 1px solid var(--border); background: var(--bg-sunk); overflow-wrap: anywhere;
}
.w-fvv .verdict.ok { border-color: var(--c-pq); background: var(--c-pq-bg); color: var(--c-pq); font-weight: 700; }
.w-fvv .verdict.bad { border-color: var(--c-danger); background: var(--c-danger-bg); color: var(--c-danger); font-weight: 700; }
.w-fvv .factor-inputs { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
.w-fvv .factor-inputs input { width: 8.5rem; }
@media (max-width: 640px) {
  .w-fvv .arena { grid-template-columns: 1fr; }
}
`;

let uid = 0;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

function fmtInt(n) {
  return typeof n === 'bigint' ? n.toLocaleString('en-US') : Math.round(n).toLocaleString('en-US');
}

function makeSubsetPuzzle(n) {
  // Pick distinct positive integers and a hidden witness subset in the upper half of search space
  // so brute force has to work visibly.
  const nums = [];
  const used = new Set();
  const maxVal = n * 45 + 50;
  while (nums.length < n) {
    const v = 7 + Math.floor(Math.random() * maxVal);
    if (!used.has(v)) { used.add(v); nums.push(v); }
  }
  nums.sort((a, b) => a - b);
  // Build a witness mask that includes the last element (high bit set => >50% into binary search)
  let mask = 1 << (n - 1);
  const picks = Math.max(3, Math.floor(n / 3));
  let chosen = 1;
  while (chosen < picks) {
    const idx = Math.floor(Math.random() * (n - 1));
    if (!(mask & (1 << idx))) {
      mask |= (1 << idx);
      chosen++;
    }
  }
  let target = 0;
  for (let i = 0; i < n; i++) if (mask & (1 << i)) target += nums[i];
  return { nums, target, trueMask: mask };
}

function makeFactorPuzzle(bits) {
  const half = Math.floor(bits / 2);
  let p = randomPrime(half);
  let q = randomPrime(bits - half);
  while (p === q) q = randomPrime(bits - half);
  if (p > q) [p, q] = [q, p];
  return { p, q, n: p * q, bits: bitLength(p * q) };
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wfvv${++uid}`;

  const state = {
    mode: 'subset',          // 'subset' | 'factor'
    subsetN: 14,
    factorBits: 32,
    puzzle: null,
    userMask: 0,
    factorP: '',
    factorQ: '',
    finder: { running: false, raf: 0, tried: 0, found: null, startMs: 0, elapsedMs: 0, totalSpace: 0, cursor: 0n },
  };

  // ---------- top controls ----------
  const subsetModeBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', text: 'Subset Sum' });
  const factorModeBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Integer Factoring' });
  const sizeWrap = el('div', { class: 'seg', role: 'group', 'aria-label': 'Problem size' });
  const newBtn = el('button', { type: 'button', class: 'btn', text: 'New puzzle' });

  const topBar = el('div', { class: 'mode-bar' },
    el('div', { class: 'seg', role: 'group', 'aria-label': 'Problem type' }, subsetModeBtn, factorModeBtn),
    sizeWrap,
    newBtn);

  // ---------- puzzle display ----------
  const puzzleLabel = el('p', { class: 'puzzle-label' });
  const puzzleMain = el('p', { class: 'puzzle-main' });
  const chipsWrap = el('div', { class: 'chips' });
  const puzzleBox = el('div', { class: 'puzzle-box' }, puzzleLabel, puzzleMain, chipsWrap);

  // ---------- verifier lane ----------
  const vHead = el('h4', {}, 'Verifier', el('span', { class: 'badge pq', text: 'FAST · O(n)' }));
  const vHint = el('p', { class: 'muted', style: 'margin:0' });
  const vExtra = el('div');
  const vLoadBtn = el('button', { type: 'button', class: 'btn', text: 'Load valid witness' });
  const vTamperBtn = el('button', { type: 'button', class: 'btn', text: 'Tamper witness' });
  const vCheckBtn = el('button', { type: 'button', class: 'btn primary', text: 'Verify witness' });
  const vBtns = el('div', { class: 'controls', style: 'margin:0' }, vCheckBtn, vLoadBtn, vTamperBtn);
  const vVerdict = el('div', { class: 'verdict', 'aria-live': 'polite' });
  const vStepsDd = el('dd', { text: '—' });
  const vTimeDd = el('dd', { text: '—' });
  const vStats = el('dl', { class: 'stat-grid' },
    el('dt', { text: 'Work done' }), vStepsDd,
    el('dt', { text: 'Time' }), vTimeDd);
  const verifyLane = el('div', { class: 'lane verify' }, vHead, vHint, vExtra, vBtns, vVerdict, vStats);

  // ---------- finder lane ----------
  const fHead = el('h4', {}, 'Finder (brute force)', el('span', { class: 'badge danger', text: 'EXPONENTIAL' }));
  const fHint = el('p', { class: 'muted', style: 'margin:0', text: 'Does NOT see the witness — must search blindly.' });
  const fRunBtn = el('button', { type: 'button', class: 'btn primary', text: 'Start brute-force search' });
  const fStopBtn = el('button', { type: 'button', class: 'btn', text: 'Stop' });
  fStopBtn.disabled = true;
  const fBtns = el('div', { class: 'controls', style: 'margin:0' }, fRunBtn, fStopBtn);
  const fBarFill = el('div', { class: 'bar-fill' });
  const fBar = el('div', { class: 'bar-wrap', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Brute-force search progress' }, fBarFill);
  const fVerdict = el('div', { class: 'verdict', 'aria-live': 'polite' });
  const fTriedDd = el('dd', { text: '0' });
  const fSpaceDd = el('dd', { text: '—' });
  const fTimeDd = el('dd', { text: '—' });
  const fStats = el('dl', { class: 'stat-grid' },
    el('dt', { text: 'Candidates tried' }), fTriedDd,
    el('dt', { text: 'Search space' }), fSpaceDd,
    el('dt', { text: 'Elapsed' }), fTimeDd);
  const findLane = el('div', { class: 'lane find' }, fHead, fHint, fBtns, fBar, fVerdict, fStats);

  const arena = el('div', { class: 'arena' }, verifyLane, findLane);
  const summary = el('p', { class: 'readout', 'aria-live': 'polite', style: 'margin:0' });

  host.append(el('div', { class: 'w-fvv' }, topBar, puzzleBox, arena, summary));

  // ---------- helpers ----------
  function stopFinder() {
    if (state.finder.raf) cancelAnimationFrame(state.finder.raf);
    state.finder.raf = 0;
    state.finder.running = false;
    fStopBtn.disabled = true;
    fRunBtn.disabled = false;
  }

  function renderSizeButtons() {
    sizeWrap.replaceChildren();
    const choices = state.mode === 'subset'
      ? [
          { val: 8, label: 'n = 8 (256)' },
          { val: 12, label: 'n = 12 (4K)' },
          { val: 16, label: 'n = 16 (65K)' },
          { val: 20, label: 'n = 20 (1M)' },
        ]
      : [
          { val: 16, label: '16-bit' },
          { val: 24, label: '24-bit' },
          { val: 32, label: '32-bit' },
          { val: 40, label: '40-bit' },
          { val: 44, label: '44-bit' },
        ];
    const current = state.mode === 'subset' ? state.subsetN : state.factorBits;
    for (const c of choices) {
      const b = el('button', {
        type: 'button',
        class: 'btn',
        'aria-pressed': String(c.val === current),
        text: c.label,
      });
      b.addEventListener('click', () => {
        if (state.mode === 'subset') state.subsetN = c.val;
        else state.factorBits = c.val;
        renderSizeButtons();
        buildPuzzle();
      });
      sizeWrap.append(b);
    }
  }

  function buildPuzzle() {
    stopFinder();
    if (state.mode === 'subset') {
      state.puzzle = makeSubsetPuzzle(state.subsetN);
      state.userMask = state.puzzle.trueMask;
      state.finder.totalSpace = 1 << state.subsetN;
    } else {
      state.puzzle = makeFactorPuzzle(state.factorBits);
      state.factorP = String(state.puzzle.p);
      state.factorQ = String(state.puzzle.q);
      // Odd divisors up to sqrt(N)
      const rootApprox = Math.ceil(Math.sqrt(Number(state.puzzle.n)));
      state.finder.totalSpace = Math.max(1, Math.ceil(rootApprox / 2));
    }
    state.finder.tried = 0;
    state.finder.found = null;
    state.finder.elapsedMs = 0;
    state.finder.cursor = state.mode === 'subset' ? 1n : 2n;
    renderPuzzle();
    resetFinderUI();
    runVerify();
  }

  function renderPuzzle() {
    chipsWrap.replaceChildren();
    vExtra.replaceChildren();
    if (state.mode === 'subset') {
      const { nums, target } = state.puzzle;
      puzzleLabel.textContent = `Subset Sum puzzle · ${nums.length} numbers`;
      puzzleMain.textContent = `Target sum = ${fmtInt(target)}. Click numbers below to toggle your candidate witness:`;
      vHint.textContent = 'Add the selected numbers and check whether they equal the target.';
      nums.forEach((num, idx) => {
        const on = Boolean(state.userMask & (1 << idx));
        const chip = el('button', {
          type: 'button',
          class: 'chip',
          'aria-pressed': String(on),
          text: String(num),
        });
        chip.addEventListener('click', () => {
          state.userMask ^= (1 << idx);
          chip.setAttribute('aria-pressed', String(Boolean(state.userMask & (1 << idx))));
          runVerify();
        });
        chipsWrap.append(chip);
      });
    } else {
      const { n, bits } = state.puzzle;
      puzzleLabel.textContent = `Integer Factoring puzzle · ${bits}-bit semiprime`;
      puzzleMain.textContent = `N = ${fmtInt(n)}  (find two primes p, q > 1 with p × q = N)`;
      vHint.textContent = 'Multiply candidate p × q once and check whether it equals N.';
      const pIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-p`, value: state.factorP, 'aria-label': 'Candidate factor p' });
      const qIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-q`, value: state.factorQ, 'aria-label': 'Candidate factor q' });
      pIn.addEventListener('input', () => { state.factorP = pIn.value.trim(); });
      qIn.addEventListener('input', () => { state.factorQ = qIn.value.trim(); });
      for (const inp of [pIn, qIn]) {
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') runVerify(); });
      }
      vExtra.append(el('div', { class: 'factor-inputs' },
        el('label', { for: `${id}-p` }, 'p =', pIn),
        el('label', { for: `${id}-q` }, 'q =', qIn)));
    }
    fSpaceDd.textContent = state.mode === 'subset'
      ? `2^${state.subsetN} = ${fmtInt(state.finder.totalSpace)} subsets`
      : `~${fmtInt(state.finder.totalSpace)} odd divisors up to √N`;
  }

  function resetFinderUI() {
    fTriedDd.textContent = '0';
    fTimeDd.textContent = '—';
    fBarFill.style.width = '0%';
    fBarFill.classList.remove('done');
    fBar.setAttribute('aria-valuenow', '0');
    fVerdict.className = 'verdict';
    fVerdict.textContent = 'Ready. Press "Start brute-force search" to hunt without the witness.';
    updateSummary();
  }

  function runVerify() {
    const t0 = performance.now();
    if (state.mode === 'subset') {
      const { nums, target } = state.puzzle;
      const picked = [];
      let sum = 0;
      for (let i = 0; i < nums.length; i++) {
        if (state.userMask & (1 << i)) { picked.push(nums[i]); sum += nums[i]; }
      }
      const dt = performance.now() - t0;
      const ok = sum === target && picked.length > 0;
      vStepsDd.textContent = `${Math.max(1, picked.length)} addition${picked.length === 1 ? '' : 's'}`;
      vTimeDd.textContent = dt < 0.1 ? '< 0.1 ms' : `${dt.toFixed(2)} ms`;
      vVerdict.className = `verdict ${ok ? 'ok' : 'bad'}`;
      vVerdict.textContent = ok
        ? `✓ Valid witness: ${picked.join(' + ')} = ${fmtInt(target)}`
        : `✗ Rejected: selected sum is ${fmtInt(sum)} (need ${fmtInt(target)})`;
    } else {
      const { n } = state.puzzle;
      let ok = false;
      let msg = '';
      if (!/^\d+$/.test(state.factorP) || !/^\d+$/.test(state.factorQ)) {
        msg = '✗ Enter positive whole numbers for p and q.';
      } else {
        const p = BigInt(state.factorP);
        const q = BigInt(state.factorQ);
        const prod = p * q;
        if (p <= 1n || q <= 1n) {
          msg = '✗ Trivial factor (1 × N does not count!).';
        } else if (prod !== n) {
          msg = `✗ Rejected: ${fmtInt(p)} × ${fmtInt(q)} = ${fmtInt(prod)} ≠ ${fmtInt(n)}`;
        } else if (!isProbablePrime(p) || !isProbablePrime(q)) {
          msg = `✗ Product matches N, but p and q must both be prime.`;
        } else {
          ok = true;
          msg = `✓ Valid witness: ${fmtInt(p)} × ${fmtInt(q)} = ${fmtInt(n)}`;
        }
      }
      const dt = performance.now() - t0;
      vStepsDd.textContent = '1 multiplication';
      vTimeDd.textContent = dt < 0.1 ? '< 0.1 ms' : `${dt.toFixed(2)} ms`;
      vVerdict.className = `verdict ${ok ? 'ok' : 'bad'}`;
      vVerdict.textContent = msg;
    }
    updateSummary();
  }

  function updateSummary() {
    if (state.finder.found !== null) {
      const ratio = Math.max(1, Math.round(state.finder.tried / (state.mode === 'subset' ? state.subsetN : 1)));
      summary.textContent = state.mode === 'subset'
        ? `Gap on this n = ${state.subsetN} puzzle: verifying took ${state.subsetN} additions (< 0.1 ms); blind search checked ${fmtInt(state.finder.tried)} subsets (${state.finder.elapsedMs.toFixed(0)} ms) — ~${fmtInt(ratio)}× more work. At n = 256, 2^256 subsets is unreachable.`
        : `Gap on this ${state.puzzle.bits}-bit semiprime: verifying took 1 multiplication (< 0.1 ms); trial division tested ${fmtInt(state.finder.tried)} divisors (${state.finder.elapsedMs.toFixed(0)} ms). Every +2 bits doubles trial division.`;
    } else if (state.finder.running) {
      summary.textContent = `Brute force is still grinding (${fmtInt(state.finder.tried)} checked so far) while the verifier finished in < 0.1 ms.`;
    } else {
      summary.textContent = state.mode === 'subset'
        ? `Verifier checks any subset in ≤ ${state.subsetN} additions. Brute force may have to inspect up to 2^${state.subsetN} = ${fmtInt(1 << state.subsetN)} subsets.`
        : `Verifier checks p × q = N in 1 multiplication. Trial division searches up to √N ≈ ${fmtInt(state.finder.totalSpace)} odd divisors.`;
    }
  }

  function finishFinder(foundText, foundMask = null) {
    stopFinder();
    state.finder.elapsedMs = performance.now() - state.finder.startMs;
    state.finder.found = foundText;
    const pct = Math.min(100, Math.round((state.finder.tried / state.finder.totalSpace) * 100));
    fTriedDd.textContent = fmtInt(state.finder.tried);
    fTimeDd.textContent = `${state.finder.elapsedMs.toFixed(1)} ms`;
    fBarFill.style.width = `${Math.max(4, pct)}%`;
    fBarFill.classList.add('done');
    fBar.setAttribute('aria-valuenow', String(pct));
    fVerdict.className = 'verdict ok';
    fVerdict.textContent = foundText;
    if (foundMask !== null && state.mode === 'subset') {
      [...chipsWrap.children].forEach((ch, idx) => {
        ch.classList.toggle('found', Boolean(foundMask & (1 << idx)));
      });
    }
    updateSummary();
  }

  function startFinder() {
    stopFinder();
    state.finder.running = true;
    state.finder.tried = 0;
    state.finder.found = null;
    state.finder.startMs = performance.now();
    state.finder.cursor = state.mode === 'subset' ? 1n : 2n;
    fRunBtn.disabled = true;
    fStopBtn.disabled = false;
    fBarFill.classList.remove('done');
    fVerdict.className = 'verdict';
    fVerdict.textContent = 'Searching blindly…';
    if (state.mode === 'subset') {
      [...chipsWrap.children].forEach((ch) => ch.classList.remove('found'));
    }

    const reduced = reduceMotion();

    const stepSubset = () => {
      if (!state.finder.running) return;
      const { nums, target } = state.puzzle;
      const total = 1 << nums.length;
      const batch = reduced ? 65536 : (nums.length <= 12 ? 120 : nums.length <= 16 ? 1800 : 12000);
      let m = Number(state.finder.cursor);
      const end = Math.min(total, m + batch);
      for (; m < end; m++) {
        state.finder.tried++;
        let sum = 0;
        for (let i = 0; i < nums.length; i++) if (m & (1 << i)) sum += nums[i];
        if (sum === target) {
          const picked = [];
          for (let i = 0; i < nums.length; i++) if (m & (1 << i)) picked.push(nums[i]);
          finishFinder(`✓ Found after ${fmtInt(state.finder.tried)} subsets: ${picked.join(' + ')}`, m);
          return;
        }
      }
      state.finder.cursor = BigInt(m);
      const pct = Math.min(100, Math.round((state.finder.tried / total) * 100));
      fTriedDd.textContent = fmtInt(state.finder.tried);
      fTimeDd.textContent = `${(performance.now() - state.finder.startMs).toFixed(0)} ms`;
      fBarFill.style.width = `${pct}%`;
      fBar.setAttribute('aria-valuenow', String(pct));
      updateSummary();
      if (m < total) state.finder.raf = requestAnimationFrame(stepSubset);
      else finishFinder('Search exhausted.');
    };

    const stepFactor = () => {
      if (!state.finder.running) return;
      const { n } = state.puzzle;
      const batch = reduced ? 250000 : (state.factorBits <= 24 ? 150 : state.factorBits <= 32 ? 4000 : 45000);
      let d = state.finder.cursor;
      for (let i = 0; i < batch; i++) {
        if (d * d > n) {
          finishFinder(`No non-trivial factor found (N is prime).`);
          return;
        }
        state.finder.tried++;
        if (n % d === 0n) {
          const q = n / d;
          finishFinder(`✓ Factored after ${fmtInt(state.finder.tried)} divisors: ${fmtInt(d)} × ${fmtInt(q)}`);
          return;
        }
        d += d === 2n ? 1n : 2n;
      }
      state.finder.cursor = d;
      const pct = Math.min(99, Math.round((state.finder.tried / state.finder.totalSpace) * 100));
      fTriedDd.textContent = fmtInt(state.finder.tried);
      fTimeDd.textContent = `${(performance.now() - state.finder.startMs).toFixed(0)} ms`;
      fBarFill.style.width = `${pct}%`;
      fBar.setAttribute('aria-valuenow', String(pct));
      updateSummary();
      state.finder.raf = requestAnimationFrame(stepFactor);
    };

    state.finder.raf = requestAnimationFrame(state.mode === 'subset' ? stepSubset : stepFactor);
  }

  // ---------- events ----------
  subsetModeBtn.addEventListener('click', () => {
    if (state.mode === 'subset') return;
    state.mode = 'subset';
    subsetModeBtn.setAttribute('aria-pressed', 'true');
    factorModeBtn.setAttribute('aria-pressed', 'false');
    renderSizeButtons();
    buildPuzzle();
  });
  factorModeBtn.addEventListener('click', () => {
    if (state.mode === 'factor') return;
    state.mode = 'factor';
    subsetModeBtn.setAttribute('aria-pressed', 'false');
    factorModeBtn.setAttribute('aria-pressed', 'true');
    renderSizeButtons();
    buildPuzzle();
  });
  newBtn.addEventListener('click', buildPuzzle);
  vCheckBtn.addEventListener('click', runVerify);
  vLoadBtn.addEventListener('click', () => {
    if (state.mode === 'subset') {
      state.userMask = state.puzzle.trueMask;
      renderPuzzle();
    } else {
      state.factorP = String(state.puzzle.p);
      state.factorQ = String(state.puzzle.q);
      renderPuzzle();
    }
    runVerify();
  });
  vTamperBtn.addEventListener('click', () => {
    if (state.mode === 'subset') {
      state.userMask ^= 1; // flip first element
      renderPuzzle();
    } else {
      state.factorP = String(state.puzzle.p + 2n);
      state.factorQ = String(state.puzzle.q);
      renderPuzzle();
    }
    runVerify();
  });
  fRunBtn.addEventListener('click', startFinder);
  fStopBtn.addEventListener('click', () => {
    stopFinder();
    fVerdict.textContent = `Stopped at ${fmtInt(state.finder.tried)} candidates checked.`;
    updateSummary();
  });

  renderSizeButtons();
  buildPuzzle();
}
