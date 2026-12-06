/**
 * Widget: rsa-encrypt-sign. Interactive textbook RSA playground:
 *   Tab 1: Encrypt / Decrypt (c = m^e mod n, m = c^d mod n)
 *   Tab 2: Sign / Verify (s = m^d mod n, check s^e mod n == m, plus 1-click tamper)
 *   Tab 3: Textbook Malleability Attack (E(m1) * E(m2) mod n == E(m1 * m2 mod n))
 */
import { rsaKeygen, rsaEncrypt, rsaDecrypt, rsaSign, rsaVerify } from '../lib/rsa.js';
import { mod } from '../lib/modmath.js';

const STYLE_ID = 'w-rsaes-style';
const CSS = `
.w-rsaes { display: grid; gap: .85rem; }
.w-rsaes .warn-strip {
  font-size: .86rem; font-weight: 650; padding: .45rem .7rem; border-radius: 6px;
  background: var(--c-danger-bg); border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent);
  color: var(--c-danger);
}
.w-rsaes .keybar {
  display: flex; flex-wrap: wrap; gap: .5rem .85rem; align-items: center;
  background: var(--bg-sunk); border: 1px solid var(--border); border-radius: 8px; padding: .6rem .8rem;
  font-size: .9rem;
}
.w-rsaes .keybar .mono { overflow-wrap: anywhere; }
.w-rsaes .tabs { display: flex; flex-wrap: wrap; gap: .4rem; border-bottom: 1px solid var(--border); padding-bottom: .5rem; }
.w-rsaes .tab {
  font: inherit; font-weight: 650; font-size: .92rem; min-height: 2.75rem; padding: .35rem .8rem;
  border-radius: 8px; border: 1px solid var(--border); background: var(--bg); color: var(--fg); cursor: pointer;
}
.w-rsaes .tab[aria-selected="true"] {
  background: var(--c-classical-bg); border: 2px solid var(--c-classical); color: var(--c-classical);
}
.w-rsaes .panel { display: grid; gap: .75rem; }
.w-rsaes .panel[hidden] { display: none; }
.w-rsaes .row { display: flex; flex-wrap: wrap; gap: .6rem .9rem; align-items: center; }
.w-rsaes input[type="text"], .w-rsaes input[type="number"] { width: 8rem; }
.w-rsaes .flow { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.w-rsaes .box {
  border: 1px solid var(--border); border-radius: 8px; padding: .75rem .85rem; background: var(--bg);
  display: grid; gap: .4rem;
}
.w-rsaes .box h4 { margin: 0; font-size: .95rem; }
.w-rsaes .eq { font-family: var(--font-mono); font-size: .92rem; margin: 0; overflow-wrap: anywhere; }
.w-rsaes .status {
  font-family: var(--font-mono); font-size: .9rem; font-weight: 700;
  padding: .45rem .65rem; border-radius: 6px; border: 1px solid var(--border); overflow-wrap: anywhere;
}
.w-rsaes .status.ok { background: var(--c-pq-bg); border-color: var(--c-pq); color: var(--c-pq); }
.w-rsaes .status.bad { background: var(--c-danger-bg); border-color: var(--c-danger); color: var(--c-danger); }
.w-rsaes .attack-card {
  border: 1px solid var(--c-danger); border-left: 5px solid var(--c-danger); border-radius: 8px;
  padding: .8rem .9rem; background: var(--bg); display: grid; gap: .45rem;
}
@media (max-width: 640px) {
  .w-rsaes .flow { grid-template-columns: 1fr; }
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

function parseBig(str, fallback = 0n) {
  const s = String(str).trim();
  return /^\d+$/.test(s) ? BigInt(s) : fallback;
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wrsaes${++uid}`;

  let key = rsaKeygen({ p: 61, q: 53, e: 17 });
  let activeTab = 'enc';
  let tamperedCipherDelta = 0n;
  let tamperedSignMsgDelta = 0n;

  const warn = el('div', { class: 'warn-strip', role: 'note' },
    '⚠ Textbook RSA without OAEP/PSS padding is malleable and insecure. Never use these keys for real funds.');

  // ---------- key selector ----------
  const keyInfo = el('span', { class: 'mono' });
  const kClassic = el('button', { type: 'button', class: 'btn', text: 'Classic (n = 3233)' });
  const kMed = el('button', { type: 'button', class: 'btn', text: 'Medium (n = 11413)' });
  const kRand = el('button', { type: 'button', class: 'btn', text: 'Random 24-bit' });
  const keyBar = el('div', { class: 'keybar' }, keyInfo, kClassic, kMed, kRand);

  // ---------- tabs ----------
  const tabDefs = [
    { key: 'enc', label: '1. Encrypt / Decrypt' },
    { key: 'sig', label: '2. Sign / Verify' },
    { key: 'mal', label: '3. Malleability Attack' },
  ];
  const tabsBar = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'RSA operations' });
  const tabBtns = new Map();
  const panels = new Map();

  for (const t of tabDefs) {
    const b = el('button', {
      type: 'button',
      class: 'tab',
      role: 'tab',
      id: `${id}-tab-${t.key}`,
      'aria-selected': String(t.key === activeTab),
      'aria-controls': `${id}-panel-${t.key}`,
      text: t.label,
    });
    b.addEventListener('click', () => switchTab(t.key));
    tabsBar.append(b);
    tabBtns.set(t.key, b);
  }

  // ---------- Panel 1: Encrypt / Decrypt ----------
  const encMIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-em`, value: '65' });
  const encAscii = el('span', { class: 'muted' });
  const encTamperBtn = el('button', { type: 'button', class: 'btn', text: 'Corrupt ciphertext (+1)' });
  const encResetBtn = el('button', { type: 'button', class: 'btn', text: 'Clean ciphertext' });
  const encBoxA = el('div', { class: 'box' });
  const encBoxB = el('div', { class: 'box' });
  const encStatus = el('div', { class: 'status', 'aria-live': 'polite' });
  const panelEnc = el('div', { class: 'panel', role: 'tabpanel', id: `${id}-panel-enc`, 'aria-labelledby': `${id}-tab-enc` },
    el('div', { class: 'row' },
      el('label', { for: `${id}-em`, text: 'Message integer m (0 ≤ m < n):' }),
      encMIn, encAscii, encTamperBtn, encResetBtn),
    el('div', { class: 'flow' }, encBoxA, encBoxB),
    encStatus);
  panels.set('enc', panelEnc);

  // ---------- Panel 2: Sign / Verify ----------
  const sigMIn = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-sm`, value: '65' });
  const sigTamperBtn = el('button', { type: 'button', class: 'btn', text: 'Tamper message in transit (+1)' });
  const sigCleanBtn = el('button', { type: 'button', class: 'btn', text: 'Restore original message' });
  const sigBoxA = el('div', { class: 'box' });
  const sigBoxB = el('div', { class: 'box' });
  const sigStatus = el('div', { class: 'status', 'aria-live': 'polite' });
  const panelSig = el('div', { class: 'panel', role: 'tabpanel', id: `${id}-panel-sig`, 'aria-labelledby': `${id}-tab-sig`, hidden: '' },
    el('div', { class: 'row' },
      el('label', { for: `${id}-sm`, text: 'Message hash m (0 ≤ m < n):' }),
      sigMIn, sigTamperBtn, sigCleanBtn),
    el('div', { class: 'flow' }, sigBoxA, sigBoxB),
    sigStatus);
  panels.set('sig', panelSig);

  // ---------- Panel 3: Malleability Attack ----------
  const malM1In = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-m1`, value: '100' });
  const malM2In = el('input', { type: 'text', inputmode: 'numeric', id: `${id}-m2`, value: '2' });
  const malRunBtn = el('button', { type: 'button', class: 'btn primary', text: 'Forge doubled transfer!' });
  const malCard = el('div', { class: 'attack-card', 'aria-live': 'polite' });
  const panelMal = el('div', { class: 'panel', role: 'tabpanel', id: `${id}-panel-mal`, 'aria-labelledby': `${id}-tab-mal`, hidden: '' },
    el('p', { class: 'muted', style: 'margin:0', text: 'Eve intercepts an encrypted payment E(m₁) and multiplies it by E(m₂) using only the PUBLIC key — never knowing d or even m₁!' }),
    el('div', { class: 'row' },
      el('label', { for: `${id}-m1`, text: 'Original payment m₁ ($):' }), malM1In,
      el('label', { for: `${id}-m2`, text: 'Attacker factor m₂ (×):' }), malM2In,
      malRunBtn),
    malCard);
  panels.set('mal', panelMal);

  host.append(el('div', { class: 'w-rsaes' }, warn, keyBar, tabsBar, panelEnc, panelSig, panelMal));

  function switchTab(next) {
    activeTab = next;
    for (const [k, btn] of tabBtns) btn.setAttribute('aria-selected', String(k === next));
    for (const [k, pan] of panels) pan.hidden = k !== next;
    renderAll();
  }

  function renderAll() {
    keyInfo.textContent = `Key: n = ${key.n}, e = ${key.e} (public) · d = ${key.d} (private)`;
    renderEnc();
    renderSig();
    renderMal();
  }

  function renderEnc() {
    const m = parseBig(encMIn.value, 0n);
    if (m < 0n || m >= key.n) {
      encAscii.textContent = '';
      encBoxA.replaceChildren(el('h4', { text: 'Out of range' }));
      encBoxB.replaceChildren(el('h4', { text: '—' }));
      encStatus.className = 'status bad';
      encStatus.textContent = `✗ Message m must satisfy 0 ≤ m < n (${key.n}).`;
      return;
    }
    const ch = (m >= 32n && m <= 126n) ? ` (ASCII '${String.fromCharCode(Number(m))}')` : '';
    encAscii.textContent = ch;
    const cOrig = rsaEncrypt(m, key);
    const cSent = mod(cOrig + tamperedCipherDelta, key.n);
    const dec = rsaDecrypt(cSent, key);
    const intact = dec === m;

    encBoxA.replaceChildren(
      el('h4', { text: '🔓 Sender encrypts (public key)' }),
      el('p', { class: 'eq', text: `c = m^e mod n = ${m}^${key.e} mod ${key.n}` }),
      el('p', { class: 'eq', text: `c = ${cOrig}` }),
      tamperedCipherDelta !== 0n
        ? el('p', { class: 'eq', style: 'color:var(--c-danger)', text: `In transit: c' = ${cSent} (+${tamperedCipherDelta})` })
        : el('p', { class: 'muted', style: 'margin:0', text: 'Ciphertext untouched in transit.' }),
    );
    encBoxB.replaceChildren(
      el('h4', { text: '🔒 Recipient decrypts (private key)' }),
      el('p', { class: 'eq', text: `m' = c'^d mod n = ${cSent}^${key.d} mod ${key.n}` }),
      el('p', { class: 'eq', text: `m' = ${dec}` }),
    );
    encStatus.className = `status ${intact ? 'ok' : 'bad'}`;
    encStatus.textContent = intact
      ? `✓ Recovered original message m = ${dec}${ch}!`
      : `✗ Ciphertext was altered — decrypted to garbage ${dec} instead of ${m}.`;
  }

  function renderSig() {
    const m = parseBig(sigMIn.value, 0n);
    if (m < 0n || m >= key.n) {
      sigBoxA.replaceChildren(el('h4', { text: 'Out of range' }));
      sigBoxB.replaceChildren(el('h4', { text: '—' }));
      sigStatus.className = 'status bad';
      sigStatus.textContent = `✗ Message m must satisfy 0 ≤ m < n (${key.n}).`;
      return;
    }
    const s = rsaSign(m, key);
    const mReceived = mod(m + tamperedSignMsgDelta, key.n);
    const recovered = rsaEncrypt(s, key); // s^e mod n
    const valid = rsaVerify(mReceived, s, key);

    sigBoxA.replaceChildren(
      el('h4', { text: '🔒 Alice signs (private key d)' }),
      el('p', { class: 'eq', text: `s = m^d mod n = ${m}^${key.d} mod ${key.n}` }),
      el('p', { class: 'eq', text: `signature s = ${s}` }),
    );
    sigBoxB.replaceChildren(
      el('h4', { text: '🔓 Anyone verifies (public key e)' }),
      el('p', { class: 'eq', text: `Message checked: m' = ${mReceived}${tamperedSignMsgDelta !== 0n ? ' (TAMPERED!)' : ''}` }),
      el('p', { class: 'eq', text: `s^e mod n = ${s}^${key.e} mod ${key.n} = ${recovered}` }),
    );
    sigStatus.className = `status ${valid ? 'ok' : 'bad'}`;
    sigStatus.textContent = valid
      ? `✓ Valid signature: s^e mod n (${recovered}) === m (${mReceived}). Only Alice's d could produce s.`
      : `✗ INVALID signature: s^e mod n gives ${recovered}, which does NOT match tampered message ${mReceived}!`;
  }

  function renderMal() {
    const m1 = parseBig(malM1In.value, 100n);
    const m2 = parseBig(malM2In.value, 2n);
    if (m1 < 0n || m1 >= key.n || m2 < 0n || m2 >= key.n) {
      malCard.replaceChildren(el('p', { class: 'eq', style: 'color:var(--c-danger)', text: `✗ Both m₁ and m₂ must be in 0 … ${key.n - 1n}.` }));
      return;
    }
    const c1 = rsaEncrypt(m1, key);
    const c2 = rsaEncrypt(m2, key);
    const cForged = mod(c1 * c2, key.n);
    const decForged = rsaDecrypt(cForged, key);
    const expected = mod(m1 * m2, key.n);

    malCard.replaceChildren(
      el('p', { class: 'eq', text: `1. Victim encrypts $${m1}:   c₁ = E(${m1}) = ${c1}` }),
      el('p', { class: 'eq', text: `2. Eve encrypts ×${m2} (public key only!):  c₂ = E(${m2}) = ${c2}` }),
      el('p', { class: 'eq', text: `3. Eve multiplies ciphertexts:  c_forged = (c₁ × c₂) mod ${key.n} = ${cForged}` }),
      el('p', { class: 'eq', text: `4. Bank decrypts c_forged^d mod ${key.n} → $${decForged}  (matches ${m1} × ${m2} mod ${key.n} = ${expected}!)` }),
      el('div', { class: 'status bad', text: `⚠ Attack succeeded! E(${m1}) · E(${m2}) ≡ E(${expected}) (mod ${key.n}). Real RSA uses randomized OAEP/PSS padding to shatter this algebra.` }),
    );
  }

  // ---------- events ----------
  kClassic.addEventListener('click', () => { key = rsaKeygen({ p: 61, q: 53, e: 17 }); tamperedCipherDelta = 0n; tamperedSignMsgDelta = 0n; renderAll(); });
  kMed.addEventListener('click', () => { key = rsaKeygen({ p: 101, q: 113 }); tamperedCipherDelta = 0n; tamperedSignMsgDelta = 0n; renderAll(); });
  kRand.addEventListener('click', () => { key = rsaKeygen({ bits: 24 }); tamperedCipherDelta = 0n; tamperedSignMsgDelta = 0n; renderAll(); });

  encMIn.addEventListener('input', () => { tamperedCipherDelta = 0n; renderEnc(); });
  encTamperBtn.addEventListener('click', () => { tamperedCipherDelta += 1n; renderEnc(); });
  encResetBtn.addEventListener('click', () => { tamperedCipherDelta = 0n; renderEnc(); });

  sigMIn.addEventListener('input', () => { tamperedSignMsgDelta = 0n; renderSig(); });
  sigTamperBtn.addEventListener('click', () => { tamperedSignMsgDelta += 1n; renderSig(); });
  sigCleanBtn.addEventListener('click', () => { tamperedSignMsgDelta = 0n; renderSig(); });

  malM1In.addEventListener('input', renderMal);
  malM2In.addEventListener('input', renderMal);
  malRunBtn.addEventListener('click', () => {
    const cur = parseBig(malM2In.value, 2n);
    malM2In.value = cur === 2n ? '3' : '2';
    renderMal();
  });

  renderAll();
}
