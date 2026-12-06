/**
 * Widget: dh-exchange. Interactive mod-p Diffie–Hellman key exchange powered by BigInt modPow.
 * Lets the reader pick (p, g, a, b) or try presets from textbook p = 23 up to a 61-bit prime,
 * proves B^a ≡ A^b ≡ g^(ab) (mod p), and contrasts what Eve sees on the wire.
 */
import { modPow, isProbablePrime, randomBigIntBelow } from '../lib/modmath.js';

const STYLE_ID = 'w-dh-style';
const CSS = `
.w-dh .presets .btn { font-size: .88rem; font-weight: 500; padding: .25rem .7rem; }
.w-dh .inputs { display: grid; grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr)); gap: .6rem .9rem; margin: .65rem 0; }
.w-dh .field { display: flex; flex-direction: column; gap: .2rem; font-size: .88rem; }
.w-dh .field span { color: var(--fg-muted); font-weight: 600; }
.w-dh .field input { width: 100%; font-family: var(--font-mono); font-size: .92rem; }
.w-dh .warn { color: var(--c-danger); font-size: .9rem; margin: .3rem 0; min-height: 1.2em; }
.w-dh .lanes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .85rem; margin-top: .75rem; }
.w-dh .lane { border: 1px solid var(--border); border-radius: 10px; padding: .8rem; background: var(--bg); display: flex; flex-direction: column; gap: .55rem; min-width: 0; }
.w-dh .lane.priv { border-style: dashed; border-color: color-mix(in srgb, var(--c-classical) 50%, var(--border)); }
.w-dh .lane.pub { background: var(--bg-sunk); border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }
.w-dh .lane h4 { margin: 0; font-size: 1rem; display: flex; justify-content: space-between; align-items: center; gap: .4rem; flex-wrap: wrap; }
.w-dh .tag-pill { font-size: .72rem; font-family: var(--font-mono); text-transform: uppercase; padding: .1rem .45rem; border-radius: 999px; border: 1px solid currentColor; }
.w-dh .tag-pill.priv { color: var(--c-classical); background: var(--c-classical-bg); }
.w-dh .tag-pill.pub { color: var(--accent); background: var(--bg-elev); }
.w-dh .box { border: 1px solid var(--border); border-radius: 8px; padding: .5rem .65rem; background: var(--bg-elev); }
.w-dh .box.dim { opacity: .28; }
.w-dh .box.secret { border-color: var(--c-pq); background: var(--c-pq-bg); }
.w-dh .box.eve-fail { border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-dh .box .k { font-size: .8rem; color: var(--fg-muted); margin: 0 0 .15rem; }
.w-dh .box .v { font-family: var(--font-mono); font-size: .92rem; font-weight: 700; margin: 0; overflow-wrap: anywhere; }
.w-dh .box .eq { font-family: var(--font-mono); font-size: .8rem; color: var(--fg-muted); margin: .15rem 0 0; overflow-wrap: anywhere; }
.w-dh .verdict { margin-top: .85rem; padding: .75rem .9rem; border-radius: 8px; border: 1px solid var(--c-pq); background: var(--c-pq-bg); font-size: .93rem; }
.w-dh .verdict .mono { font-weight: 700; overflow-wrap: anywhere; }
.w-dh .toy-warn { margin: .65rem 0 0; font-size: .84rem; color: var(--fg-muted); font-style: italic; }
@media (max-width: 760px) { .w-dh .lanes { grid-template-columns: 1fr; } }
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

const PRESETS = [
  { label: 'Textbook (p = 23, g = 5)', p: '23', g: '5', a: '6', b: '15' },
  { label: 'Small clock (p = 97, g = 5)', p: '97', g: '5', a: '36', b: '58' },
  { label: 'Million clock (p = 1,000,003)', p: '1000003', g: '2', a: '412345', b: '789012' },
  { label: '61-bit prime (2⁶¹ − 1)', p: '2305843009213693951', g: '37', a: '987654321012345678', b: '1234567890987654321' },
];

function parseBig(str) {
  const clean = String(str).replace(/[,\s_]/g, '');
  if (!/^\d+$/.test(clean)) return null;
  try { return BigInt(clean); } catch { return null; }
}

function makeBox({ label, value, eq = '', cls = '' }) {
  const kids = [
    el('p', { class: 'k', text: label }),
    el('p', { class: 'v', text: value }),
  ];
  if (eq) kids.push(el('p', { class: 'eq', text: eq }));
  return el('div', { class: `box ${cls}`.trim() }, ...kids);
}

export function mount(host, opts = {}) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wdh${++uid}`;
  let stage = 4; // 1: public p,g; 2: compute A,B; 3: exchange; 4: shared secret

  const pIn = el('input', { type: 'text', id: `${id}-p`, value: opts.p ?? PRESETS[0].p, inputmode: 'numeric' });
  const gIn = el('input', { type: 'text', id: `${id}-g`, value: opts.g ?? PRESETS[0].g, inputmode: 'numeric' });
  const aIn = el('input', { type: 'text', id: `${id}-a`, value: opts.a ?? PRESETS[0].a, inputmode: 'numeric' });
  const bIn = el('input', { type: 'text', id: `${id}-b`, value: opts.b ?? PRESETS[0].b, inputmode: 'numeric' });

  const presetBtns = PRESETS.map((pr) => {
    const btn = el('button', { type: 'button', class: 'btn', text: pr.label });
    btn.addEventListener('click', () => {
      pIn.value = pr.p; gIn.value = pr.g; aIn.value = pr.a; bIn.value = pr.b;
      stage = 4;
      render();
    });
    return btn;
  });

  const randBtn = el('button', { type: 'button', class: 'btn', text: 'Random secrets a, b' });
  const stepBtn = el('button', { type: 'button', class: 'btn primary', text: 'Step through (1 → 4)' });
  const allBtn = el('button', { type: 'button', class: 'btn', text: 'Show all' });

  const warn = el('p', { class: 'warn', role: 'status' });
  const aliceLane = el('section', { class: 'lane priv', 'aria-label': "Alice's private calculation" });
  const pubLane = el('section', { class: 'lane pub', 'aria-label': 'Public channel seen by Eve' });
  const bobLane = el('section', { class: 'lane priv', 'aria-label': "Bob's private calculation" });
  const lanes = el('div', { class: 'lanes' }, aliceLane, pubLane, bobLane);
  const verdict = el('div', { class: 'verdict', 'aria-live': 'polite' });
  const toyWarn = el('p', {
    class: 'toy-warn',
    text: 'Educational demo with small parameters — Never use these keys for real funds.',
  });

  const presetRow = el('div', { class: 'controls presets', role: 'group', 'aria-label': 'Diffie–Hellman presets' },
    el('span', { text: 'Presets:' }), ...presetBtns);
  const inputsGrid = el('div', { class: 'inputs' },
    el('label', { class: 'field', for: `${id}-p` }, el('span', { text: 'Prime modulus p (public)' }), pIn),
    el('label', { class: 'field', for: `${id}-g` }, el('span', { text: 'Generator g (public)' }), gIn),
    el('label', { class: 'field', for: `${id}-a` }, el('span', { text: "Alice's secret a" }), aIn),
    el('label', { class: 'field', for: `${id}-b` }, el('span', { text: "Bob's secret b" }), bIn));
  const actionRow = el('div', { class: 'controls' }, stepBtn, allBtn, randBtn);

  host.append(el('div', { class: 'w-dh' }, presetRow, inputsGrid, actionRow, warn, lanes, verdict, toyWarn));

  function render() {
    const p = parseBig(pIn.value);
    const g = parseBig(gIn.value);
    const a = parseBig(aIn.value);
    const b = parseBig(bIn.value);

    const errs = [];
    if (!p || p < 5n) errs.push('Pick a prime p ≥ 5.');
    if (!g || (p && (g < 2n || g >= p))) errs.push('Pick a generator g between 2 and p − 1.');
    if (!a || a < 1n) errs.push('Pick a positive integer secret a.');
    if (!b || b < 1n) errs.push('Pick a positive integer secret b.');
    if (p && p.toString().length > 80) errs.push('Keep p at most 80 digits so the display stays readable.');

    if (errs.length) {
      warn.textContent = errs.join(' ');
      aliceLane.replaceChildren(); pubLane.replaceChildren(); bobLane.replaceChildren();
      verdict.textContent = 'Fix the inputs above to run the key exchange.';
      return;
    }

    const notes = [];
    if (!isProbablePrime(p)) {
      notes.push(`Heads up: ${p} is composite, not prime. The math still commutes, but real Diffie–Hellman uses prime clocks.`);
    }
    if (a >= p - 1n || b >= p - 1n) {
      notes.push('Tip: secrets are normally chosen in [2, p − 2]; larger exponents just wrap around mod (p − 1).');
    }
    warn.textContent = notes.join(' ');

    const A = modPow(g, a, p);
    const B = modPow(g, b, p);
    const sAlice = modPow(B, a, p);
    const sBob = modPow(A, b, p);
    const eveProd = (A * B) % p;

    stepBtn.textContent = stage >= 4 ? 'Replay from step 1' : `Next: step ${stage + 1} of 4`;

    aliceLane.replaceChildren(
      el('h4', {}, 'Alice', el('span', { class: 'tag-pill priv', text: '🔒 secret' })),
      makeBox({ label: '1. Picks private exponent', value: `a = ${a}`, eq: 'Stays on Alice’s machine' }),
      makeBox({
        label: '2. Computes public share A',
        value: `A = ${A}`,
        eq: `${g}^${a} mod ${p}`,
        cls: stage < 2 ? 'dim' : '',
      }),
      makeBox({
        label: '4. Raises Bob’s B to her a',
        value: `S = ${sAlice}`,
        eq: `${B}^${a} mod ${p} = g^(b·a) mod p`,
        cls: stage < 4 ? 'dim' : 'secret',
      }),
    );

    pubLane.replaceChildren(
      el('h4', {}, 'Public wire (Eve)', el('span', { class: 'tag-pill pub', text: '👁 public' })),
      makeBox({ label: 'Public clock & base', value: `p = ${p},  g = ${g}`, eq: 'Agreed in the open' }),
      makeBox({
        label: 'Intercepted shares',
        value: `A = ${A}   |   B = ${B}`,
        eq: 'Alice → Bob (A),  Bob → Alice (B)',
        cls: stage < 3 ? 'dim' : '',
      }),
      makeBox({
        label: 'Eve tries A × B mod p',
        value: `${eveProd} ${eveProd === sAlice ? '(coincidence!)' : '≠ ' + sAlice}`,
        eq: `That’s g^(a+b), NOT g^(a·b). To get a or b she must solve a discrete log.`,
        cls: stage < 4 ? 'dim' : 'eve-fail',
      }),
    );

    bobLane.replaceChildren(
      el('h4', {}, 'Bob', el('span', { class: 'tag-pill priv', text: '🔒 secret' })),
      makeBox({ label: '1. Picks private exponent', value: `b = ${b}`, eq: 'Stays on Bob’s machine' }),
      makeBox({
        label: '2. Computes public share B',
        value: `B = ${B}`,
        eq: `${g}^${b} mod ${p}`,
        cls: stage < 2 ? 'dim' : '',
      }),
      makeBox({
        label: '4. Raises Alice’s A to his b',
        value: `S = ${sBob}`,
        eq: `${A}^${b} mod ${p} = g^(a·b) mod p`,
        cls: stage < 4 ? 'dim' : 'secret',
      }),
    );

    if (stage < 4) {
      const msgs = [
        `Step 1 of 4: Alice and Bob agree publicly on p = ${p} and g = ${g}, and each picks a secret exponent.`,
        `Step 2 of 4: Alice computes A = ${A} and Bob computes B = ${B} using fast square-and-multiply.`,
        `Step 3 of 4: Alice sends A = ${A} and Bob sends B = ${B} across the public channel. Eve records both.`,
      ];
      verdict.textContent = msgs[stage - 1];
    } else {
      verdict.innerHTML = `<strong>✓ Shared secret proven:</strong> `
        + `Alice computed <span class="mono">B<sup>a</sup> mod p = ${sAlice}</span> and `
        + `Bob computed <span class="mono">A<sup>b</sup> mod p = ${sBob}</span>. `
        + `They match because <span class="mono">(g<sup>b</sup>)<sup>a</sup> ≡ g<sup>ab</sup> ≡ (g<sup>a</sup>)<sup>b</sup> (mod p)</span> — while Eve only ever saw <span class="mono">p, g, A, B</span>.`;
    }
  }

  for (const inp of [pIn, gIn, aIn, bIn]) {
    inp.addEventListener('input', () => { stage = 4; render(); });
  }
  randBtn.addEventListener('click', () => {
    const p = parseBig(pIn.value);
    if (p && p > 6n) {
      aIn.value = String(2n + randomBigIntBelow(p - 3n));
      bIn.value = String(2n + randomBigIntBelow(p - 3n));
    }
    stage = 4;
    render();
  });
  stepBtn.addEventListener('click', () => {
    stage = stage >= 4 ? 1 : stage + 1;
    render();
  });
  allBtn.addEventListener('click', () => {
    stage = 4;
    render();
  });

  render();
}
