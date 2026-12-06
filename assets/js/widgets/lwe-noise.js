/**
 * Widget: lwe-noise. Interactive toy Learning With Errors (LWE) encryption & noise-budget lab
 * using lib/lattice.js (lweKeygen, lweEncrypt, lweDecrypt, lweNoise, lweSolveNoiseless, noiseBudget).
 * Encrypts a bit 0 or 1, lets the reader inject extra noise to cross q/4 and watch decryption fail,
 * and contrasts Gaussian elimination with real noise vs. 0 noise.
 * TOY PARAMETERS ONLY — displays "Never use these keys for real funds."
 */
import {
  DEFAULT_LWE_PARAMS,
  lweDecrypt,
  lweEncrypt,
  lweKeygen,
  lweNoise,
  lweSolveNoiseless,
  mod,
  noiseBudget,
} from '../lib/lattice.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'w-lwe-style';
const CSS = `
.w-lwe .toy-warn {
  background: var(--c-danger-bg);
  border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent);
  border-radius: 8px;
  padding: .45rem .75rem;
  font-size: .86rem;
  margin-bottom: .75rem;
}
.w-lwe .controls .btn[aria-pressed="true"] {
  background: var(--c-pq);
  border-color: var(--c-pq);
  color: #fff;
}
:root[data-theme="dark"] .w-lwe .controls .btn[aria-pressed="true"] { color: #062117; }
.w-lwe .grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: .75rem;
  margin: .75rem 0;
}
.w-lwe .card {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .7rem .85rem;
  font-size: .9rem;
}
.w-lwe .card h4 { margin: 0 0 .35rem; font-size: .94rem; }
.w-lwe .mono-box {
  font-family: var(--font-mono);
  font-size: .82rem;
  background: var(--bg-sunk);
  border-radius: 6px;
  padding: .45rem .6rem;
  overflow-wrap: anywhere;
  margin: .3rem 0;
}
.w-lwe .gauge-box {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .65rem .8rem;
  margin-bottom: .75rem;
}
.w-lwe svg { width: 100%; height: auto; display: block; }
.w-lwe .z0 { fill: var(--c-pq-bg); stroke: var(--c-pq); stroke-width: 1; }
.w-lwe .z1 { fill: var(--c-classical-bg); stroke: var(--c-classical); stroke-width: 1; }
.w-lwe .bound { stroke: var(--c-danger); stroke-width: 2; stroke-dasharray: 5 3; }
.w-lwe .lbl { fill: var(--fg-muted); font-family: var(--font-mono); font-size: 11px; text-anchor: middle; }
.w-lwe .marker-ok { fill: var(--c-pq); stroke: var(--fg); stroke-width: 2; }
.w-lwe .marker-fail { fill: var(--c-danger); stroke: var(--fg); stroke-width: 2; }
.w-lwe .badge {
  display: inline-block;
  font-size: .82rem;
  font-weight: 700;
  padding: .12rem .5rem;
  border-radius: 999px;
  border: 1px solid currentColor;
}
.w-lwe .badge.ok { color: var(--c-pq); background: var(--c-pq-bg); }
.w-lwe .badge.fail { color: var(--c-danger); background: var(--c-danger-bg); }
.w-lwe .attack-box {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
  margin-top: .75rem;
}
.w-lwe .attack-box h4 { margin: 0 0 .35rem; font-size: .95rem; }
.w-lwe .readout { margin-top: .65rem; }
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

function svg(tag, attrs = {}) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wlwe${++uid}`;
  const { n, q, m, errorBound } = DEFAULT_LWE_PARAMS;
  const budget = noiseBudget(q);

  let keys = lweKeygen();
  let bit = 1;
  let extraNoise = 0;
  let baseCt = null; // ciphertext with extraNoise = 0 so slider shifts smoothly
  let attackResult = null;

  const warn = el('div', { class: 'toy-warn' },
    el('strong', { text: 'Toy demo (n = 8, q = 97, m = 16): ' }),
    document.createTextNode('Real lattice cryptography uses dimension 512–1,024. Never use these keys for real funds.'));

  const bit0Btn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Encrypt bit 0' });
  const bit1Btn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', text: 'Encrypt bit 1' });
  const reEncBtn = el('button', { type: 'button', class: 'btn', text: 'New random ciphertext' });
  const newKeyBtn = el('button', { type: 'button', class: 'btn', text: 'New keypair' });

  const noiseIn = el('input', { type: 'range', id: `${id}-noise`, min: -44, max: 44, step: 1, value: 0 });
  const noiseOut = el('output', { for: `${id}-noise`, class: 'mono', text: '0' });

  const row1 = el('div', { class: 'controls', role: 'group', 'aria-label': 'Bit and key controls' },
    bit0Btn, bit1Btn, reEncBtn, newKeyBtn);
  const row2 = el('div', { class: 'controls' },
    el('label', { for: `${id}-noise` }, 'Inject extra noise', noiseIn, noiseOut));

  // Key + Ciphertext cards
  const keyCard = el('div', { class: 'card' });
  const ctCard = el('div', { class: 'card' });
  const grid = el('div', { class: 'grid' }, keyCard, ctCard);

  // Number-line gauge mod 97 centered in (-48.5, +48.5]
  const gaugeSvg = svg('svg', { viewBox: '0 0 600 108', role: 'img', 'aria-labelledby': `${id}-gtitle` });
  const gaugeTitle = svg('title', { id: `${id}-gtitle` });
  gaugeSvg.append(gaugeTitle);
  const gaugeHead = el('div', { class: 'controls' });
  const gaugeBox = el('div', { class: 'gauge-box' }, gaugeHead, gaugeSvg);

  // Attacker panel: Gaussian elimination with noise vs 0 noise
  const attackNoisyBtn = el('button', { type: 'button', class: 'btn', text: 'Attack noisy public key (e ∈ {−1, 0, 1})' });
  const attackZeroBtn = el('button', { type: 'button', class: 'btn primary', text: 'Try with 0 noise (e = 0)' });
  const attackOut = el('div', { class: 'mono-box', 'aria-live': 'polite' });
  const attackBox = el('div', { class: 'attack-box' },
    el('h4', { text: 'Why the tiny noise matters: Gaussian elimination attack' }),
    el('div', { class: 'controls' }, attackNoisyBtn, attackZeroBtn),
    attackOut);

  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-lwe' }, warn, row1, row2, grid, gaugeBox, attackBox, readout));

  function makeCiphertext() {
    // Ensure a non-empty subset so the display always looks lively
    for (let i = 0; i < 8; i++) {
      const ct = lweEncrypt(keys.publicKey, bit, { extraNoise: 0 });
      if (ct.subset.length >= 3) { baseCt = ct; return; }
    }
    baseCt = lweEncrypt(keys.publicKey, bit, { extraNoise: 0 });
  }

  function currentCiphertext() {
    return {
      ...baseCt,
      v: mod(baseCt.v + extraNoise, q),
      extraNoise,
    };
  }

  function renderGauge(dec, ok) {
    const W = 600, H = 108;
    const padL = 28, padR = 28;
    const plotW = W - padL - padR;
    const halfQ = q / 2; // 48.5
    const xOf = (val) => padL + ((val + halfQ) / q) * plotW;

    gaugeSvg.replaceChildren(gaugeTitle);

    const xNegQ4 = xOf(-budget);
    const xPosQ4 = xOf(budget);
    const barY = 34, barH = 30;

    // 1-zones on the edges, 0-zone in the middle
    gaugeSvg.append(
      svg('rect', { class: 'z1', x: padL, y: barY, width: (xNegQ4 - padL).toFixed(1), height: barH }),
      svg('rect', { class: 'z0', x: xNegQ4.toFixed(1), y: barY, width: (xPosQ4 - xNegQ4).toFixed(1), height: barH }),
      svg('rect', { class: 'z1', x: xPosQ4.toFixed(1), y: barY, width: (W - padR - xPosQ4).toFixed(1), height: barH }),
    );

    // Zone labels
    const addLbl = (x, y, text) => {
      const t = svg('text', { class: 'lbl', x: x.toFixed(1), y });
      t.textContent = text;
      gaugeSvg.append(t);
    };
    addLbl((padL + xNegQ4) / 2, barY + 19, 'Decode = 1');
    addLbl(xOf(0), barY + 19, 'Decode = 0 (close to 0)');
    addLbl((xPosQ4 + W - padR) / 2, barY + 19, 'Decode = 1');

    // Danger boundary lines at ±q/4
    for (const bVal of [-budget, budget]) {
      const xb = xOf(bVal);
      gaugeSvg.append(svg('line', { class: 'bound', x1: xb.toFixed(1), y1: 18, x2: xb.toFixed(1), y2: 76 }));
      addLbl(xb, 94, `${bVal > 0 ? '+' : '−'}q/4 (${bVal.toFixed(1)})`);
    }
    addLbl(xOf(-48), 94, '−48');
    addLbl(xOf(0), 94, '0');
    addLbl(xOf(48), 94, '+48');

    // Decrypted value marker
    const xm = xOf(dec.centeredValue);
    gaugeSvg.append(svg('circle', {
      class: ok ? 'marker-ok' : 'marker-fail',
      cx: xm.toFixed(1),
      cy: barY + barH / 2,
      r: 8,
    }));
    addLbl(xm, 14, `v − ⟨u,s⟩ = ${dec.centeredValue > 0 ? '+' : ''}${dec.centeredValue}`);

    gaugeTitle.textContent = `Decryption residue mod ${q}: value is ${dec.centeredValue}, decoded bit is ${dec.bit} (original bit was ${bit}). Safe threshold is ±${budget.toFixed(2)}.`;
  }

  function render() {
    bit0Btn.setAttribute('aria-pressed', String(bit === 0));
    bit1Btn.setAttribute('aria-pressed', String(bit === 1));
    noiseOut.textContent = `${extraNoise >= 0 ? '+' : ''}${extraNoise}`;

    const ct = currentCiphertext();
    const dec = lweDecrypt(keys.secretKey, ct);
    const totalNoise = lweNoise(keys, ct);
    const naturalNoise = totalNoise - extraNoise;
    const ok = dec.bit === bit;

    keyCard.replaceChildren(
      el('h4', { text: `Keys (n=${n}, q=${q}, m=${m})` }),
      el('div', { class: 'mono-box', text: `Secret s = [${keys.secretKey.s.join(', ')}]` }),
      el('div', { class: 'mono-box', text: `Small errors e = [${keys.errors.join(', ')}]` }),
      el('div', { class: 'mono-box', text: `Public b = A·s + e mod ${q} = [${keys.publicKey.b.slice(0, 6).join(', ')}, …]` }));

    ctCard.replaceChildren(
      el('h4', { text: `Ciphertext for bit ${bit}` }),
      el('div', { class: 'mono-box', text: `Subset (${ct.subset.length} of ${m} rows): {${ct.subset.join(', ')}}` }),
      el('div', { class: 'mono-box', text: `u = [${ct.u.join(', ')}],  v = ${ct.v}` }),
      el('div', { class: 'mono-box', text: `Total noise = ${naturalNoise} (natural) ${extraNoise >= 0 ? '+' : '−'} ${Math.abs(extraNoise)} (extra) = ${totalNoise}` }));

    const badge = el('span', {
      class: `badge ${ok ? 'ok' : 'fail'}`,
      text: ok ? `✓ Decrypted ${dec.bit} (matches!)` : `✗ Decrypted ${dec.bit} (BIT FLIPPED! Sent ${bit})`,
    });
    gaugeHead.replaceChildren(
      el('strong', { text: `Centered decryption: v − ⟨u, s⟩ mod ${q}` }),
      badge);
    renderGauge(dec, ok);

    if (!attackResult) {
      attackOut.textContent = 'Click either button above to run Gaussian elimination (lweSolveNoiseless) on the public matrix A and vector b.';
    } else if (attackResult.zeroNoise) {
      const exact = attackResult.s && attackResult.s.every((v, i) => v === keys.secretKey.s[i]);
      attackOut.textContent =
        `[0-noise attack] consistent: ${attackResult.consistent} (rank ${attackResult.rank}/${n})\n`
        + `Recovered s = [${attackResult.s ? attackResult.s.join(', ') : 'none'}]\n`
        + `Actual    s = [${keys.secretKey.s.join(', ')}]\n`
        + (exact ? '✗ INSTANT BREAK! Without noise, high-school linear algebra recovers every single coordinate of s.' : 'Underdetermined matrix — generate a new keypair and retry.');
    } else {
      const matches = attackResult.s ? attackResult.s.filter((v, i) => v === keys.secretKey.s[i]).length : 0;
      attackOut.textContent =
        `[Noisy attack, e ∈ {−${errorBound}, 0, +${errorBound}}] consistent: ${attackResult.consistent} (rank ${attackResult.rank}/${n})\n`
        + `Gaussian guess = [${attackResult.s ? attackResult.s.join(', ') : 'none'}]\n`
        + `Actual       s = [${keys.secretKey.s.join(', ')}]\n`
        + `✓ ATTACK FAILED! Only ${matches}/${n} coordinates matched by luck — tiny ±1 errors scramble elimination mod ${q} into total gibberish.`;
    }

    readout.textContent = ok
      ? `Decryption succeeded: |noise| = ${Math.abs(totalNoise)} stayed inside the q/4 ≈ ${budget.toFixed(1)} budget, so v − ⟨u,s⟩ = ${dec.centeredValue} landed squarely in the "${bit}" region. Drag "Inject extra noise" past ±${Math.ceil(budget)} to break it!`
      : `✗ Bit flipped! Total noise (${totalNoise}) crossed the ±q/4 (±${budget.toFixed(1)}) boundary, pushing v − ⟨u,s⟩ = ${dec.centeredValue} into the wrong zone so bit ${bit} decrypted as ${dec.bit}.`;
  }

  bit0Btn.addEventListener('click', () => { bit = 0; makeCiphertext(); render(); });
  bit1Btn.addEventListener('click', () => { bit = 1; makeCiphertext(); render(); });
  reEncBtn.addEventListener('click', () => { makeCiphertext(); render(); });
  newKeyBtn.addEventListener('click', () => {
    keys = lweKeygen();
    extraNoise = 0;
    noiseIn.value = '0';
    attackResult = null;
    makeCiphertext();
    render();
  });
  noiseIn.addEventListener('input', () => {
    extraNoise = Number(noiseIn.value);
    render();
  });
  attackNoisyBtn.addEventListener('click', () => {
    attackResult = { ...lweSolveNoiseless(keys.publicKey.A, keys.publicKey.b, q), zeroNoise: false };
    render();
  });
  attackZeroBtn.addEventListener('click', () => {
    // Recompute noiseless b_clean = A·s mod q
    const bClean = keys.publicKey.A.map((row) =>
      mod(row.reduce((sum, a, k) => sum + a * keys.secretKey.s[k], 0), q));
    attackResult = { ...lweSolveNoiseless(keys.publicKey.A, bClean, q), zeroNoise: true };
    render();
  });

  makeCiphertext();
  render();
}
