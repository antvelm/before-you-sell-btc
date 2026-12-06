/**
 * Widget: btc-key-pipeline. Live secp256k1 private key → WIF → compressed & x-only pubkeys →
 * HASH160 & Taproot tweak → P2PK script, P2PKH (1…), P2WPKH (bc1q…), and P2TR (bc1p…).
 * Highlights which outputs expose the public key at rest vs hide it behind HASH160.
 */
import { getPublicKey } from '../lib/ecdsa.js';
import { xOnlyPublicKey, taprootTweakPublicKey } from '../lib/schnorr.js';
import {
  toWIF, p2pkhAddress, p2wpkhAddress, p2trAddress,
  p2pkScriptHex, p2pkhScriptHex, segwitScriptPubKeyHex,
} from '../lib/encoding.js';
import { hash160 } from '../lib/hash.js';
import { bytesToHex, bigintToBytes } from '../lib/bytes.js';
import { secp256k1 } from '../lib/ec.js';
import { randomBigIntBelow } from '../lib/modmath.js';

const STYLE_ID = 'w-keypipe-style';
const CSS = `
.w-keypipe .warn-banner {
  background: var(--c-danger-bg);
  border: 1px solid color-mix(in srgb, var(--c-danger) 40%, transparent);
  border-radius: 8px;
  padding: .5rem .75rem;
  font-size: .88rem;
  margin-bottom: .85rem;
}
.w-keypipe .warn-banner strong { color: var(--c-danger); }
.w-keypipe input.key-in {
  width: 100%;
  font-family: var(--font-mono);
  font-size: .86rem;
  min-height: 2.75rem;
  padding: .45rem .6rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--fg);
}
.w-keypipe .pipe { display: grid; gap: .6rem; margin-top: .85rem; }
.w-keypipe .arrow {
  text-align: center; font-family: var(--font-ui); font-size: .82rem; font-weight: 700;
  color: var(--fg-muted); line-height: 1.2;
}
.w-keypipe .stage {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .7rem .85rem;
  background: var(--bg);
}
.w-keypipe .stage-head {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline;
  gap: .3rem .75rem; margin-bottom: .35rem;
}
.w-keypipe .stage-head strong { font-size: .95rem; }
.w-keypipe .stage-head .meta { font-family: var(--font-mono); font-size: .78rem; color: var(--fg-muted); }
.w-keypipe .mono-box {
  font-family: var(--font-mono);
  font-size: .82rem;
  background: var(--bg-sunk);
  padding: .4rem .6rem;
  border-radius: 6px;
  overflow-wrap: anywhere;
  margin-top: .3rem;
}
.w-keypipe .outputs {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem;
}
.w-keypipe .out-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .85rem;
  background: var(--bg);
  display: flex; flex-direction: column; gap: .35rem;
}
.w-keypipe .out-card.exposed {
  border-left: 4px solid var(--c-danger);
}
.w-keypipe .out-card.shielded {
  border-left: 4px solid var(--c-pq);
}
.w-keypipe .badge {
  display: inline-block; width: fit-content;
  font-size: .76rem; font-weight: 700;
  padding: .15rem .5rem; border-radius: 999px;
}
.w-keypipe .badge.exposed {
  background: var(--c-danger-bg); color: var(--c-danger);
  border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent);
}
.w-keypipe .badge.shielded {
  background: var(--c-pq-bg); color: var(--c-pq);
  border: 1px solid color-mix(in srgb, var(--c-pq) 45%, transparent);
}
.w-keypipe .addr {
  font-family: var(--font-mono); font-size: .88rem; font-weight: 700;
  background: var(--bg-sunk); padding: .45rem .6rem; border-radius: 6px;
  overflow-wrap: anywhere;
}
.w-keypipe .script {
  font-family: var(--font-mono); font-size: .76rem; color: var(--fg-muted);
  overflow-wrap: anywhere;
}
.w-keypipe .desc { font-size: .85rem; color: var(--fg-muted); margin: 0; }
.w-keypipe .err { color: var(--c-danger); font-size: .9rem; margin-top: .4rem; }
@media (max-width: 680px) {
  .w-keypipe .outputs { grid-template-columns: 1fr; }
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

function parsePriv(raw) {
  const s = raw.trim();
  if (!s) return null;
  try {
    let d;
    if (/^[0-9]+$/.test(s)) d = BigInt(s);
    else {
      const hx = s.startsWith('0x') || s.startsWith('0X') ? s.slice(2) : s;
      if (!/^[0-9a-fA-F]+$/.test(hx)) return null;
      d = BigInt('0x' + hx);
    }
    if (d < 1n || d >= secp256k1.n) return null;
    return d;
  } catch {
    return null;
  }
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wkp${++uid}`;

  const warn = el('div', { class: 'warn-banner', role: 'note' },
    el('strong', { text: '⚠ Toy key generator: ' }),
    'Computes real mainnet Bitcoin addresses in your browser. Never use these keys for real funds.');

  const keyIn = el('input', {
    type: 'text', id: `${id}-key`, class: 'key-in', value: '1',
    autocomplete: 'off', spellcheck: 'false',
  });
  const btnKey1 = el('button', { type: 'button', class: 'btn primary', text: 'Private key = 1 (famous test vector)' });
  const btnKey42 = el('button', { type: 'button', class: 'btn', text: 'Key = 42' });
  const btnRand = el('button', { type: 'button', class: 'btn', text: 'Random 256-bit key' });
  const errEl = el('div', { class: 'err', 'aria-live': 'polite' });

  const pipeEl = el('div', { class: 'pipe', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-keypipe' },
    warn,
    el('div', { class: 'stage' },
      el('div', { class: 'stage-head' },
        el('label', { for: `${id}-key` }, el('strong', { text: 'Step 1 · Private key d (decimal or 64-char hex, 1 ≤ d < n)' })),
        el('span', { class: 'meta', text: '256 bits of secret entropy' })),
      keyIn,
      el('div', { class: 'controls' }, btnKey1, btnKey42, btnRand),
      errEl),
    pipeEl));

  function render() {
    const d = parsePriv(keyIn.value);
    if (d === null) {
      errEl.textContent = '✗ Enter a valid integer or hex private key between 1 and n − 1.';
      pipeEl.replaceChildren();
      return;
    }
    errEl.textContent = '';

    const privHex = bytesToHex(bigintToBytes(d, 32));
    const wifComp = toWIF(d, { compressed: true });
    const pubComp = getPublicKey(d, true);
    const pubUncomp = getPublicKey(d, false);
    const xOnly = xOnlyPublicKey(d);
    const h160 = hash160(pubComp);
    const { outputKey: tapOutputKey, tweak } = taprootTweakPublicKey(xOnly);

    const addrP2PKH = p2pkhAddress(pubComp);
    const addrP2WPKH = p2wpkhAddress(pubComp);
    const addrP2TR = p2trAddress(xOnly);
    const scriptP2PK = p2pkScriptHex(pubComp);
    const scriptP2PKH = p2pkhScriptHex(pubComp);
    const scriptP2WPKH = segwitScriptPubKeyHex(0, h160);
    const scriptP2TR = segwitScriptPubKeyHex(1, tapOutputKey);

    const stageWif = el('div', { class: 'stage' },
      el('div', { class: 'stage-head' },
        el('strong', { text: 'Encoded private key (hex & WIF)' }),
        el('span', { class: 'meta', text: 'Base58Check(0x80 ‖ d ‖ 0x01)' })),
      el('div', { class: 'mono-box', text: `Hex (32 B): ${privHex}` }),
      el('div', { class: 'mono-box', text: `WIF (mainnet compressed): ${wifComp}` }));

    const stagePub = el('div', { class: 'stage' },
      el('div', { class: 'stage-head' },
        el('strong', { text: 'Step 2 · Public key Q = d · G on secp256k1' }),
        el('span', { class: 'meta', text: 'One-way classically · Broken by Shor' })),
      el('div', { class: 'mono-box', text: `Compressed (33 B, 02/03 ‖ x): ${bytesToHex(pubComp)}` }),
      el('div', { class: 'mono-box', text: `x-only for Taproot (32 B, even y): ${bytesToHex(xOnly)}` }),
      el('div', { class: 'mono-box', text: `Uncompressed (65 B, legacy): ${bytesToHex(pubUncomp).slice(0, 42)}… (${pubUncomp.length} bytes)` }));

    const stageHash = el('div', { class: 'stage' },
      el('div', { class: 'stage-head' },
        el('strong', { text: 'Step 3 · Either hash it (HASH160) OR tweak it (Taproot)' }),
        el('span', { class: 'meta', text: 'This fork decides quantum exposure at rest!' })),
      el('div', { class: 'mono-box', text: `HASH160(Q) = RIPEMD-160(SHA-256(Q)) (20 B): ${bytesToHex(h160)}` }),
      el('div', { class: 'mono-box', text: `Taproot output key Q' = P + TapTweak(P)·G (32 B): ${bytesToHex(tapOutputKey)}  (tweak: ${bytesToHex(bigintToBytes(tweak, 32)).slice(0, 14)}…)` }));

    const outCards = [
      {
        title: 'P2PK (2009 Satoshi era)',
        exposed: true,
        badge: '⚠ Pubkey exposed at rest',
        addr: '(No address format — raw pubkey in output script)',
        script: `scriptPubKey: ${scriptP2PK}`,
        desc: 'Early mining rewards put Q directly on chain. Never hashed — a sitting target for a future quantum computer.',
      },
      {
        title: 'P2PKH · Legacy (1…)',
        exposed: false,
        badge: '✓ Pubkey hidden behind HASH160',
        addr: addrP2PKH,
        script: `scriptPubKey: ${scriptP2PKH}`,
        desc: 'Base58Check(0x00 ‖ HASH160(Q)). Pubkey stays hidden until you spend (as long as you never reuse the address!).',
      },
      {
        title: 'P2WPKH · Native SegWit v0 (bc1q…)',
        exposed: false,
        badge: '✓ Pubkey hidden behind HASH160',
        addr: addrP2WPKH,
        script: `scriptPubKey: ${scriptP2WPKH}`,
        desc: 'Bech32 encoding of OP_0 + 20-byte HASH160(Q). Lower fees and same HASH160 shield at rest until spent.',
      },
      {
        title: 'P2TR · Taproot SegWit v1 (bc1p…)',
        exposed: true,
        badge: '⚠ Tweaked pubkey exposed at rest',
        addr: addrP2TR,
        script: `scriptPubKey: ${scriptP2TR}`,
        desc: 'Bech32m encoding of OP_1 + 32-byte tweaked x-only pubkey Q\'. Great for Schnorr & privacy, but Q\' sits on chain immediately.',
      },
    ];

    const outputsGrid = el('div', { class: 'outputs' }, ...outCards.map((c) =>
      el('div', { class: `out-card ${c.exposed ? 'exposed' : 'shielded'}` },
        el('strong', { text: c.title }),
        el('span', { class: `badge ${c.exposed ? 'exposed' : 'shielded'}`, text: c.badge }),
        el('div', { class: 'addr', text: c.addr }),
        el('div', { class: 'script', text: c.script }),
        el('p', { class: 'desc', text: c.desc }))));

    pipeEl.replaceChildren(
      stageWif,
      el('div', { class: 'arrow', text: '↓  elliptic-curve scalar multiplication  Q = d · G' }),
      stagePub,
      el('div', { class: 'arrow', text: '↓  hash for P2PKH / P2WPKH   ·   or tweak for P2TR' }),
      stageHash,
      el('div', { class: 'arrow', text: '↓  encode as on-chain output / wallet address' }),
      outputsGrid);
  }

  btnKey1.addEventListener('click', () => { keyIn.value = '1'; render(); });
  btnKey42.addEventListener('click', () => { keyIn.value = '42'; render(); });
  btnRand.addEventListener('click', () => {
    const d = 1n + randomBigIntBelow(secp256k1.n - 1n);
    keyIn.value = bytesToHex(bigintToBytes(d, 32));
    render();
  });
  keyIn.addEventListener('input', render);

  render();
}
