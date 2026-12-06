/**
 * Widget: rsa-factor-break. Interactive "factor n to break RSA" demo.
 * Attacker sees only the public key (n, e) and an intercepted ciphertext c.
 * Clicking "Break this key" runs real factorSmall(n) -> recovers p, q -> phi(n) -> d,
 * decrypts c to expose the hidden message, lets the attacker forge a valid signature,
 * and compares the effort against RSA-250 (classical record) and RSA-2048 vs Shor.
 */
import { rsaKeygen, rsaEncrypt, rsaDecrypt, rsaSign, rsaVerify } from '../lib/rsa.js';
import { factorSmall, modInverse, bitLength } from '../lib/modmath.js';

const STYLE_ID = 'w-rsabrk-style';
const CSS = `
.w-rsabrk { display: grid; gap: .85rem; }
.w-rsabrk .warn-strip {
  font-size: .86rem; font-weight: 650; padding: .45rem .7rem; border-radius: 6px;
  background: var(--c-danger-bg); border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent);
  color: var(--c-danger);
}
.w-rsabrk .presets { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
.w-rsabrk .presets .btn[aria-pressed="true"] {
  background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical);
}
.w-rsabrk .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .8rem; }
.w-rsabrk .card {
  border: 1px solid var(--border); border-radius: 8px; padding: .8rem .9rem; background: var(--bg);
  display: grid; gap: .45rem; align-content: start;
}
.w-rsabrk .card.intercept { border-top: 4px solid var(--c-classical); }
.w-rsabrk .card.attack { border-top: 4px solid var(--c-danger); }
.w-rsabrk .card h4 { margin: 0; font-size: .98rem; }
.w-rsabrk .kv { font-family: var(--font-mono); font-size: .88rem; margin: 0; overflow-wrap: anywhere; }
.w-rsabrk .secret-mask {
  font-family: var(--font-mono); font-size: .92rem; padding: .45rem .65rem; border-radius: 6px;
  background: var(--bg-sunk); border: 1px dashed var(--border); color: var(--fg-muted);
}
.w-rsabrk .secret-mask.cracked {
  background: var(--c-danger-bg); border: 1px solid var(--c-danger); color: var(--c-danger); font-weight: 700;
}
.w-rsabrk .forge-box {
  border-top: 1px dashed var(--border); padding-top: .55rem; margin-top: .25rem;
  display: grid; gap: .45rem;
}
.w-rsabrk .forge-row { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
.w-rsabrk .forge-row input { width: 7.5rem; }
.w-rsabrk .scale-table { margin: 0; font-size: .88rem; }
.w-rsabrk .pill {
  font-family: var(--font-ui); font-size: .72rem; font-weight: 700;
  padding: .08rem .4rem; border-radius: 999px; border: 1px solid currentColor; white-space: nowrap;
}
.w-rsabrk .pill.danger { color: var(--c-danger); background: var(--c-danger-bg); }
.w-rsabrk .pill.classical { color: var(--c-classical); background: var(--c-classical-bg); }
.w-rsabrk .pill.quantum { color: var(--c-quantum); background: var(--c-quantum-bg); }
@media (max-width: 640px) {
  .w-rsabrk .grid { grid-template-columns: 1fr; }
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

const PRESETS = [
  { key: '12', label: '12-bit (n = 3233)', fixed: { p: 61, q: 53, e: 17 }, secretMsg: 65n },
  { key: '24', label: '24-bit toy key', bits: 24 },
  { key: '32', label: '32-bit toy key', bits: 32 },
  { key: '40', label: '40-bit toy key', bits: 40 },
  { key: '44', label: '44-bit toy key', bits: 44 },
];

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wrsabrk${++uid}`;

  const state = {
    presetKey: '12',
    pub: null,          // { n, e, bits }
    ciphertext: 0n,
    hiddenPlaintext: 0n,
    cracked: null,      // { p, q, phi, d, plain, ms, divisors }
  };

  const warn = el('div', { class: 'warn-strip', role: 'note' },
    '⚠ Educational toy RSA cracking demo. Never use these keys for real funds.');

  const presetRow = el('div', { class: 'presets', role: 'group', 'aria-label': 'Target key size' });
  const presetBtns = new Map();
  for (const p of PRESETS) {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(p.key === state.presetKey), text: p.label });
    b.addEventListener('click', () => { state.presetKey = p.key; updatePresetBtns(); makeTarget(); });
    presetRow.append(b);
    presetBtns.set(p.key, b);
  }
  const freshBtn = el('button', { type: 'button', class: 'btn', text: 'New target' });
  freshBtn.addEventListener('click', makeTarget);
  presetRow.append(freshBtn);

  // ---------- Intercepted public data card ----------
  const pubInfo = el('div', { style: 'display:grid;gap:.35rem' });
  const secretBox = el('div', { class: 'secret-mask' });
  const breakBtn = el('button', { type: 'button', class: 'btn primary', text: 'Break this key (factor n)' });
  const leftCard = el('div', { class: 'card intercept' },
    el('h4', { text: '📡 Intercepted on the wire (public only)' }),
    pubInfo,
    secretBox,
    breakBtn);

  // ---------- Attacker recovery card ----------
  const attackSteps = el('div', { style: 'display:grid;gap:.35rem', 'aria-live': 'polite' });
  const forgeIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-fmsg`, value: '999' });
  const forgeBtn = el('button', { type: 'button', class: 'btn', text: 'Forge signature as Alice' });
  const forgeOut = el('p', { class: 'kv' });
  const forgeBox = el('div', { class: 'forge-box', hidden: '' },
    el('strong', { style: 'font-size:.9rem', text: 'Worst part: Eve can now forge signatures too' }),
    el('div', { class: 'forge-row' },
      el('label', { for: `${id}-fmsg`, text: 'Fake message:' }), forgeIn, forgeBtn),
    forgeOut);
  const rightCard = el('div', { class: 'card attack' },
    el('h4', { text: '🔓 Attacker recovery' }),
    attackSteps,
    forgeBox);

  const grid = el('div', { class: 'grid' }, leftCard, rightCard);

  // ---------- Scale-up table ----------
  const scaleTbody = el('tbody');
  const scaleWrap = el('div', { class: 'table-wrap' },
    el('table', { class: 'scale-table' },
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col', text: 'RSA key' }),
        el('th', { scope: 'col', text: 'Trial division' }),
        el('th', { scope: 'col', text: 'Best classical (GNFS)' }),
        el('th', { scope: 'col', text: 'Quantum (Shor)' }))),
      scaleTbody));

  host.append(el('div', { class: 'w-rsabrk' }, warn, presetRow, grid, scaleWrap));

  function updatePresetBtns() {
    for (const [k, b] of presetBtns) b.setAttribute('aria-pressed', String(k === state.presetKey));
  }

  function makeTarget() {
    const preset = PRESETS.find((x) => x.key === state.presetKey) || PRESETS[0];
    const full = preset.fixed ? rsaKeygen(preset.fixed) : rsaKeygen({ bits: preset.bits });
    const msg = preset.secretMsg ?? BigInt(1000 + Math.floor(Math.random() * 8999));
    state.pub = { n: full.n, e: full.e, bits: bitLength(full.n) };
    state.hiddenPlaintext = msg % full.n;
    state.ciphertext = rsaEncrypt(state.hiddenPlaintext, state.pub);
    state.cracked = null;
    forgeIn.value = String(Math.min(999, Number(full.n - 2n)));
    render();
  }

  function crack() {
    const { n, e } = state.pub;
    const t0 = performance.now();
    // Use real library factorSmall(n) (default limit 10,000,000 covers all balanced keys up to 46 bits)
    const factors = factorSmall(n);
    const ms = performance.now() - t0;
    if (factors.length !== 2) {
      attackSteps.replaceChildren(el('p', { class: 'kv', text: `Unexpected factors: ${factors.join(' × ')}` }));
      return;
    }
    const [p, q] = factors;
    const phi = (p - 1n) * (q - 1n);
    const d = modInverse(e, phi);
    const plain = rsaDecrypt(state.ciphertext, { n, d });
    const divisors = Number(p / 2n) + 1;
    state.cracked = { p, q, phi, d, plain, ms, divisors };
    render();
    doForge();
  }

  function doForge() {
    if (!state.cracked) return;
    const raw = forgeIn.value.trim();
    if (!/^\d+$/.test(raw)) {
      forgeOut.textContent = 'Enter a positive integer smaller than n.';
      return;
    }
    const m = BigInt(raw);
    if (m >= state.pub.n) {
      forgeOut.textContent = `Message must be < n (${state.pub.n}).`;
      return;
    }
    const sig = rsaSign(m, { n: state.pub.n, d: state.cracked.d });
    const ok = rsaVerify(m, sig, state.pub);
    forgeOut.textContent = `Forged sig s = ${sig} · rsaVerify(m=${m}, s, pubKey) → ${ok ? '✓ ACCEPTED AS ALICE!' : '✗ failed'}`;
  }

  function render() {
    const { n, e, bits } = state.pub;
    pubInfo.replaceChildren(
      el('p', { class: 'kv', text: `Public modulus n (${bits} bits) = ${n}` }),
      el('p', { class: 'kv', text: `Public exponent e = ${e}` }),
      el('p', { class: 'kv', text: `Intercepted ciphertext c = ${state.ciphertext}` }),
    );

    if (!state.cracked) {
      secretBox.className = 'secret-mask';
      secretBox.textContent = 'Secret plaintext m: [ hidden — attacker does not know d, p, or q ]';
      attackSteps.replaceChildren(
        el('p', { class: 'muted', style: 'margin:0', text: 'Click "Break this key" to run factorSmall(n) in your browser and watch the entire private key unravel.' }),
      );
      forgeBox.hidden = true;
    } else {
      const c = state.cracked;
      secretBox.className = 'secret-mask cracked';
      secretBox.textContent = `✗ EXPOSED plaintext m = ${c.plain} (cracked in ${c.ms < 0.1 ? '< 0.1' : c.ms.toFixed(1)} ms!)`;
      attackSteps.replaceChildren(
        el('p', { class: 'kv', text: `1. factorSmall(n) → p = ${c.p}, q = ${c.q} (~${c.divisors.toLocaleString('en-US')} odd divisors, ${c.ms < 0.1 ? '< 0.1' : c.ms.toFixed(1)} ms)` }),
        el('p', { class: 'kv', text: `2. φ(n) = (p−1)(q−1) = ${c.phi}` }),
        el('p', { class: 'kv', text: `3. d = modInverse(e, φ(n)) = ${c.d}` }),
        el('p', { class: 'kv', text: `4. rsaDecrypt(c, d) → m = ${c.plain} ✓` }),
      );
      forgeBox.hidden = false;
    }

    const thisTime = state.cracked
      ? `${state.cracked.ms < 0.1 ? '< 0.1' : state.cracked.ms.toFixed(1)} ms (just ran!)`
      : 'milliseconds in browser';

    scaleTbody.replaceChildren(
      el('tr', {},
        el('td', { text: `This toy key (${bits} bits)` }),
        el('td', {}, el('span', { class: 'pill danger', text: thisTime })),
        el('td', { text: 'instant' }),
        el('td', { text: 'overkill' })),
      el('tr', {},
        el('td', { text: 'RSA-250 (829 bits)' }),
        el('td', { text: '> 10¹⁰⁰ years (hopeless)' }),
        el('td', {}, el('span', { class: 'pill classical', text: '~2,700 core-years (2020 record)' })),
        el('td', {}, el('span', { class: 'pill quantum', text: 'minutes (fault-tolerant QC)' }))),
      el('tr', {},
        el('td', { text: 'RSA-2048 (standard)' }),
        el('td', { text: 'heat death of universe' }),
        el('td', {}, el('span', { class: 'pill classical', text: 'billions of years (safe classically)' })),
        el('td', {}, el('span', { class: 'pill quantum', text: 'hours–days (Shor, O(n³))' }))),
    );
  }

  breakBtn.addEventListener('click', crack);
  forgeBtn.addEventListener('click', doForge);
  forgeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') doForge(); });

  makeTarget();
}
