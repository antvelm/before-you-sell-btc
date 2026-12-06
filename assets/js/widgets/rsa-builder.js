/**
 * Widget: rsa-builder. Interactive toy RSA key builder.
 * Lets learners pick classic or custom small primes (p, q) and exponent e (or generate
 * random toy primes), computes n = p*q, phi = (p-1)(q-1), and d = e^-1 mod phi using
 * real BigInt library functions, and clearly separates Public Key vs. Private Key.
 */
import { rsaKeygen } from '../lib/rsa.js';
import { isProbablePrime, gcd, bitLength } from '../lib/modmath.js';

const STYLE_ID = 'w-rsab-style';
const CSS = `
.w-rsab { display: grid; gap: .85rem; }
.w-rsab .warn-strip {
  font-size: .86rem; font-weight: 650; padding: .45rem .7rem; border-radius: 6px;
  background: var(--c-danger-bg); border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent);
  color: var(--c-danger);
}
.w-rsab .presets { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
.w-rsab .presets .btn { font-size: .88rem; padding: .3rem .65rem; }
.w-rsab .inputs { display: flex; flex-wrap: wrap; gap: .6rem 1rem; align-items: flex-end; }
.w-rsab .field { display: grid; gap: .2rem; font-size: .9rem; }
.w-rsab .field label { font-weight: 600; color: var(--fg-muted); font-size: .84rem; }
.w-rsab .field input { width: 8rem; }
.w-rsab .err {
  font-size: .9rem; font-weight: 600; padding: .55rem .75rem; border-radius: 8px;
  background: var(--c-danger-bg); border: 1px solid var(--c-danger); color: var(--c-danger);
}
.w-rsab .steps {
  display: grid; gap: .45rem; background: var(--bg-sunk); border: 1px solid var(--border);
  border-radius: 8px; padding: .75rem .9rem; font-size: .92rem;
}
.w-rsab .step { display: grid; grid-template-columns: auto 1fr; gap: .15rem .65rem; align-items: baseline; }
.w-rsab .step-num {
  font-family: var(--font-mono); font-size: .78rem; font-weight: 700;
  width: 1.5rem; height: 1.5rem; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: var(--bg-elev); border: 1px solid var(--border); color: var(--fg-muted);
}
.w-rsab .step-body { font-family: var(--font-mono); overflow-wrap: anywhere; }
.w-rsab .step-body small { font-family: var(--font-ui); color: var(--fg-muted); display: block; font-size: .82rem; }
.w-rsab .keys { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .8rem; }
.w-rsab .key-card {
  border: 1px solid var(--border); border-radius: 8px; padding: .8rem .9rem; background: var(--bg);
  display: grid; gap: .4rem;
}
.w-rsab .key-card.pub { border-top: 4px solid var(--c-classical); }
.w-rsab .key-card.priv { border-top: 4px solid var(--c-danger); }
.w-rsab .key-card h4 { margin: 0; font-size: .98rem; display: flex; align-items: center; gap: .4rem; flex-wrap: wrap; }
.w-rsab .badge {
  font-size: .72rem; font-weight: 700; padding: .08rem .4rem; border-radius: 999px; border: 1px solid currentColor;
}
.w-rsab .badge.pub { color: var(--c-classical); background: var(--c-classical-bg); }
.w-rsab .badge.priv { color: var(--c-danger); background: var(--c-danger-bg); }
.w-rsab .kv { font-family: var(--font-mono); font-size: .9rem; margin: 0; overflow-wrap: anywhere; }
@media (max-width: 620px) {
  .w-rsab .keys { grid-template-columns: 1fr; }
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

function parsePosBigInt(str) {
  const s = String(str).trim();
  if (!/^\d+$/.test(s)) return null;
  const v = BigInt(s);
  return v > 0n ? v : null;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wrsab${++uid}`;

  const warn = el('div', { class: 'warn-strip', role: 'note' },
    '⚠ Educational toy RSA (no padding, tiny keys). Never use these keys for real funds.');

  const pIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-p`, value: '61' });
  const qIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-q`, value: '53' });
  const eIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-e`, value: '17' });

  const presets = el('div', { class: 'presets', role: 'group', 'aria-label': 'Prime presets' },
    el('span', { class: 'muted', text: 'Presets:' }));
  const PRESET_LIST = [
    { label: 'Classic (61, 53)', p: 61, q: 53, e: 17 },
    { label: 'Tiny (17, 23)', p: 17, q: 23, e: 3 },
    { label: 'Medium (101, 113)', p: 101, q: 113, e: 65537 },
    { label: 'Random 24-bit', bits: 24 },
    { label: 'Random 32-bit', bits: 32 },
  ];
  for (const item of PRESET_LIST) {
    const b = el('button', { type: 'button', class: 'btn', text: item.label });
    b.addEventListener('click', () => {
      if (item.bits) {
        const k = rsaKeygen({ bits: item.bits });
        pIn.value = String(k.p);
        qIn.value = String(k.q);
        eIn.value = String(k.e);
      } else {
        pIn.value = String(item.p);
        qIn.value = String(item.q);
        // For medium (101, 113), phi=11200 < 65537, so pick valid e via rsaKeygen without forcing e
        if (item.e >= (item.p - 1) * (item.q - 1)) {
          const k = rsaKeygen({ p: item.p, q: item.q });
          eIn.value = String(k.e);
        } else {
          eIn.value = String(item.e);
        }
      }
      compute();
    });
    presets.append(b);
  }

  const autoEBtn = el('button', { type: 'button', class: 'btn', text: 'Pick valid e' });
  const inputsRow = el('div', { class: 'inputs' },
    el('div', { class: 'field' }, el('label', { for: `${id}-p`, text: 'Secret prime p' }), pIn),
    el('div', { class: 'field' }, el('label', { for: `${id}-q`, text: 'Secret prime q' }), qIn),
    el('div', { class: 'field' }, el('label', { for: `${id}-e`, text: 'Public exponent e' }), eIn),
    autoEBtn);

  const errBox = el('div', { class: 'err', hidden: '', 'aria-live': 'polite' });
  const stepsBox = el('div', { class: 'steps', 'aria-live': 'polite' });

  const pubCard = el('div', { class: 'key-card pub' });
  const privCard = el('div', { class: 'key-card priv' });
  const keysGrid = el('div', { class: 'keys' }, pubCard, privCard);

  host.append(el('div', { class: 'w-rsab' }, warn, presets, inputsRow, errBox, stepsBox, keysGrid));

  function showError(msg) {
    errBox.hidden = false;
    errBox.textContent = `✗ ${msg}`;
    stepsBox.hidden = true;
    keysGrid.hidden = true;
  }

  function stepRow(num, main, sub) {
    return el('div', { class: 'step' },
      el('span', { class: 'step-num', text: String(num) }),
      el('div', { class: 'step-body' }, main, el('small', { text: sub })));
  }

  function compute() {
    const p = parsePosBigInt(pIn.value);
    const q = parsePosBigInt(qIn.value);
    const e = parsePosBigInt(eIn.value);
    if (!p || !q) return showError('Enter positive whole numbers for p and q.');
    if (p > 10n ** 12n || q > 10n ** 12n) return showError('Keep toy primes under 12 digits in this widget.');
    if (!isProbablePrime(p)) return showError(`p = ${p} is not prime. RSA requires prime factors.`);
    if (!isProbablePrime(q)) return showError(`q = ${q} is not prime. RSA requires prime factors.`);
    if (p === q) return showError('p and q must be two DIFFERENT primes (if p = q, n = p² is trivially factored by √n).');

    const phi = (p - 1n) * (q - 1n);
    if (!e) return showError('Enter a positive integer for public exponent e.');
    if (e <= 1n || e >= phi) return showError(`e must satisfy 1 < e < φ(n) = ${phi}. Click "Pick valid e" for a working choice.`);
    const g = gcd(e, phi);
    if (g !== 1n) return showError(`gcd(e, φ(n)) = gcd(${e}, ${phi}) = ${g} ≠ 1, so e has no modular inverse mod φ(n). Try another e.`);

    let key;
    try {
      key = rsaKeygen({ p, q, e });
    } catch (err) {
      return showError(err.message);
    }

    errBox.hidden = true;
    stepsBox.hidden = false;
    keysGrid.hidden = false;

    const bits = bitLength(key.n);
    const checkProd = key.e * key.d;
    const checkRem = checkProd % key.phi;

    stepsBox.replaceChildren(
      stepRow(1, `n = p × q = ${key.p} × ${key.q} = ${key.n}`, `Public modulus (${bits} bits). Easy to multiply; hard to reverse at 2048+ bits.`),
      stepRow(2, `φ(n) = (p − 1)(q − 1) = ${key.p - 1n} × ${key.q - 1n} = ${key.phi}`, `Euler's totient — the secret "clock size" for exponents.`),
      stepRow(3, `gcd(e, φ(n)) = gcd(${key.e}, ${key.phi}) = 1 ✓`, `Coprime! So e has a unique modular inverse modulo φ(n).`),
      stepRow(4, `d = e⁻¹ mod φ(n) = ${key.d}`, `Check: e × d = ${key.e} × ${key.d} = ${checkProd} ≡ ${checkRem} (mod ${key.phi}) ✓`),
    );

    pubCard.replaceChildren(
      el('h4', {}, '🔓 Public Key', el('span', { class: 'badge pub', text: 'SHARE OPENLY' })),
      el('p', { class: 'kv', text: `n = ${key.n}` }),
      el('p', { class: 'kv', text: `e = ${key.e}` }),
      el('p', { class: 'muted', style: 'margin:0', text: 'Anyone can use (n, e) to encrypt messages to you or verify your signatures.' }),
    );

    privCard.replaceChildren(
      el('h4', {}, '🔒 Private Key', el('span', { class: 'badge priv', text: 'KEEP SECRET' })),
      el('p', { class: 'kv', text: `d = ${key.d}` }),
      el('p', { class: 'kv', text: `p = ${key.p}, q = ${key.q}, φ(n) = ${key.phi}` }),
      el('p', { class: 'muted', style: 'margin:0', text: 'Only you know d (and must also keep p, q, and φ(n) secret — leaking any one reveals d).' }),
    );
  }

  autoEBtn.addEventListener('click', () => {
    const p = parsePosBigInt(pIn.value);
    const q = parsePosBigInt(qIn.value);
    if (!p || !q || !isProbablePrime(p) || !isProbablePrime(q) || p === q) {
      compute();
      return;
    }
    const k = rsaKeygen({ p, q });
    eIn.value = String(k.e);
    compute();
  });

  for (const inp of [pIn, qIn, eIn]) {
    inp.addEventListener('input', compute);
  }

  compute();
}
