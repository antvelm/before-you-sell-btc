/**
 * Widget: lamport-demo. Real Lamport & Winternitz one-time signature workbench using lib/lamport.js
 * (lamportKeygen, lamportSign, lamportVerify, lamportSizes, lamportPublicKeyHash,
 * lamportForgeFromTwoSignatures, lamportForgeFromSignatures, winternitzKeygen, winternitzSign,
 * winternitzVerify, winternitzParams, winternitzDigits).
 * Shows the 256-bit key-reuse leak live and compares Winternitz w = 4 vs. w = 16 size-vs-speed.
 * TOY DEMO — displays "Never use these keys for real funds."
 */
import {
  lamportForgeFromSignatures,
  lamportForgeFromTwoSignatures,
  lamportKeygen,
  lamportPublicKeyHash,
  lamportSign,
  lamportSizes,
  lamportVerify,
  messageHashBits,
  winternitzDigits,
  winternitzKeygen,
  winternitzParams,
  winternitzSign,
  winternitzVerify,
} from '../lib/lamport.js';
import { bytesToHex, utf8ToBytes } from '../lib/bytes.js';

const STYLE_ID = 'w-lamp-style';
const CSS = `
.w-lamp .toy-warn {
  background: var(--c-danger-bg);
  border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent);
  border-radius: 8px;
  padding: .45rem .75rem;
  font-size: .86rem;
  margin-bottom: .75rem;
}
.w-lamp .tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .85rem; }
.w-lamp .tabs .btn[aria-selected="true"] {
  background: var(--c-pq);
  border-color: var(--c-pq);
  color: #fff;
}
:root[data-theme="dark"] .w-lamp .tabs .btn[aria-selected="true"] { color: #062117; }
.w-lamp .msg-in { width: 17rem; max-width: 100%; font-family: var(--font-ui); }
.w-lamp .controls label { flex-wrap: wrap; max-width: 100%; }
.w-lamp .cell { min-width: 0; }
@media (max-width: 600px) {
  .w-lamp .msg-in { width: 100%; }
  .w-lamp .bit-grid { gap: 2px; padding: .35rem; }
}
.w-lamp .stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  gap: .5rem;
  margin: .65rem 0;
}
.w-lamp .stat {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .45rem .6rem;
}
.w-lamp .stat small { display: block; color: var(--fg-muted); font-size: .76rem; }
.w-lamp .stat strong { font-family: var(--font-mono); font-size: .98rem; }
.w-lamp .stat.danger { border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-lamp .stat.ok { border-color: var(--c-pq); background: var(--c-pq-bg); }
.w-lamp .bit-grid {
  display: grid;
  grid-template-columns: repeat(16, minmax(0, 1fr));
  gap: 3px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .55rem;
  margin: .65rem 0;
}
.w-lamp .cell {
  aspect-ratio: 1 / 1;
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: .62rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  user-select: none;
}
.w-lamp .cell.none { background: var(--bg-sunk); color: var(--fg-muted); }
.w-lamp .cell.b0 { background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical); font-weight: 700; }
.w-lamp .cell.b1 { background: var(--c-pq-bg); border-color: var(--c-pq); color: var(--c-pq); font-weight: 700; }
.w-lamp .cell.both { background: var(--c-danger); border-color: var(--c-danger); color: #fff; font-weight: 800; }
:root[data-theme="dark"] .w-lamp .cell.both { color: #260909; }
.w-lamp .legend { display: flex; flex-wrap: wrap; gap: .35rem .9rem; font-size: .82rem; color: var(--fg-muted); margin-bottom: .5rem; }
.w-lamp .w-btns .btn[aria-pressed="true"] {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
:root[data-theme="dark"] .w-lamp .w-btns .btn[aria-pressed="true"] { color: #1a1205; }
.w-lamp .digits-box {
  font-family: var(--font-mono);
  font-size: .8rem;
  background: var(--bg-sunk);
  border-radius: 8px;
  padding: .55rem .75rem;
  overflow-wrap: anywhere;
  margin: .5rem 0;
}
.w-lamp .ck { color: var(--accent); font-weight: 700; }
.w-lamp .readout { margin-top: .65rem; }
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

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wlamp${++uid}`;

  const warn = el('div', { class: 'toy-warn' },
    el('strong', { text: 'Teaching implementation (real SHA-256): ' }),
    document.createTextNode('Hardening details like WOTS+ bitmasks and tree addresses are omitted. Never use these keys for real funds.'));

  // ---------- tabs ----------
  let activeTab = 'lamport';
  const tabLamport = el('button', { type: 'button', role: 'tab', id: `${id}-t1`, class: 'btn', 'aria-selected': 'true', 'aria-controls': `${id}-p1`, text: '1. Lamport OTS & key-reuse leak' });
  const tabWots = el('button', { type: 'button', role: 'tab', id: `${id}-t2`, class: 'btn', 'aria-selected': 'false', 'aria-controls': `${id}-p2`, text: '2. Winternitz (w = 4 vs. w = 16)' });
  const tabBar = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Hash-based signature demos' }, tabLamport, tabWots);

  // =========================================================================
  // TAB 1: LAMPORT OTS
  // =========================================================================
  const sizes = lamportSizes();
  let lKey = lamportKeygen();
  let signedList = []; // Array<{ text: string, msg: Uint8Array, sig: Uint8Array[] }>
  let verifyMsg = '';

  const m1In = el('input', { type: 'text', id: `${id}-m1`, class: 'msg-in', value: 'Pay Alice 1 BTC' });
  const m2In = el('input', { type: 'text', id: `${id}-m2`, class: 'msg-in', value: 'Pay Bob 1 BTC' });
  const sign1Btn = el('button', { type: 'button', class: 'btn primary', text: 'Sign message 1' });
  const tamperBtn = el('button', { type: 'button', class: 'btn', text: 'Tamper & verify' });
  const sign2Btn = el('button', { type: 'button', class: 'btn', text: '⚠ Sign 2nd message with SAME key!' });
  const signExtraBtn = el('button', { type: 'button', class: 'btn', text: 'Sign 1 more (3rd/4th…)' });
  const newLKeyBtn = el('button', { type: 'button', class: 'btn', text: 'Fresh Lamport key' });

  const stPkHash = el('strong');
  const stSizes = el('strong', { text: `${sizes.signatureBytes.toLocaleString('en-US')} B sig / ${sizes.publicKeyBytes.toLocaleString('en-US')} B pk` });
  const stRevealed = el('strong');
  const stFree = el('strong');
  const stFreeCard = el('div', { class: 'stat' }, el('small', { text: 'Both secrets leaked (free bits)' }), stFree);
  const stSec = el('strong');

  const lStats = el('div', { class: 'stats' },
    el('div', { class: 'stat' }, el('small', { text: 'Key fingerprint (32 B)' }), stPkHash),
    el('div', { class: 'stat' }, el('small', { text: 'Lamport sizes' }), stSizes),
    el('div', { class: 'stat' }, el('small', { text: 'Secrets revealed' }), stRevealed),
    stFreeCard,
    el('div', { class: 'stat' }, el('small', { text: 'Remaining security' }), stSec));

  const bitGrid = el('div', { class: 'bit-grid', role: 'img', 'aria-label': '256-bit Lamport secret reveal grid' });
  const lLegend = el('div', { class: 'legend' },
    el('span', { text: '0 = only bit-0 secret revealed' }),
    el('span', { text: '1 = only bit-1 secret revealed' }),
    el('span', { text: '✗ = BOTH secrets leaked (forger chooses freely!)' }));
  const lReadout = el('p', { class: 'readout', 'aria-live': 'polite' });

  const panelLamport = el('div', { id: `${id}-p1`, role: 'tabpanel', 'aria-labelledby': `${id}-t1` },
    el('div', { class: 'controls' }, el('label', { for: `${id}-m1` }, 'Message 1', m1In), sign1Btn, tamperBtn, newLKeyBtn),
    el('div', { class: 'controls' }, el('label', { for: `${id}-m2` }, 'Message 2 (reuse!)', m2In), sign2Btn, signExtraBtn),
    lStats,
    lLegend,
    bitGrid,
    lReadout);

  function renderLamport() {
    const pkHex = bytesToHex(lamportPublicKeyHash(lKey.pk));
    stPkHash.textContent = `${pkHex.slice(0, 12)}…`;

    let leak = null;
    if (signedList.length === 2) {
      leak = lamportForgeFromTwoSignatures(
        signedList[0].msg, signedList[0].sig,
        signedList[1].msg, signedList[1].sig,
      );
    } else if (signedList.length > 0) {
      leak = lamportForgeFromSignatures(signedList);
    }

    const revealedCount = leak ? leak.revealedCount : 0;
    const freeBits = leak ? leak.freeBits : 0;
    const fixedBits = leak ? leak.fixedBits : 256;

    stRevealed.textContent = `${revealedCount} / 512 (${Math.round((revealedCount / 512) * 100)}%)`;
    stFree.textContent = `${freeBits} / 256 bits`;
    stFreeCard.className = `stat ${freeBits > 0 ? 'danger' : 'ok'}`;
    stSec.textContent = signedList.length === 0 ? '2²⁵⁶ (unused)' : `~2^${fixedBits} tries`;

    tamperBtn.disabled = signedList.length === 0;
    sign2Btn.disabled = signedList.length === 0;
    signExtraBtn.disabled = signedList.length < 2;

    // 256-bit grid
    const cells = [];
    for (let i = 0; i < 256; i++) {
      let cls = 'none';
      let txt = '·';
      if (leak) {
        const [z, o] = leak.revealed[i];
        if (z && o) { cls = 'both'; txt = '✗'; }
        else if (z) { cls = 'b0'; txt = '0'; }
        else if (o) { cls = 'b1'; txt = '1'; }
      }
      cells.push(el('span', { class: `cell ${cls}`, title: `Bit ${i}: ${cls === 'both' ? 'BOTH secrets leaked' : cls === 'none' ? 'hidden' : `bit-${txt} secret revealed`}`, text: txt }));
    }
    bitGrid.replaceChildren(...cells);

    if (verifyMsg) {
      lReadout.textContent = verifyMsg;
    } else if (signedList.length === 0) {
      lReadout.textContent = `Fresh Lamport keypair generated (256 secret pairs = 16,384 bytes). Click "Sign message 1" to sign once safely.`;
    } else if (signedList.length === 1) {
      const bits = messageHashBits(signedList[0].msg);
      const ones = bits.filter(Boolean).length;
      lReadout.textContent = `✓ Signed "${signedList[0].text}" and verified with lamportVerify() → true! Exactly 256 of 512 secrets were revealed (${256 - ones} zeros, ${ones} ones), and 0 positions leaked both secrets. Now click "Sign 2nd message with SAME key!" to see why Lamport is strictly one-time.`;
    } else {
      lReadout.textContent = `✗ KEY REUSED (${signedList.length} signatures)! ${freeBits} of 256 bit positions now have BOTH secrets exposed (marked ✗). A forger only needs to match the remaining ${fixedBits} pinned bits (~2^${fixedBits} hashes instead of 2^256). Each extra signature halves the remaining pinned bits again!`;
    }
  }

  sign1Btn.addEventListener('click', () => {
    verifyMsg = '';
    const text = m1In.value || 'Pay Alice 1 BTC';
    const msg = utf8ToBytes(text);
    const sig = lamportSign(msg, lKey.sk);
    const ok = lamportVerify(msg, sig, lKey.pk);
    signedList = [{ text, msg, sig }];
    if (!ok) verifyMsg = 'Unexpected verification failure!';
    renderLamport();
  });

  tamperBtn.addEventListener('click', () => {
    if (!signedList.length) return;
    const tampered = utf8ToBytes(`${signedList[0].text}!!`);
    const ok = lamportVerify(tampered, signedList[0].sig, lKey.pk);
    verifyMsg = `Tamper test: verifying message 1's signature against "${signedList[0].text}!!" → lamportVerify() returned ${ok}! Changing a single character flips ~128 hash bits, and the attacker doesn't have the unrevealed secrets.`;
    renderLamport();
  });

  sign2Btn.addEventListener('click', () => {
    verifyMsg = '';
    if (!signedList.length) {
      const m1 = utf8ToBytes(m1In.value || 'Pay Alice 1 BTC');
      signedList = [{ text: m1In.value || 'Pay Alice 1 BTC', msg: m1, sig: lamportSign(m1, lKey.sk) }];
    }
    const text2 = m2In.value || 'Pay Bob 1 BTC';
    const msg2 = utf8ToBytes(text2);
    const sig2 = lamportSign(msg2, lKey.sk);
    signedList = [signedList[0], { text: text2, msg: msg2, sig: sig2 }];
    renderLamport();
  });

  signExtraBtn.addEventListener('click', () => {
    verifyMsg = '';
    const idx = signedList.length + 1;
    const text = `Extra tx #${idx}: send ${idx} BTC`;
    const msg = utf8ToBytes(text);
    signedList.push({ text, msg, sig: lamportSign(msg, lKey.sk) });
    renderLamport();
  });

  newLKeyBtn.addEventListener('click', () => {
    verifyMsg = '';
    lKey = lamportKeygen();
    signedList = [];
    renderLamport();
  });

  // =========================================================================
  // TAB 2: WINTERNITZ OTS (w = 4 vs w = 16)
  // =========================================================================
  let wParam = 16;
  const wMsgIn = el('input', { type: 'text', id: `${id}-wmsg`, class: 'msg-in', value: 'Move coins to quantum-safe address' });
  const wRunBtn = el('button', { type: 'button', class: 'btn primary', text: 'Keygen + Sign + Verify' });

  const W_CHOICES = [2, 4, 16, 64];
  const wBtns = W_CHOICES.map((w) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(w === wParam), text: `w = ${w}` });
    b.addEventListener('click', () => { wParam = w; runWots(); });
    return b;
  });

  const wStats = el('div', { class: 'stats' });
  const wDigitsBox = el('div', { class: 'digits-box' });
  const wTable = el('div', { class: 'table-wrap' });
  const wReadout = el('p', { class: 'readout', 'aria-live': 'polite' });

  const panelWots = el('div', { id: `${id}-p2`, role: 'tabpanel', 'aria-labelledby': `${id}-t2`, hidden: '' },
    el('div', { class: 'controls w-btns', role: 'group', 'aria-label': 'Winternitz parameter w' },
      el('span', { text: 'Winternitz parameter:' }), ...wBtns),
    el('div', { class: 'controls' }, el('label', { for: `${id}-wmsg` }, 'Message', wMsgIn), wRunBtn),
    wStats,
    wDigitsBox,
    wTable,
    wReadout);

  function renderWotsTable() {
    const rows = [2, 4, 16, 64, 256].map((w) => {
      const p = winternitzParams(w);
      return el('tr', {},
        el('td', {}, el('strong', { text: `w = ${w}${w === wParam ? ' (active)' : ''}` })),
        el('td', { class: 'mono', text: `${p.len1} + ${p.len2} = ${p.len}` }),
        el('td', { class: 'mono', text: `${p.signatureBytes.toLocaleString('en-US')} B` }),
        el('td', { class: 'mono', text: `${p.keygenHashes.toLocaleString('en-US')} hashes` }),
        el('td', { text: `${(sizes.signatureBytes / p.signatureBytes).toFixed(1)}× smaller than Lamport` }));
    });
    wTable.replaceChildren(el('table', {},
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col', text: 'Parameter' }),
        el('th', { scope: 'col', text: 'Chains (msg + cksum)' }),
        el('th', { scope: 'col', text: 'Signature size' }),
        el('th', { scope: 'col', text: 'Keygen work' }),
        el('th', { scope: 'col', text: 'Compression' }))),
      el('tbody', {}, ...rows)));
  }

  function runWots() {
    wBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(W_CHOICES[i] === wParam)));
    const p = winternitzParams(wParam);
    const msg = utf8ToBytes(wMsgIn.value || 'Move coins to quantum-safe address');
    const t0 = performance.now();
    const { sk, pk } = winternitzKeygen({ w: wParam });
    const sig = winternitzSign(msg, sk);
    const ok = winternitzVerify(msg, sig, pk);
    const ms = performance.now() - t0;
    const digits = winternitzDigits(msg, wParam);
    const msgDigits = digits.slice(0, p.len1);
    const ckDigits = digits.slice(p.len1);

    wStats.replaceChildren(
      el('div', { class: 'stat ok' }, el('small', { text: 'Verified?' }), el('strong', { text: ok ? '✓ Valid' : '✗ Invalid' })),
      el('div', { class: 'stat' }, el('small', { text: 'Signature size' }), el('strong', { text: `${p.signatureBytes.toLocaleString('en-US')} B` })),
      el('div', { class: 'stat' }, el('small', { text: 'Hash chains' }), el('strong', { text: `${p.len1} + ${p.len2} ck = ${p.len}` })),
      el('div', { class: 'stat' }, el('small', { text: 'Keygen hashes' }), el('strong', { text: `${p.keygenHashes.toLocaleString('en-US')}` })),
      el('div', { class: 'stat' }, el('small', { text: 'Browser time' }), el('strong', { text: `${ms.toFixed(1)} ms` })));

    wDigitsBox.replaceChildren(
      el('strong', { text: `Base-${wParam} message digits (${p.len1}): ` }),
      document.createTextNode(`${msgDigits.slice(0, 24).join(', ')}${msgDigits.length > 24 ? ', …' : ''}  |  `),
      el('span', { class: 'ck', text: `Checksum digits (${p.len2}): [${ckDigits.join(', ')}]` }));

    renderWotsTable();

    wReadout.textContent =
      `Winternitz w = ${wParam}: shrinks the 8,192-byte Lamport signature down to ${p.signatureBytes.toLocaleString('en-US')} bytes (${(sizes.signatureBytes / p.signatureBytes).toFixed(1)}× smaller!) by signing ${p.log2w} bits per hash chain. `
      + `Trade-off: keygen + verify walk ${p.keygenHashes.toLocaleString('en-US')} SHA-256 steps (ran in ${ms.toFixed(1)} ms). The ${p.len2} highlighted checksum digits stop a forger from hashing any chain further forward.`;
  }

  wRunBtn.addEventListener('click', runWots);

  // ---------- tab switching ----------
  function setTab(name) {
    activeTab = name;
    const isL = name === 'lamport';
    tabLamport.setAttribute('aria-selected', String(isL));
    tabWots.setAttribute('aria-selected', String(!isL));
    panelLamport.hidden = !isL;
    panelWots.hidden = isL;
    if (!isL && !wStats.childElementCount) runWots();
  }
  tabLamport.addEventListener('click', () => setTab('lamport'));
  tabWots.addEventListener('click', () => setTab('wots'));

  host.append(el('div', { class: 'w-lamp' }, warn, tabBar, panelLamport, panelWots));
  renderLamport();
}
