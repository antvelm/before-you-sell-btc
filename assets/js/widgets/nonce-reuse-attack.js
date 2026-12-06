/**
 * Widget: nonce-reuse-attack. Demonstrates the Sony PS3 (2010) / Android wallet (2013)
 * ECDSA nonce-reuse disaster on real secp256k1 using sign() and recoverPrivateKeyFromNonceReuse().
 */
import { sign, getPublicKey, recoverPrivateKeyFromNonceReuse } from '../lib/ecdsa.js';
import { sha256 } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex, bigintToBytes, bytesToBigint } from '../lib/bytes.js';
import { secp256k1 } from '../lib/ec.js';
import { mod, modInverse, randomBigIntBelow } from '../lib/modmath.js';

const STYLE_ID = 'w-nonce-style';
const CSS = `
.w-nonce .warn-banner {
  background: var(--c-danger-bg);
  border: 1px solid color-mix(in srgb, var(--c-danger) 40%, transparent);
  border-radius: 8px;
  padding: .5rem .75rem;
  font-size: .88rem;
  margin-bottom: .85rem;
}
.w-nonce .warn-banner strong { color: var(--c-danger); }
.w-nonce .mode-bar { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .75rem; }
.w-nonce .mode-bar button[aria-pressed="true"].bad-mode {
  background: var(--c-danger-bg); border-color: var(--c-danger); color: var(--c-danger);
}
.w-nonce .mode-bar button[aria-pressed="true"].safe-mode {
  background: var(--c-pq-bg); border-color: var(--c-pq); color: var(--c-pq);
}
.w-nonce .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; margin-top: .75rem; }
.w-nonce .card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .85rem;
  background: var(--bg);
}
.w-nonce .card h3 { margin: 0 0 .45rem; font-size: .95rem; }
.w-nonce input.msg-in {
  width: 100%;
  font-family: var(--font-mono);
  font-size: .86rem;
  min-height: 2.75rem;
  padding: .4rem .55rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--fg);
}
.w-nonce .kv { margin: .5rem 0 0; font-family: var(--font-mono); font-size: .8rem; display: grid; gap: .35rem; }
.w-nonce .kv .row { background: var(--bg-sunk); padding: .35rem .55rem; border-radius: 6px; overflow-wrap: anywhere; }
.w-nonce .kv .row.same-r {
  background: var(--c-danger-bg);
  border: 1px solid color-mix(in srgb, var(--c-danger) 50%, transparent);
}
.w-nonce .kv .lbl { color: var(--fg-muted); font-weight: 700; margin-right: .3rem; }
.w-nonce .kv .same-r .lbl { color: var(--c-danger); }
.w-nonce .pill {
  display: inline-block; font-family: var(--font-ui); font-size: .78rem; font-weight: 700;
  padding: .15rem .5rem; border-radius: 999px; margin-left: .4rem;
}
.w-nonce .pill.danger { background: var(--c-danger-bg); color: var(--c-danger); border: 1px solid var(--c-danger); }
.w-nonce .pill.safe { background: var(--c-pq-bg); color: var(--c-pq); border: 1px solid var(--c-pq); }
.w-nonce .victim-box {
  border: 1px solid var(--border); border-radius: 8px; padding: .7rem .85rem; background: var(--bg);
}
.w-nonce .steps {
  margin-top: .85rem;
  border-radius: 8px;
  padding: .85rem 1rem;
  border: 2px solid var(--border);
  background: var(--bg);
}
.w-nonce .steps.stolen { border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-nonce .steps.blocked { border-color: var(--c-pq); background: var(--c-pq-bg); }
.w-nonce .steps h4 { margin: 0 0 .5rem; font-size: 1rem; }
.w-nonce .steps ol { margin: 0; padding-left: 1.2rem; display: grid; gap: .45rem; font-size: .92rem; }
.w-nonce .steps code { background: var(--bg-elev); }
@media (max-width: 680px) {
  .w-nonce .pair { grid-template-columns: 1fr; }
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

const hex32 = (n) => bytesToHex(bigintToBytes(n, 32));
const shortHex = (h) => `${h.slice(0, 14)}…${h.slice(-10)}`;

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wnonce${++uid}`;

  const state = {
    reuse: true,
    victimPriv: 0x00000000000000000000000000000000000000000000000000000000c0ffee42n,
    reusedK: 0x0000000000000000000000000000000000000000000000000000000000000004n, // chosen by fair dice roll!
    revealSecret: false,
    sig1: null,
    sig2: null,
    h1: null,
    h2: null,
    recovered: null,
  };

  const warn = el('div', { class: 'warn-banner', role: 'note' },
    el('strong', { text: '⚠ Educational attack demo: ' }),
    'Never use these keys for real funds. Real wallets use RFC 6979 deterministic nonces.');

  const reuseBtn = el('button', { type: 'button', class: 'btn bad-mode', 'aria-pressed': 'true', text: '⚠ Reuse nonce k (PS3 bug)' });
  const safeBtn = el('button', { type: 'button', class: 'btn safe-mode', 'aria-pressed': 'false', text: '✓ Fresh RFC 6979 nonces (safe)' });
  const newVictimBtn = el('button', { type: 'button', class: 'btn', text: 'New random victim key' });
  const revealBtn = el('button', { type: 'button', class: 'btn', text: 'Peek at victim secret d' });

  const modeBar = el('div', { class: 'mode-bar', role: 'group', 'aria-label': 'Nonce mode' },
    reuseBtn, safeBtn, newVictimBtn, revealBtn);

  const victimPubEl = el('div', { class: 'row' });
  const victimPrivEl = el('div', { class: 'row' });
  const victimBox = el('div', { class: 'victim-box' },
    el('strong', { text: 'Victim wallet (attacker only sees the public key + two signatures)' }),
    el('div', { class: 'kv' }, victimPubEl, victimPrivEl));

  const m1In = el('input', { type: 'text', id: `${id}-m1`, class: 'msg-in', value: 'Update PS3 firmware v3.55', autocomplete: 'off' });
  const m2In = el('input', { type: 'text', id: `${id}-m2`, class: 'msg-in', value: 'Run homebrew Linux on PS3', autocomplete: 'off' });
  const sig1Kv = el('div', { class: 'kv' });
  const sig2Kv = el('div', { class: 'kv' });

  const card1 = el('div', { class: 'card' },
    el('h3', {}, el('label', { for: `${id}-m1`, text: 'Signature 1 (Message 1)' })),
    m1In, sig1Kv);
  const card2 = el('div', { class: 'card' },
    el('h3', {}, el('label', { for: `${id}-m2`, text: 'Signature 2 (Message 2)' })),
    m2In, sig2Kv);

  const recoverBtn = el('button', { type: 'button', class: 'btn primary', text: 'Recover private key from signatures!' });
  const actionRow = el('div', { class: 'controls', style: 'margin-top:.85rem' }, recoverBtn);
  const stepsEl = el('div', { class: 'steps', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-nonce' },
    warn, modeBar, victimBox, el('div', { class: 'pair' }, card1, card2), actionRow, stepsEl));

  function signBoth() {
    state.h1 = sha256(utf8ToBytes(m1In.value));
    state.h2 = sha256(utf8ToBytes(m2In.value));
    const opts = state.reuse ? { k: state.reusedK } : {};
    state.sig1 = sign(state.h1, state.victimPriv, opts);
    state.sig2 = sign(state.h2, state.victimPriv, opts);
    state.recovered = null;
    renderCards();
    renderResultPlaceholder();
  }

  function renderVictim() {
    const pubHex = bytesToHex(getPublicKey(state.victimPriv, true));
    victimPubEl.replaceChildren(el('span', { class: 'lbl', text: 'Public key Q (known): ' }), pubHex);
    const privHex = hex32(state.victimPriv);
    victimPrivEl.replaceChildren(
      el('span', { class: 'lbl', text: 'Secret key d (hidden): ' }),
      state.revealSecret ? privHex : '•••••••••••••••••••••••••••••••• (click "Peek" or run attack)');
    revealBtn.textContent = state.revealSecret ? 'Hide victim secret d' : 'Peek at victim secret d';
  }

  function renderCards() {
    renderVictim();
    const sameR = state.sig1.r === state.sig2.r;
    const badge = sameR
      ? el('span', { class: 'pill danger', text: '⚠ SAME r!' })
      : el('span', { class: 'pill safe', text: '✓ Different r' });
    const badge2 = badge.cloneNode(true);

    sig1Kv.replaceChildren(
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'z₁:' }), bytesToHex(state.h1)),
      el('div', { class: `row ${sameR ? 'same-r' : ''}` }, el('span', { class: 'lbl', text: 'r₁:' }), hex32(state.sig1.r), badge),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 's₁:' }), hex32(state.sig1.s)));

    sig2Kv.replaceChildren(
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'z₂:' }), bytesToHex(state.h2)),
      el('div', { class: `row ${sameR ? 'same-r' : ''}` }, el('span', { class: 'lbl', text: 'r₂:' }), hex32(state.sig2.r), badge2),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 's₂:' }), hex32(state.sig2.s)));
  }

  function renderResultPlaceholder() {
    stepsEl.className = 'steps';
    stepsEl.replaceChildren(
      el('h4', { text: 'Attacker workbench' }),
      el('p', {
        style: 'margin:0;font-size:.92rem',
        text: state.reuse
          ? 'Notice that r₁ and r₂ are identical — a dead giveaway that the same nonce k was reused. Press "Recover private key from signatures!" to extract the secret d with two lines of arithmetic.'
          : 'With RFC 6979 enabled, each message gets a fresh unpredictable nonce, so r₁ ≠ r₂. Press the button anyway to see why the attack fails.',
      }));
  }

  function runAttack() {
    const pub = getPublicKey(state.victimPriv, true);
    if (state.sig1.r !== state.sig2.r) {
      stepsEl.className = 'steps blocked';
      stepsEl.replaceChildren(
        el('h4', { text: '✓ Attack blocked — r₁ ≠ r₂' }),
        el('p', {
          style: 'margin:0;font-size:.92rem',
          text: 'Because the two signatures used different nonces (k₁ ≠ k₂), subtracting s₁ and s₂ no longer cancels anything. The attacker has 2 equations and 3 unknowns (d, k₁, k₂) — completely unsolvable.',
        }));
      return;
    }
    const z1 = bytesToBigint(state.h1);
    const z2 = bytesToBigint(state.h2);
    if (mod(z1 - z2, secp256k1.n) === 0n) {
      stepsEl.className = 'steps';
      stepsEl.replaceChildren(
        el('h4', { text: 'Need two distinct messages' }),
        el('p', {
          style: 'margin:0;font-size:.92rem',
          text: 'Both messages are identical (z₁ = z₂), so s₁ − s₂ = 0 and the two signatures are the exact same equation. Change even one letter in Message 2 and try again!',
        }));
      return;
    }

    const t0 = performance.now();
    const { privateKey, k } = recoverPrivateKeyFromNonceReuse(
      state.sig1, state.sig2, state.h1, state.h2, { publicKey: pub }
    );
    const elapsed = (performance.now() - t0).toFixed(2);
    const exactMatch = privateKey === state.victimPriv;
    const lowSFlipped = mod((z1 - z2) * modInverse(mod(state.sig1.s - state.sig2.s, secp256k1.n), secp256k1.n), secp256k1.n) !== k;

    stepsEl.className = 'steps stolen';
    const list = el('ol', {},
      el('li', {},
        'Spotted identical ', el('code', { text: `r = ${shortHex(hex32(state.sig1.r))}` }),
        ' in both signatures ⇒ same nonce ', el('code', { text: 'k' }), ' was reused.'),
      el('li', {},
        'Eliminated ', el('code', { text: 'd' }), ' by subtracting the signing equations: ',
        el('code', { text: lowSFlipped ? 'k = (z₁ − z₂) · (s₁ + s₂)⁻¹ mod n' : 'k = (z₁ − z₂) · (s₁ − s₂)⁻¹ mod n' }),
        lowSFlipped ? ' (low-S flipped the sign of s₂)' : '',
        ' ⇒ ', el('code', { text: `k = ${hex32(k)}` })),
      el('li', {},
        'Plugged ', el('code', { text: 'k' }), ' back in: ',
        el('code', { text: 'd = (s₁·k − z₁) · r⁻¹ mod n' }),
        ' ⇒ ', el('code', { text: `d = ${hex32(privateKey)}` })),
      el('li', {},
        exactMatch
          ? `✓ Exact 256-bit match with victim's secret key! Recovered in ${elapsed} ms — no quantum computer required.`
          : '✗ Mismatch (unexpected).'));

    state.revealSecret = true;
    renderVictim();
    stepsEl.replaceChildren(el('h4', { text: '✗ Private key completely stolen!' }), list);
  }

  reuseBtn.addEventListener('click', () => {
    state.reuse = true;
    reuseBtn.setAttribute('aria-pressed', 'true');
    safeBtn.setAttribute('aria-pressed', 'false');
    signBoth();
  });
  safeBtn.addEventListener('click', () => {
    state.reuse = false;
    reuseBtn.setAttribute('aria-pressed', 'false');
    safeBtn.setAttribute('aria-pressed', 'true');
    signBoth();
  });
  newVictimBtn.addEventListener('click', () => {
    state.victimPriv = 1n + randomBigIntBelow(secp256k1.n - 1n);
    state.reusedK = 1n + randomBigIntBelow(secp256k1.n - 1n);
    state.revealSecret = false;
    signBoth();
  });
  revealBtn.addEventListener('click', () => {
    state.revealSecret = !state.revealSecret;
    renderVictim();
  });
  m1In.addEventListener('input', signBoth);
  m2In.addEventListener('input', signBoth);
  recoverBtn.addEventListener('click', runAttack);

  signBoth();
}
