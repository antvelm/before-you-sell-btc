/**
 * Widget: sig-playground. Real secp256k1 ECDSA (RFC 6979) and BIP-340 Schnorr
 * sign & verify workbench. Lets the reader sign any message, tamper with the
 * message or signature, and watch verification flip live.
 */
import { sign, verify, getPublicKey, signatureToDER, signatureToCompact } from '../lib/ecdsa.js';
import { schnorrSign, schnorrVerify, xOnlyPublicKey } from '../lib/schnorr.js';
import { sha256 } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex, hexToBytes, bigintToBytes, bytesToBigint } from '../lib/bytes.js';
import { secp256k1 } from '../lib/ec.js';
import { randomBigIntBelow } from '../lib/modmath.js';

const STYLE_ID = 'w-sigplay-style';
const CSS = `
.w-sigplay .warn-banner {
  background: var(--c-danger-bg);
  border: 1px solid color-mix(in srgb, var(--c-danger) 40%, transparent);
  color: var(--fg);
  border-radius: 8px;
  padding: .5rem .75rem;
  font-size: .88rem;
  margin-bottom: .85rem;
}
.w-sigplay .warn-banner strong { color: var(--c-danger); }
.w-sigplay .tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .75rem; }
.w-sigplay .tabs button[aria-pressed="true"] {
  background: var(--c-classical-bg);
  border-color: var(--c-classical);
  color: var(--c-classical);
}
.w-sigplay .grid { display: grid; gap: .75rem; margin-top: .75rem; }
.w-sigplay .field {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .7rem .85rem;
  background: var(--bg);
}
.w-sigplay .field-head {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline;
  gap: .3rem .75rem; margin-bottom: .35rem;
}
.w-sigplay .field-head label, .w-sigplay .field-head strong { font-size: .92rem; font-weight: 650; }
.w-sigplay .meta { font-family: var(--font-mono); font-size: .8rem; color: var(--fg-muted); }
.w-sigplay input.full, .w-sigplay textarea.full {
  width: 100%;
  font-family: var(--font-mono);
  font-size: .86rem;
  color: var(--fg);
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: .45rem .6rem;
  min-height: 2.75rem;
}
.w-sigplay textarea.full { resize: vertical; min-height: 3.6rem; line-height: 1.4; }
.w-sigplay .mono-box {
  font-family: var(--font-mono);
  font-size: .83rem;
  background: var(--bg-sunk);
  padding: .45rem .6rem;
  border-radius: 6px;
  overflow-wrap: anywhere;
  margin: .25rem 0 0;
}
.w-sigplay .verdict {
  display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .85rem;
  padding: .75rem .9rem;
  border-radius: 8px;
  border: 2px solid var(--border);
  margin-top: .85rem;
}
.w-sigplay .verdict.ok {
  background: var(--c-pq-bg);
  border-color: var(--c-pq);
}
.w-sigplay .verdict.bad {
  background: var(--c-danger-bg);
  border-color: var(--c-danger);
}
.w-sigplay .verdict .badge {
  font-weight: 750;
  font-size: 1.05rem;
  white-space: nowrap;
}
.w-sigplay .verdict.ok .badge { color: var(--c-pq); }
.w-sigplay .verdict.bad .badge { color: var(--c-danger); }
.w-sigplay .verdict .detail { font-size: .9rem; color: var(--fg); overflow-wrap: anywhere; }
.w-sigplay .sig-parts {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; margin-top: .5rem;
}
@media (max-width: 600px) {
  .w-sigplay .sig-parts { grid-template-columns: 1fr; }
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

function parsePrivateKey(raw) {
  const s = raw.trim();
  if (!s) return null;
  try {
    let d;
    if (/^[0-9]+$/.test(s)) d = BigInt(s);
    else {
      const hex = s.startsWith('0x') || s.startsWith('0X') ? s.slice(2) : s;
      if (!/^[0-9a-fA-F]+$/.test(hex)) return null;
      d = BigInt('0x' + hex);
    }
    if (d < 1n || d >= secp256k1.n) return null;
    return d;
  } catch {
    return null;
  }
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wsig${++uid}`;

  const state = {
    scheme: opts.scheme === 'schnorr' ? 'schnorr' : 'ecdsa',
    priv: 1n,
    lastSignedMsg: '',
    lastSignedSig: '',
  };

  const warn = el('div', { class: 'warn-banner', role: 'note' },
    el('strong', { text: '⚠ Toy workbench: ' }),
    'Runs real secp256k1 math in your browser for learning. Never use these keys for real funds.');

  // Scheme tabs
  const ecdsaBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', text: 'ECDSA (secp256k1 · RFC 6979)' });
  const schnorrBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Schnorr (BIP-340 · Taproot)' });
  const tabs = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Signature scheme' }, ecdsaBtn, schnorrBtn);

  // Key controls
  const keyIn = el('input', {
    type: 'text', id: `${id}-key`, class: 'full', value: '1',
    autocomplete: 'off', spellcheck: 'false',
  });
  const key1Btn = el('button', { type: 'button', class: 'btn', text: 'Use key = 1' });
  const randKeyBtn = el('button', { type: 'button', class: 'btn', text: 'Random key' });
  const keyMeta = el('span', { class: 'meta', text: '1 ≤ d < n' });
  const pubOut = el('div', { class: 'mono-box' });
  const pubLabel = el('span', { class: 'meta' });

  const keyField = el('div', { class: 'field' },
    el('div', { class: 'field-head' }, el('label', { for: `${id}-key`, text: '1. Secret private key d (decimal or hex)' }), keyMeta),
    keyIn,
    el('div', { class: 'controls' }, key1Btn, randKeyBtn),
    el('div', { class: 'field-head', style: 'margin-top:.55rem' }, el('strong', { text: 'Public key (shared with the world)' }), pubLabel),
    pubOut);

  // Message controls
  const msgIn = el('input', {
    type: 'text', id: `${id}-msg`, class: 'full',
    value: opts.msg ?? 'Pay Bob 0.5 BTC',
    autocomplete: 'off', spellcheck: 'false',
  });
  const hashOut = el('div', { class: 'mono-box' });
  const signBtn = el('button', { type: 'button', class: 'btn primary', text: 'Sign message' });
  const tamperMsgBtn = el('button', { type: 'button', class: 'btn', text: 'Tamper message (+".")' });

  const msgField = el('div', { class: 'field' },
    el('div', { class: 'field-head' },
      el('label', { for: `${id}-msg`, text: '2. Message to sign (edit anytime to test verify)' }),
      el('span', { class: 'meta', text: 'hashed with SHA-256' })),
    msgIn,
    el('div', { class: 'mono-box', style: 'margin-top:.4rem' }, el('span', { class: 'meta', text: 'z = SHA-256(msg): ' }), hashOut),
    el('div', { class: 'controls' }, signBtn, tamperMsgBtn));

  // Signature controls
  const sigIn = el('textarea', {
    id: `${id}-sig`, class: 'full', rows: '2',
    autocomplete: 'off', spellcheck: 'false',
  });
  const sigMeta = el('span', { class: 'meta' });
  const flipBtn = el('button', { type: 'button', class: 'btn', text: 'Flip 1 hex digit' });
  const restoreBtn = el('button', { type: 'button', class: 'btn', text: 'Restore signed sig' });
  const partR = el('div', { class: 'mono-box' });
  const partS = el('div', { class: 'mono-box' });
  const extraInfo = el('p', { class: 'meta', style: 'margin:.45rem 0 0' });

  const sigField = el('div', { class: 'field' },
    el('div', { class: 'field-head' },
      el('label', { for: `${id}-sig`, text: '3. Signature hex (64 bytes = r ‖ s — try editing 1 character!)' }),
      sigMeta),
    sigIn,
    el('div', { class: 'controls' }, flipBtn, restoreBtn),
    el('div', { class: 'sig-parts' }, partR, partS),
    extraInfo);

  // Verdict
  const verdictBadge = el('span', { class: 'badge' });
  const verdictDetail = el('span', { class: 'detail' });
  const verdict = el('div', { class: 'verdict', 'aria-live': 'polite' }, verdictBadge, verdictDetail);

  host.append(el('div', { class: 'w-sigplay' }, warn, tabs, el('div', { class: 'grid' }, keyField, msgField, sigField), verdict));

  function updateSchemeButtons() {
    ecdsaBtn.setAttribute('aria-pressed', String(state.scheme === 'ecdsa'));
    schnorrBtn.setAttribute('aria-pressed', String(state.scheme === 'schnorr'));
  }

  function currentPubBytes() {
    if (state.scheme === 'ecdsa') return getPublicKey(state.priv, true);
    return xOnlyPublicKey(state.priv);
  }

  function renderKey() {
    const d = parsePrivateKey(keyIn.value);
    if (d === null) {
      keyMeta.textContent = '✗ Invalid key (need 1 ≤ d < n)';
      pubLabel.textContent = '';
      pubOut.textContent = '—';
      return false;
    }
    state.priv = d;
    keyMeta.textContent = `256-bit scalar (${d.toString(16).length} hex chars)`;
    const pub = currentPubBytes();
    pubLabel.textContent = state.scheme === 'ecdsa'
      ? '33 bytes compressed SEC 1 (02/03 ‖ x)'
      : '32 bytes x-only (BIP-340, even y assumed)';
    pubOut.textContent = bytesToHex(pub);
    return true;
  }

  function doSign() {
    if (!renderKey()) {
      verifyNow();
      return;
    }
    const msgHash = sha256(utf8ToBytes(msgIn.value));
    let sigHex;
    if (state.scheme === 'ecdsa') {
      const sig = sign(msgHash, state.priv);
      sigHex = bytesToHex(signatureToCompact(sig));
      const der = signatureToDER(sig);
      extraInfo.textContent = `RFC 6979 deterministic nonce · Low-S enforced · On-chain DER encoding: ${der.length} bytes (${bytesToHex(der).slice(0, 24)}…)`;
    } else {
      // Use deterministic zero aux_rand here only so re-signing the same message is easy to inspect;
      // BIP-340 still mixes the private key and message via taggedHash('BIP0340/nonce', ...).
      const sigBytes = schnorrSign(msgHash, state.priv, new Uint8Array(32));
      sigHex = bytesToHex(sigBytes);
      extraInfo.textContent = 'BIP-340 fixed 64-byte signature (no DER overhead, no high-S malleability).';
    }
    state.lastSignedMsg = msgIn.value;
    state.lastSignedSig = sigHex;
    sigIn.value = sigHex;
    verifyNow();
  }

  function verifyNow() {
    const msgHash = sha256(utf8ToBytes(msgIn.value));
    hashOut.textContent = bytesToHex(msgHash);

    if (!renderKey()) {
      verdict.className = 'verdict bad';
      verdictBadge.textContent = '✗ Invalid private key';
      verdictDetail.textContent = 'Enter a number or hex key between 1 and n − 1.';
      partR.textContent = 'r: —';
      partS.textContent = 's: —';
      return;
    }

    const rawSig = sigIn.value.trim().replace(/\s+/g, '');
    sigMeta.textContent = `${rawSig.length} hex chars (${rawSig.length / 2} bytes)`;

    if (rawSig.length !== 128 || !/^[0-9a-fA-F]{128}$/.test(rawSig)) {
      partR.textContent = 'r: (need 128 hex chars = 64 bytes)';
      partS.textContent = 's: —';
      verdict.className = 'verdict bad';
      verdictBadge.textContent = '✗ Invalid signature';
      verdictDetail.textContent = 'A compact signature must be exactly 64 bytes (128 hex characters).';
      return;
    }

    const sigBytes = hexToBytes(rawSig);
    const rHex = rawSig.slice(0, 64);
    const sHex = rawSig.slice(64, 128);
    partR.textContent = `${state.scheme === 'ecdsa' ? 'r' : 'R.x'}: ${rHex}`;
    partS.textContent = `s: ${sHex}`;

    let ok = false;
    try {
      if (state.scheme === 'ecdsa') {
        const r = bytesToBigint(sigBytes.subarray(0, 32));
        const s = bytesToBigint(sigBytes.subarray(32, 64));
        ok = verify({ r, s }, msgHash, currentPubBytes());
      } else {
        ok = schnorrVerify(sigBytes, msgHash, currentPubBytes());
      }
    } catch {
      ok = false;
    }

    verdict.className = `verdict ${ok ? 'ok' : 'bad'}`;
    if (ok) {
      verdictBadge.textContent = '✓ Valid signature';
      verdictDetail.textContent = state.scheme === 'ecdsa'
        ? 'Verified with only the public key Q: (u₁·G + u₂·Q).x mod n === r.'
        : 'Verified with only the x-only public key P: R = s·G − e·P has even y and R.x === r.';
    } else {
      verdictBadge.textContent = '✗ Invalid signature';
      if (msgIn.value !== state.lastSignedMsg && rawSig === state.lastSignedSig) {
        verdictDetail.textContent = 'The message changed after signing, so its SHA-256 hash z no longer matches this signature.';
      } else if (rawSig !== state.lastSignedSig) {
        verdictDetail.textContent = 'At least one bit of the signature was altered — the curve equation fails immediately.';
      } else {
        verdictDetail.textContent = 'This signature was not produced by the current key/scheme for this message.';
      }
    }
  }

  ecdsaBtn.addEventListener('click', () => {
    state.scheme = 'ecdsa';
    updateSchemeButtons();
    doSign();
  });
  schnorrBtn.addEventListener('click', () => {
    state.scheme = 'schnorr';
    updateSchemeButtons();
    doSign();
  });
  key1Btn.addEventListener('click', () => {
    keyIn.value = '1';
    doSign();
  });
  randKeyBtn.addEventListener('click', () => {
    const d = 1n + randomBigIntBelow(secp256k1.n - 1n);
    keyIn.value = bytesToHex(bigintToBytes(d, 32));
    doSign();
  });
  signBtn.addEventListener('click', doSign);
  tamperMsgBtn.addEventListener('click', () => {
    msgIn.value = msgIn.value + '.';
    verifyNow();
  });
  flipBtn.addEventListener('click', () => {
    const s = sigIn.value.trim().replace(/\s+/g, '');
    if (!/^[0-9a-fA-F]{128}$/.test(s)) return;
    const idx = 127; // last hex nibble
    const flipped = ((parseInt(s[idx], 16) ^ 1) & 0xf).toString(16);
    sigIn.value = s.slice(0, idx) + flipped;
    verifyNow();
  });
  restoreBtn.addEventListener('click', () => {
    sigIn.value = state.lastSignedSig;
    msgIn.value = state.lastSignedMsg;
    verifyNow();
  });

  keyIn.addEventListener('input', verifyNow);
  msgIn.addEventListener('input', verifyNow);
  sigIn.addEventListener('input', verifyNow);

  updateSchemeButtons();
  doSign();
}
