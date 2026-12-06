/**
 * Widget: bitcoin-hashes. Computes all four hash constructions used across Bitcoin on any input:
 * SHA-256, SHA-256d, HASH160 (RIPEMD-160(SHA-256)), and BIP-340 Tagged Hash.
 */
import { sha256, sha256d, hash160, taggedHash } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex } from '../lib/bytes.js';

const STYLE_ID = 'w-btchash-style';
const CSS = `
.w-btchash .msg-in { width: 16rem; max-width: 100%; }
.w-btchash .tag-sel { width: auto; }
.w-btchash .rows { display: grid; gap: .6rem; margin-top: .75rem; }
.w-btchash .row {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .65rem .85rem;
  background: var(--bg);
}
.w-btchash .row-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: .4rem .8rem; margin-bottom: .3rem; }
.w-btchash .row-head strong { font-size: .96rem; }
.w-btchash .row-head .bits { font-family: var(--font-mono); font-size: .8rem; color: var(--fg-muted); }
.w-btchash .hex { font-family: var(--font-mono); font-size: .85rem; background: var(--bg-sunk); padding: .4rem .6rem; border-radius: 6px; overflow-wrap: anywhere; margin: .25rem 0; }
.w-btchash .use { font-size: .86rem; color: var(--fg-muted); margin: .25rem 0 0; }
.w-btchash .presets .btn { font-size: .88rem; font-weight: 550; }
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

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const id = `wbh${++uid}`;

  const msgIn = el('input', { type: 'text', id: `${id}-msg`, class: 'msg-in', value: opts.msg ?? 'Satoshi Nakamoto', autocomplete: 'off', spellcheck: 'false' });
  const tags = ['BIP0340/challenge', 'TapTweak', 'TapLeaf', 'TapBranch'];
  const tagSel = el('select', { id: `${id}-tag`, class: 'input tag-sel' },
    ...tags.map((t) => el('option', { value: t, text: t })));

  const presets = [
    { label: 'Satoshi Nakamoto', val: 'Satoshi Nakamoto' },
    { label: 'abc (NIST)', val: 'abc' },
    { label: 'Genesis headline', val: 'The Times 03/Jan/2009 Chancellor on brink of second bailout for banks' },
  ];
  const presetBar = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Sample inputs' },
    el('span', { text: 'Try:' }),
    ...presets.map((p) => {
      const b = el('button', { type: 'button', class: 'btn', text: p.label });
      b.addEventListener('click', () => { msgIn.value = p.val; render(); });
      return b;
    }));

  const row1 = el('div', { class: 'controls' },
    el('label', { for: `${id}-msg` }, 'Input text', msgIn),
    el('label', { for: `${id}-tag` }, 'BIP-340 tag', tagSel));

  const rowsEl = el('div', { class: 'rows', 'aria-live': 'polite' });
  host.append(el('div', { class: 'w-btchash' }, row1, presetBar, rowsEl));

  function render() {
    const bytes = utf8ToBytes(msgIn.value);
    const tag = tagSel.value;
    const entries = [
      {
        name: 'SHA-256(x)',
        size: '32 bytes · 256 bits',
        hex: bytesToHex(sha256(bytes)),
        use: 'Used for P2WSH script hashes (bc1q…), Taproot script trees, and the first pass of HASH160. Classical preimage: 2²⁵⁶; quantum (Grover): 2¹²⁸.',
      },
      {
        name: 'SHA-256d(x) = SHA-256(SHA-256(x))',
        size: '32 bytes · 256 bits',
        hex: bytesToHex(sha256d(bytes)),
        use: 'Used for block header hashes (proof of work), transaction IDs (txids), Merkle trees, and Base58Check address checksums.',
      },
      {
        name: 'HASH160(x) = RIPEMD-160(SHA-256(x))',
        size: '20 bytes · 160 bits',
        hex: bytesToHex(hash160(bytes)),
        use: 'Hides your public key inside legacy P2PKH (1…) and SegWit P2WPKH (bc1q…) addresses until you spend. Shorter addresses, still 2¹⁶⁰ classical / 2⁸⁰ Grover preimage work.',
      },
      {
        name: `TaggedHash("${tag}", x)`,
        size: '32 bytes · 256 bits',
        hex: bytesToHex(taggedHash(tag, bytes)),
        use: 'BIP-340 / Taproot domain separation: SHA-256(SHA-256(tag) ‖ SHA-256(tag) ‖ x), so a hash made for one protocol role can never collide with another.',
      },
    ];

    rowsEl.replaceChildren(...entries.map((e) =>
      el('div', { class: 'row' },
        el('div', { class: 'row-head' }, el('strong', { text: e.name }), el('span', { class: 'bits', text: e.size })),
        el('div', { class: 'hex', text: e.hex }),
        el('p', { class: 'use', text: e.use }))));
  }

  msgIn.addEventListener('input', render);
  tagSel.addEventListener('change', render);
  render();
}
