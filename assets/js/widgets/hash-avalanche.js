/**
 * Widget: hash-avalanche. Live SHA-256 avalanche explorer.
 * Computes real SHA-256 on two inputs and shows both hex digests and a 256-bit diff grid
 * (using · for same and × for flipped so nothing relies on colour alone).
 */
import { sha256 } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex } from '../lib/bytes.js';

const STYLE_ID = 'w-avalanche-style';
const CSS = `
.w-aval .inputs { display: grid; grid-template-columns: 1fr 1fr; gap: .75rem; margin-bottom: .7rem; }
.w-aval .field { display: flex; flex-direction: column; gap: .3rem; min-width: 0; }
.w-aval .field label { font-weight: 650; font-size: .92rem; }
.w-aval .field input[type="text"] { width: 100%; min-width: 0; }
.w-aval .presets .btn { font-size: .88rem; font-weight: 550; }
.w-aval .digests { display: grid; gap: .5rem; margin: .75rem 0; }
.w-aval .digest-box {
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .55rem .75rem;
  font-family: var(--font-mono);
  font-size: .86rem;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.w-aval .digest-box .lbl { display: inline-block; font-family: var(--font-ui); font-weight: 700; font-size: .8rem; color: var(--fg-muted); margin-right: .5rem; }
.w-aval .nib-diff { color: var(--c-danger); font-weight: 800; text-decoration: underline; text-underline-offset: 2px; }
.w-aval .meter-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: .5rem; margin: .5rem 0 .25rem; font-size: .95rem; }
.w-aval .meter-track { position: relative; height: 1rem; border-radius: 999px; background: var(--bg-sunk); border: 1px solid var(--border); overflow: hidden; }
.w-aval .meter-fill { height: 100%; background: var(--c-classical); transition: width .15s ease; }
.w-aval .meter-mid { position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; background: var(--accent); }
.w-aval .bitgrid {
  display: grid;
  grid-template-columns: repeat(32, minmax(0, 1fr));
  gap: 2px;
  margin-top: .7rem;
  font-family: var(--font-mono);
  font-size: .68rem;
  user-select: none;
}
.w-aval .bit {
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
  background: var(--bg-sunk);
  color: var(--fg-muted);
  border: 1px solid var(--border);
  line-height: 1;
}
.w-aval .bit.flip {
  background: color-mix(in srgb, var(--c-classical) 24%, var(--bg-elev));
  color: var(--fg);
  border-color: var(--c-classical);
  font-weight: 800;
}
.w-aval .legend { font-size: .84rem; color: var(--fg-muted); margin: .45rem 0 0; }
.w-aval .readout { margin-top: .65rem; }
@media (max-width: 640px) {
  .w-aval .inputs { grid-template-columns: 1fr; }
  .w-aval .bitgrid { grid-template-columns: repeat(16, minmax(0, 1fr)); font-size: .72rem; }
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

/** Count differing bits between two equal-length Uint8Arrays, returning a boolean[256] mask. */
function bitDiff(a, b) {
  const bits = [];
  let flipped = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ^ b[i];
    for (let bit = 7; bit >= 0; bit--) {
      const d = ((x >>> bit) & 1) === 1;
      if (d) flipped += 1;
      bits.push(d);
    }
  }
  return { bits, flipped };
}

/** Flip bit 0 of the last printable ASCII character (producing another printable char) to show a 1-bit input change. */
function flipOneBit(str) {
  if (!str.length) return 'a';
  const last = str.charCodeAt(str.length - 1);
  const flipped = last ^ 1;
  return str.slice(0, -1) + String.fromCharCode(flipped >= 32 && flipped <= 126 ? flipped : last ^ 2);
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `waval${++uid}`;

  const inA = el('input', { type: 'text', id: `${id}-a`, value: opts.a ?? 'Satoshi Nakamoto', autocomplete: 'off', spellcheck: 'false' });
  const inB = el('input', { type: 'text', id: `${id}-b`, value: opts.b ?? 'Satoshi Nakamotn', autocomplete: 'off', spellcheck: 'false' });

  const inputs = el('div', { class: 'inputs' },
    el('div', { class: 'field' }, el('label', { for: `${id}-a`, text: 'Input A' }), inA),
    el('div', { class: 'field' }, el('label', { for: `${id}-b`, text: 'Input B' }), inB));

  const presets = [
    { label: 'Flip 1 bit of A', fn: () => { inB.value = flipOneBit(inA.value); } },
    { label: 'Add a trailing space', fn: () => { inB.value = `${inA.value} `; } },
    { label: 'NIST "abc" vs "abd"', fn: () => { inA.value = 'abc'; inB.value = 'abd'; } },
    {
      label: 'Genesis headline (1 letter)',
      fn: () => {
        inA.value = 'The Times 03/Jan/2009 Chancellor on brink of second bailout for banks';
        inB.value = 'The Times 03/Jan/2009 Chancellor on brink of second bailout for bankS';
      },
    },
    { label: 'Make identical', fn: () => { inB.value = inA.value; } },
  ];
  const presetBar = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Quick comparisons' },
    el('span', { text: 'Try:' }),
    ...presets.map((p) => {
      const b = el('button', { type: 'button', class: 'btn', text: p.label });
      b.addEventListener('click', () => { p.fn(); render(); });
      return b;
    }));

  const digA = el('div', { class: 'digest-box' });
  const digB = el('div', { class: 'digest-box' });
  const meterText = el('div', { class: 'meter-row' });
  const meterFill = el('div', { class: 'meter-fill' });
  const meterTrack = el('div', { class: 'meter-track', role: 'img' }, meterFill, el('div', { class: 'meter-mid', title: '50% mark' }));
  const bitGrid = el('div', { class: 'bitgrid', 'aria-hidden': 'true' });
  const legend = el('p', { class: 'legend', text: '256-bit diff map: · = same bit in both hashes, × = flipped bit. Amber tick marks the 50% ideal.' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-aval' }, inputs, presetBar, el('div', { class: 'digests' }, digA, digB), meterText, meterTrack, bitGrid, legend, readout));

  function renderHex(box, label, hex, otherHex) {
    box.replaceChildren(el('span', { class: 'lbl', text: label }));
    for (let i = 0; i < hex.length; i++) {
      const ch = hex[i];
      if (ch !== otherHex[i]) box.append(el('span', { class: 'nib-diff', text: ch }));
      else box.append(document.createTextNode(ch));
      if (i % 8 === 7 && i < hex.length - 1) box.append(document.createTextNode(' '));
    }
  }

  function render() {
    const bytesA = utf8ToBytes(inA.value);
    const bytesB = utf8ToBytes(inB.value);
    const hashA = sha256(bytesA);
    const hashB = sha256(bytesB);
    const hexA = bytesToHex(hashA);
    const hexB = bytesToHex(hashB);

    renderHex(digA, 'SHA-256(A)', hexA, hexB);
    renderHex(digB, 'SHA-256(B)', hexB, hexA);

    const { bits, flipped } = bitDiff(hashA, hashB);
    const pct = ((flipped / 256) * 100).toFixed(1);
    meterText.replaceChildren(
      el('strong', { text: `${flipped} of 256 output bits differ (${pct}%)` }),
      el('span', { class: 'muted', text: `Input lengths: ${bytesA.length} B vs ${bytesB.length} B` }));
    meterFill.style.width = `${pct}%`;
    meterTrack.setAttribute('aria-label', `${flipped} of 256 output bits differ, ${pct} percent`);

    bitGrid.replaceChildren(...bits.map((d) => el('span', { class: d ? 'bit flip' : 'bit', text: d ? '×' : '·' })));

    let inputDiffBits = 0;
    const maxLen = Math.max(bytesA.length, bytesB.length);
    for (let i = 0; i < maxLen; i++) {
      let x = (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
      while (x) { inputDiffBits += x & 1; x >>>= 1; }
    }
    const lenDiff = bytesA.length !== bytesB.length;
    if (inA.value === inB.value) {
      readout.textContent = 'Identical inputs always produce the exact same 256-bit hash: 0 bits flipped (determinism).';
    } else {
      readout.textContent = `${lenDiff ? 'Inputs differ in length' : `Inputs differ by ${inputDiffBits} bit${inputDiffBits === 1 ? '' : 's'}`}, `
        + `and SHA-256 flipped ${flipped} of 256 output bits (${pct}%). `
        + 'For two unrelated random 256-bit strings, you expect around 128 bits (50%) to differ.';
    }
  }

  inA.addEventListener('input', render);
  inB.addEventListener('input', render);
  render();
}
