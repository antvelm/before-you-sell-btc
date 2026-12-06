/**
 * Widget: schnorr-aggregation. Interactive 2-of-2 Schnorr key and signature aggregation
 * explorer on both the readable toyCurve (F_97, n = 79) and real 256-bit secp256k1 (verified
 * with real BIP-340 schnorrVerify!). Shows MuSig2 rogue-key protection coefficients.
 */
import { toyCurve, secp256k1, scalarMult, pointAdd, pointEquals } from '../lib/ec.js';
import { schnorrVerify } from '../lib/schnorr.js';
import { sha256, taggedHash } from '../lib/hash.js';
import { mod, randomBigIntBelow } from '../lib/modmath.js';
import { utf8ToBytes, bytesToHex, bigintToBytes, bytesToBigint, concatBytes } from '../lib/bytes.js';

const STYLE_ID = 'w-schnorr-agg-style';
const CSS = `
.w-sagg .warn-banner {
  background: var(--c-danger-bg);
  border: 1px solid color-mix(in srgb, var(--c-danger) 40%, transparent);
  border-radius: 8px;
  padding: .5rem .75rem;
  font-size: .88rem;
  margin-bottom: .8rem;
}
.w-sagg .warn-banner strong { color: var(--c-danger); }
.w-sagg .tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .65rem; }
.w-sagg .tabs button[aria-pressed="true"] {
  background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical);
}
.w-sagg .parties { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; margin-top: .75rem; }
.w-sagg .card {
  border: 1px solid var(--border); border-radius: 8px; padding: .75rem .85rem; background: var(--bg);
}
.w-sagg .card.joint {
  margin-top: .75rem;
  border: 2px solid var(--c-pq);
  background: var(--c-pq-bg);
}
.w-sagg .card h3 { margin: 0 0 .45rem; font-size: .96rem; }
.w-sagg .kv { display: grid; gap: .3rem; font-family: var(--font-mono); font-size: .82rem; margin-top: .45rem; }
.w-sagg .kv .row { background: var(--bg-sunk); padding: .35rem .55rem; border-radius: 6px; overflow-wrap: anywhere; }
.w-sagg .card.joint .kv .row { background: var(--bg-elev); }
.w-sagg .kv .lbl { color: var(--fg-muted); font-weight: 700; margin-right: .3rem; }
.w-sagg .num-row { display: flex; flex-wrap: wrap; gap: .5rem .85rem; align-items: center; }
.w-sagg .num-row label { display: inline-flex; align-items: center; gap: .4rem; font-size: .88rem; }
.w-sagg .num-row input[type="number"] { width: 4.5rem; }
.w-sagg input.msg-in {
  width: 16rem; max-width: 100%; font-family: var(--font-mono); font-size: .86rem;
}
.w-sagg .rogue-note {
  margin-top: .75rem; padding: .65rem .85rem; border-radius: 8px; font-size: .88rem;
  border: 1px solid var(--border); background: var(--bg);
}
.w-sagg .rogue-note.warn {
  background: var(--c-danger-bg);
  border-color: color-mix(in srgb, var(--c-danger) 40%, transparent);
}
.w-sagg .compare {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .6rem; margin-top: .75rem; font-size: .86rem;
}
.w-sagg .compare > div {
  border: 1px solid var(--border); border-radius: 8px; padding: .6rem .75rem; background: var(--bg);
}
@media (max-width: 640px) {
  .w-sagg .parties, .w-sagg .compare { grid-template-columns: 1fr; }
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

const bytes32 = (x) => bigintToBytes(x, 32);
const fmtPt = (P, isToy) => {
  if (!P) return '∞';
  if (isToy) return `(${P.x}, ${P.y})`;
  const hx = bytesToHex(bytes32(P.x));
  return `x = ${hx.slice(0, 14)}…${hx.slice(-8)} (${P.y % 2n === 0n ? 'even y' : 'odd y'})`;
};
const fmtScalar = (v, isToy) => (isToy ? String(v) : `${bytesToHex(bytes32(v)).slice(0, 16)}…`);

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wsagg${++uid}`;

  const state = {
    mode: 'toy',       // 'toy' | 'secp'
    musig2: true,      // true = MuSig2 coefficients a1, a2; false = naive sum
    toy: { d1: 17n, k1: 23n, d2: 31n, k2: 41n },
    secp: {
      d1: 0x1111111111111111111111111111111111111111111111111111111111111111n,
      k1: 0x2222222222222222222222222222222222222222222222222222222222222222n,
      d2: 0x3333333333333333333333333333333333333333333333333333333333333333n,
      k2: 0x4444444444444444444444444444444444444444444444444444444444444444n,
    },
  };

  const warn = el('div', { class: 'warn-banner', role: 'note' },
    el('strong', { text: '⚠ Demo only: ' }),
    'Interactive Schnorr multisig playground. Never use these keys for real funds.');

  const toyBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', text: 'Toy curve (F₉₇, n = 79)' });
  const secpBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Real secp256k1 (BIP-340)' });
  const musigBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'true', text: 'MuSig2 coefficients (rogue-key safe)' });
  const naiveBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Naive sum P₁ + P₂' });

  const msgIn = el('input', { type: 'text', id: `${id}-msg`, class: 'msg-in', value: '2-of-2 vault spend: 1 BTC → Carol', autocomplete: 'off' });
  const randBtn = el('button', { type: 'button', class: 'btn primary', text: 'Randomize keys & nonces' });

  const ctrlRow = el('div', { class: 'controls' },
    el('label', { for: `${id}-msg` }, 'Message', msgIn),
    randBtn);

  // Toy numeric inputs for Alice & Bob
  const d1In = el('input', { type: 'number', id: `${id}-d1`, min: 1, max: 78, value: '17', inputmode: 'numeric' });
  const k1In = el('input', { type: 'number', id: `${id}-k1`, min: 1, max: 78, value: '23', inputmode: 'numeric' });
  const d2In = el('input', { type: 'number', id: `${id}-d2`, min: 1, max: 78, value: '31', inputmode: 'numeric' });
  const k2In = el('input', { type: 'number', id: `${id}-k2`, min: 1, max: 78, value: '41', inputmode: 'numeric' });

  const aliceNumRow = el('div', { class: 'num-row' },
    el('label', { for: `${id}-d1` }, 'd₁', d1In),
    el('label', { for: `${id}-k1` }, 'k₁', k1In));
  const bobNumRow = el('div', { class: 'num-row' },
    el('label', { for: `${id}-d2` }, 'd₂', d2In),
    el('label', { for: `${id}-k2` }, 'k₂', k2In));

  const aliceKv = el('div', { class: 'kv' });
  const bobKv = el('div', { class: 'kv' });
  const jointKv = el('div', { class: 'kv' });
  const jointTitle = el('h3');
  const rogueNote = el('div', { class: 'rogue-note' });

  const aliceCard = el('div', { class: 'card' }, el('h3', { text: 'Alice (Signer 1)' }), aliceNumRow, aliceKv);
  const bobCard = el('div', { class: 'card' }, el('h3', { text: 'Bob (Signer 2)' }), bobNumRow, bobKv);
  const jointCard = el('div', { class: 'card joint', 'aria-live': 'polite' }, jointTitle, jointKv);

  const compare = el('div', { class: 'compare' },
    el('div', {},
      el('strong', { text: 'Legacy 2-of-2 ECDSA multisig' }),
      el('p', { style: 'margin:.3rem 0 0', text: '2 public keys + 2 DER signatures (~210 bytes). Every observer on Earth can tell it is a 2-of-2 multisig.' })),
    el('div', {},
      el('strong', { text: 'Taproot 2-of-2 Schnorr (MuSig2)' }),
      el('p', { style: 'margin:.3rem 0 0', text: '1 joint public key (32 bytes) + 1 signature (64 bytes). Indistinguishable on-chain from a single person!' })));

  host.append(el('div', { class: 'w-sagg' },
    warn,
    el('div', { class: 'tabs', role: 'group', 'aria-label': 'Curve choice' }, toyBtn, secpBtn),
    el('div', { class: 'tabs', role: 'group', 'aria-label': 'Aggregation method' }, musigBtn, naiveBtn),
    ctrlRow,
    el('div', { class: 'parties' }, aliceCard, bobCard),
    jointCard,
    rogueNote,
    compare));

  function clampToy(v, fallback) {
    const x = Math.round(Number(v));
    if (!Number.isFinite(x)) return fallback;
    return BigInt(Math.max(1, Math.min(78, x)));
  }

  function render() {
    const isToy = state.mode === 'toy';
    const curve = isToy ? toyCurve : secp256k1;
    const { n, G } = curve;

    aliceNumRow.hidden = !isToy;
    bobNumRow.hidden = !isToy;

    const src = isToy ? state.toy : state.secp;
    const d1 = src.d1, k1 = src.k1, d2 = src.d2, k2 = src.k2;

    const P1 = scalarMult(curve, d1, G);
    const P2 = scalarMult(curve, d2, G);

    // MuSig2-style coefficients a1, a2 = H(L || P_i) mod n (or 1 for naive sum)
    let a1 = 1n, a2 = 1n;
    if (state.musig2) {
      const p1Bytes = isToy ? utf8ToBytes(`${P1.x},${P1.y}`) : bytes32(P1.x);
      const p2Bytes = isToy ? utf8ToBytes(`${P2.x},${P2.y}`) : bytes32(P2.x);
      const L = taggedHash('KeyAgg list', p1Bytes, p2Bytes);
      a1 = mod(bytesToBigint(taggedHash('KeyAgg coeff', L, p1Bytes)), n) || 1n;
      a2 = mod(bytesToBigint(taggedHash('KeyAgg coeff', L, p2Bytes)), n) || 1n;
    }

    const P = pointAdd(curve, scalarMult(curve, a1, P1), scalarMult(curve, a2, P2));
    const R1 = scalarMult(curve, k1, G);
    const R2 = scalarMult(curve, k2, G);
    const R = pointAdd(curve, R1, R2);

    if (!P || !R) {
      jointTitle.textContent = '⚠ Hit point at infinity ∞ — tweak one key or nonce!';
      jointKv.replaceChildren(el('div', { class: 'row', text: 'P₁ + P₂ = ∞ or R₁ + R₂ = ∞ (degenerate choice on tiny curve). Pick another number!' }));
      return;
    }

    // For real BIP-340 secp256k1, x-only keys and R require even y; if odd, signers negate their scalars.
    const msgHash = sha256(utf8ToBytes(msgIn.value));
    let d1Eff = d1, d2Eff = d2, k1Eff = k1, k2Eff = k2;
    let Pnorm = P, Rnorm = R;
    if (!isToy) {
      if (P.y % 2n !== 0n) {
        d1Eff = mod(-d1Eff, n);
        d2Eff = mod(-d2Eff, n);
        Pnorm = { x: P.x, y: curve.p - P.y };
      }
      if (R.y % 2n !== 0n) {
        k1Eff = mod(-k1Eff, n);
        k2Eff = mod(-k2Eff, n);
        Rnorm = { x: R.x, y: curve.p - R.y };
      }
    }

    const e = isToy
      ? (mod(bytesToBigint(sha256(utf8ToBytes(`${Rnorm.x},${Rnorm.y},${Pnorm.x},${Pnorm.y},${msgIn.value}`))), n) || 1n)
      : mod(bytesToBigint(taggedHash('BIP0340/challenge', bytes32(Rnorm.x), bytes32(Pnorm.x), msgHash)), n);

    const s1 = mod(k1Eff + e * mod(a1 * d1Eff, n), n);
    const s2 = mod(k2Eff + e * mod(a2 * d2Eff, n), n);
    const s = mod(s1 + s2, n);

    // Verify!
    let verified = false;
    let lhs = null, rhs = null;
    if (isToy) {
      lhs = scalarMult(curve, s, G);
      rhs = pointAdd(curve, Rnorm, scalarMult(curve, e, Pnorm));
      verified = pointEquals(lhs, rhs);
    } else {
      const sig64 = concatBytes(bytes32(Rnorm.x), bytes32(s));
      verified = schnorrVerify(sig64, msgHash, bytes32(Pnorm.x));
    }

    aliceKv.replaceChildren(
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Secret d₁, k₁:' }), `${fmtScalar(d1, isToy)}, ${fmtScalar(k1, isToy)}`),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Pubkey P₁ = d₁·G:' }), fmtPt(P1, isToy)),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Nonce R₁ = k₁·G:' }), fmtPt(R1, isToy)),
      ...(state.musig2 ? [el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Coeff a₁:' }), fmtScalar(a1, isToy))] : []),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Partial sig s₁:' }), fmtScalar(s1, isToy)));

    bobKv.replaceChildren(
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Secret d₂, k₂:' }), `${fmtScalar(d2, isToy)}, ${fmtScalar(k2, isToy)}`),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Pubkey P₂ = d₂·G:' }), fmtPt(P2, isToy)),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Nonce R₂ = k₂·G:' }), fmtPt(R2, isToy)),
      ...(state.musig2 ? [el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Coeff a₂:' }), fmtScalar(a2, isToy))] : []),
      el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Partial sig s₂:' }), fmtScalar(s2, isToy)));

    jointTitle.textContent = verified
      ? `✓ Combined 2-of-2 signature verified as ONE single-key signature!`
      : '✗ Verification failed';

    const jointRows = [
      el('div', { class: 'row' },
        el('span', { class: 'lbl', text: state.musig2 ? 'Joint pubkey P = a₁·P₁ + a₂·P₂:' : 'Joint pubkey P = P₁ + P₂:' }),
        fmtPt(Pnorm, isToy)),
      el('div', { class: 'row' },
        el('span', { class: 'lbl', text: 'Joint nonce R = R₁ + R₂:' }),
        fmtPt(Rnorm, isToy)),
      el('div', { class: 'row' },
        el('span', { class: 'lbl', text: 'Challenge e = H(R ‖ P ‖ m):' }),
        fmtScalar(e, isToy)),
      el('div', { class: 'row' },
        el('span', { class: 'lbl', text: 'Combined s = (s₁ + s₂) mod n:' }),
        isToy ? `(${s1} + ${s2}) mod 79 = ${s}` : bytesToHex(bytes32(s))),
    ];

    if (isToy) {
      jointRows.push(el('div', { class: 'row' },
        el('span', { class: 'lbl', text: 'Verifier checks s·G ≟ R + e·P:' }),
        `${fmtPt(lhs, true)} === ${fmtPt(rhs, true)}  ✓`));
    } else {
      const sig64 = bytesToHex(concatBytes(bytes32(Rnorm.x), bytes32(s)));
      jointRows.push(el('div', { class: 'row' },
        el('span', { class: 'lbl', text: 'Real BIP-340 64-byte sig (R.x ‖ s):' }),
        `${sig64.slice(0, 32)}…${sig64.slice(-16)} → schnorrVerify() === true ✓`));
    }
    jointKv.replaceChildren(...jointRows);

    if (state.musig2) {
      rogueNote.className = 'rogue-note';
      rogueNote.innerHTML = '<strong>✓ Rogue-key protection (MuSig2):</strong> Because each public key is multiplied by <code>aᵢ = H(L ‖ Pᵢ)</code> before adding, Bob cannot wait for Alice\'s <code>P₁</code> and craft a fake key <code>P₂ = d₂·G − P₁</code> to cancel her out.';
    } else {
      rogueNote.className = 'rogue-note warn';
      rogueNote.innerHTML = '<strong>⚠ Why real wallets don\'t use naive P₁ + P₂:</strong> If Bob sees Alice\'s <code>P₁</code> first, he can claim his public key is <code>P₂ = d₂·G − P₁</code>. Then <code>P₁ + P₂ = d₂·G</code> — Bob steals the whole joint wallet alone! Switch to <em>MuSig2 coefficients</em> to see the fix.';
    }
  }

  toyBtn.addEventListener('click', () => {
    state.mode = 'toy';
    toyBtn.setAttribute('aria-pressed', 'true');
    secpBtn.setAttribute('aria-pressed', 'false');
    render();
  });
  secpBtn.addEventListener('click', () => {
    state.mode = 'secp';
    toyBtn.setAttribute('aria-pressed', 'false');
    secpBtn.setAttribute('aria-pressed', 'true');
    render();
  });
  musigBtn.addEventListener('click', () => {
    state.musig2 = true;
    musigBtn.setAttribute('aria-pressed', 'true');
    naiveBtn.setAttribute('aria-pressed', 'false');
    render();
  });
  naiveBtn.addEventListener('click', () => {
    state.musig2 = false;
    musigBtn.setAttribute('aria-pressed', 'false');
    naiveBtn.setAttribute('aria-pressed', 'true');
    render();
  });
  randBtn.addEventListener('click', () => {
    if (state.mode === 'toy') {
      const r = () => 1n + randomBigIntBelow(78n);
      state.toy = { d1: r(), k1: r(), d2: r(), k2: r() };
      d1In.value = String(state.toy.d1);
      k1In.value = String(state.toy.k1);
      d2In.value = String(state.toy.d2);
      k2In.value = String(state.toy.k2);
    } else {
      const r = () => 1n + randomBigIntBelow(secp256k1.n - 1n);
      state.secp = { d1: r(), k1: r(), d2: r(), k2: r() };
    }
    render();
  });

  const onToyInput = () => {
    state.toy.d1 = clampToy(d1In.value, 17n);
    state.toy.k1 = clampToy(k1In.value, 23n);
    state.toy.d2 = clampToy(d2In.value, 31n);
    state.toy.k2 = clampToy(k2In.value, 41n);
    render();
  };
  [d1In, k1In, d2In, k2In].forEach((inp) => inp.addEventListener('input', onToyInput));
  msgIn.addEventListener('input', render);

  render();
}
