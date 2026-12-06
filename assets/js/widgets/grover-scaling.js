/**
 * Widget: grover-scaling. Interactive N vs √N security-bit explorer (b = 32..256 bits).
 * Compares classical brute force (2^b) against Grover's algorithm (≈ π/4 · 2^(b/2)), with presets
 * for AES-128, HASH160 preimage, AES-256, and SHA-256 preimage, showing why doubling bit-length
 * completely defeats Grover's quadratic speedup.
 */
import { optimalGroverIterations } from '../lib/quantum.js';

const STYLE_ID = 'w-gscale-style';
const CSS = `
.w-gscale .presets .btn { font-size: .88rem; font-weight: 550; }
.w-gscale .presets .btn[aria-pressed="true"] {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
:root[data-theme="dark"] .w-gscale .presets .btn[aria-pressed="true"] { color: #1a1205; }
.w-gscale .compare-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: .75rem;
  margin: .85rem 0;
}
.w-gscale .card {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
}
.w-gscale .card.classical { border-top: 4px solid var(--c-classical); }
.w-gscale .card.quantum { border-top: 4px solid var(--c-quantum); }
.w-gscale .card h4 { margin: 0 0 .35rem; font-size: .95rem; }
.w-gscale .big { font-family: var(--font-mono); font-size: clamp(1.2rem, 4vw, 1.55rem); font-weight: 700; margin: .15rem 0 .35rem; }
.w-gscale .card p { margin: .25rem 0; font-size: .9rem; color: var(--fg-muted); }
.w-gscale .bars-wrap {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
  margin-bottom: .75rem;
}
.w-gscale .bar-row { margin: .55rem 0; }
.w-gscale .bar-meta { display: flex; justify-content: space-between; gap: .5rem; font-size: .88rem; margin-bottom: .25rem; }
.w-gscale .track {
  position: relative;
  height: 1.25rem;
  border-radius: 6px;
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  overflow: hidden;
}
.w-gscale .fill { height: 100%; border-radius: 5px; }
.w-gscale .fill.classical { background: var(--c-classical); }
.w-gscale .fill.quantum { background: var(--c-quantum); }
.w-gscale .fill.danger { background: var(--c-danger); }
.w-gscale .thresh {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--fg);
  opacity: .55;
}
.w-gscale .scale-ticks {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: .75rem;
  color: var(--fg-muted);
  margin-top: .35rem;
}
.w-gscale .verdict {
  padding: .65rem .85rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  font-size: .94rem;
  margin-top: .65rem;
}
.w-gscale .verdict.safe { background: var(--c-pq-bg); border-color: var(--c-pq); }
.w-gscale .verdict.caution { background: color-mix(in srgb, var(--accent) 12%, var(--bg-elev)); border-color: var(--accent); }
.w-gscale .verdict.broken { background: var(--c-danger-bg); border-color: var(--c-danger); }
.w-gscale .counter-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .5rem .85rem;
  margin-top: .7rem;
  padding: .6rem .85rem;
  border-radius: 8px;
  background: var(--bg-sunk);
  font-size: .9rem;
}
`;

let uid = 0;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

/** Format 2^exp as approximate decimal scientific notation without overflowing Float64. */
function pow2Sci(exp) {
  if (exp <= 20) return Math.round(2 ** exp).toLocaleString('en-US');
  const log10 = exp * Math.LOG10E * Math.LN2;
  const e = Math.floor(log10);
  const m = 10 ** (log10 - e);
  return `${m.toFixed(1)} × 10^${e}`;
}

/** Format time for 2^exp operations at 10^9 ops/sec (1 GHz). */
function timeAt1GHz(exp) {
  const log10Sec = exp * Math.log10(2) - 9;
  if (log10Sec < -3) return `${(10 ** (log10Sec + 6)).toFixed(0)} microseconds`;
  if (log10Sec < 0) return `${(10 ** (log10Sec + 3)).toFixed(1)} milliseconds`;
  if (log10Sec < 2) return `${(10 ** log10Sec).toFixed(1)} seconds`;
  if (log10Sec < 4) return `${(10 ** log10Sec / 60).toFixed(1)} minutes`;
  if (log10Sec < 5.5) return `${(10 ** log10Sec / 3600).toFixed(1)} hours`;
  const log10Yr = log10Sec - Math.log10(31_557_600);
  if (log10Yr < 0) return `${(10 ** log10Sec / 86400).toFixed(1)} days`;
  if (log10Yr < 6) return `${Math.round(10 ** log10Yr).toLocaleString('en-US')} years`;
  const e = Math.floor(log10Yr);
  const m = 10 ** (log10Yr - e);
  const univExp = e - 10;
  const univNote = univExp >= 2 ? ` (~10^${univExp}× universe age)` : '';
  return `${m.toFixed(1)} × 10^${e} years${univNote}`;
}

const PRESETS = [
  { id: 'weak64', label: '64-bit toy key', bits: 64, note: 'Already weak classically; Grover collapses 2⁶⁴ to 2³² (~4 billion steps) — seconds on a fast machine.' },
  { id: 'aes128', label: 'AES-128', bits: 128, note: 'Grover halves AES-128 from 128 bits to 64 bits of security (~1.8 × 10¹⁹ steps) — uncomfortable, which is why NIST prefers AES-256.' },
  { id: 'hash160', label: 'HASH160 preimage', bits: 160, note: 'Bitcoin P2PKH/P2WPKH addresses hash public keys to 160 bits. Grover cuts preimage search to 2⁸⁰ sequential quantum steps (~1.2 × 10²⁴): still astronomical.' },
  { id: 'aes256', label: 'AES-256', bits: 256, note: 'Doubling the key from 128 to 256 bits pushes Grover up to 2¹²⁸ sequential steps — right back to full 128-bit post-quantum security.' },
  { id: 'sha256', label: 'SHA-256 preimage', bits: 256, note: 'Bitcoin block hashes, Merkle trees and txids use SHA-256. Grover leaves 2¹²⁸ sequential quantum evaluations (~3.4 × 10³⁸): completely out of reach.' },
];

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wgscale${++uid}`;

  let bits = Number(opts.bits) || 256;
  let activePreset = 'sha256';

  const slider = el('input', { type: 'range', id: `${id}-bits`, min: 32, max: 256, step: 4, value: bits });
  const bitsOut = el('output', { for: `${id}-bits`, class: 'mono', text: `${bits} bits` });

  const presetBtns = PRESETS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(p.id === activePreset), text: p.label });
    b.addEventListener('click', () => {
      bits = p.bits;
      activePreset = p.id;
      slider.value = String(bits);
      render();
    });
    return b;
  });

  const doubleBtn = el('button', { type: 'button', class: 'btn', text: 'Double key bits (defeat Grover)' });

  const row1 = el('div', { class: 'controls' },
    el('label', { for: `${id}-bits` }, 'Key / hash length b', slider, bitsOut));
  const row2 = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Cryptographic presets' },
    el('span', { text: 'Presets:' }), ...presetBtns);

  // Cards
  const clsBig = el('div', { class: 'big' });
  const clsDec = el('p');
  const clsTime = el('p');
  const qBig = el('div', { class: 'big' });
  const qDec = el('p');
  const qTime = el('p');

  const compareGrid = el('div', { class: 'compare-grid' },
    el('div', { class: 'card classical' },
      el('h4', { text: 'Classical brute force (N = 2ᵇ)' }), clsBig, clsDec, clsTime),
    el('div', { class: 'card quantum' },
      el('h4', { text: 'Grover quantum search (≈ π/4 · √N)' }), qBig, qDec, qTime));

  // Security-bit bars (log2 scale, 0..256 bits)
  const clsBarTxt = el('span', { class: 'mono' });
  const qBarTxt = el('span', { class: 'mono' });
  const clsFill = el('div', { class: 'fill classical' });
  const qFill = el('div', { class: 'fill quantum' });

  const makeTrack = (fill) => el('div', { class: 'track' },
    fill,
    el('div', { class: 'thresh', style: 'left:50%', title: '128-bit gold-standard security threshold' }));

  const barsWrap = el('div', { class: 'bars-wrap' },
    el('div', { class: 'bar-row' },
      el('div', { class: 'bar-meta' }, el('strong', { text: 'Classical security bits' }), clsBarTxt),
      makeTrack(clsFill)),
    el('div', { class: 'bar-row' },
      el('div', { class: 'bar-meta' }, el('strong', { text: 'Post-quantum security bits (after Grover)' }), qBarTxt),
      makeTrack(qFill)),
    el('div', { class: 'scale-ticks' },
      el('span', { text: '0 bits' }),
      el('span', { text: '64 bits (risky)' }),
      el('span', { text: '128 bits (safe line ↑)' }),
      el('span', { text: '192 bits' }),
      el('span', { text: '256 bits' })));

  const verdict = el('div', { class: 'verdict', 'aria-live': 'polite' });
  const counterMsg = el('span');
  const counterBox = el('div', { class: 'counter-box' }, counterMsg, doubleBtn);

  // Small concrete sanity check using real optimalGroverIterations from quantum.js
  const tinyN = 2 ** 16;
  const tinyOpt = optimalGroverIterations(tinyN, 1);
  const footNote = el('p', {
    class: 'muted',
    text: `Sanity check with real simulator formula: for b = 16 bits (N = 65,536), optimalGroverIterations(65536) = ${tinyOpt} steps ≈ (π/4)·2⁸ = 201.`,
  });

  host.append(el('div', { class: 'w-gscale' }, row1, row2, compareGrid, barsWrap, verdict, counterBox, footNote));

  function render() {
    const qBits = bits / 2;
    bitsOut.textContent = `${bits} bits`;
    presetBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(PRESETS[i].id === activePreset)));

    clsBig.textContent = `2^${bits} steps`;
    clsDec.textContent = `≈ ${pow2Sci(bits)} checks`;
    clsTime.textContent = `At 10⁹/s: ${timeAt1GHz(bits)}`;

    qBig.textContent = `≈ 0.79 × 2^${qBits} steps`;
    qDec.textContent = `≈ ${pow2Sci(qBits - 0.348)} sequential oracle calls`;
    qTime.textContent = `At 10⁹ quantum evals/s: ${timeAt1GHz(qBits - 0.348)}`;

    clsBarTxt.textContent = `${bits} bits`;
    qBarTxt.textContent = `${qBits} bits`;
    clsFill.style.width = `${(bits / 256) * 100}%`;
    qFill.style.width = `${(qBits / 256) * 100}%`;
    qFill.className = `fill ${qBits < 64 ? 'danger' : 'quantum'}`;

    const preset = PRESETS.find((p) => p.id === activePreset);
    let cls = 'safe';
    let badge = '✓ Safe against Grover';
    let summary = `${qBits} bits of post-quantum security is astronomically unreachable, even at a billion sequential quantum evaluations per second.`;
    if (qBits < 64) {
      cls = 'broken';
      badge = '✗ Broken by Grover';
      summary = `Only ${qBits} bits left after Grover! At 2^${qBits} steps, a fast quantum machine could feasibly brute-force this.`;
    } else if (qBits < 80) {
      cls = 'caution';
      badge = '⚠ Thin margin under Grover';
      summary = `${qBits} bits left: very expensive today, but uncomfortably close to state-level budgets. Cryptographers double the key size to restore 128-bit security.`;
    }

    verdict.className = `verdict ${cls}`;
    verdict.replaceChildren(
      el('strong', { text: `${badge}: ` }),
      document.createTextNode(preset ? preset.note : summary));

    if (bits <= 128) {
      doubleBtn.disabled = false;
      doubleBtn.textContent = `Double ${bits} → ${bits * 2} bits`;
      counterMsg.textContent = `Countermeasure: double the bit length from ${bits} to ${bits * 2} bits, and Grover's work jumps to 2^${bits} — completely cancelling the quantum speedup!`;
    } else {
      doubleBtn.disabled = true;
      doubleBtn.textContent = `Already ≥ 128-bit quantum security`;
      counterMsg.textContent = `At ${bits} bits, Grover still faces 2^${qBits} sequential steps — doubling was already done when designers chose 256-bit hashes and keys.`;
    }
  }

  slider.addEventListener('input', () => {
    bits = Number(slider.value);
    activePreset = '';
    render();
  });

  doubleBtn.addEventListener('click', () => {
    bits = Math.min(256, bits * 2);
    activePreset = bits === 256 ? 'aes256' : '';
    slider.value = String(bits);
    render();
  });

  render();
}
