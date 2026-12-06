/**
 * Widget: utxo-anatomy. Interactive UTXO & transaction flow explorer showing
 * inputs (unlocking witness revealing pubkey) → outputs (locking scripts + change),
 * live amount/change math, and why address reuse turns short exposure into permanent exposure.
 */

const STYLE_ID = 'w-utxo-style';
const CSS = `
.w-utxo .tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .75rem; }
.w-utxo .tabs button[aria-pressed="true"] {
  background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical);
}
.w-utxo .tabs button[aria-pressed="true"].bad {
  background: var(--c-danger-bg); border-color: var(--c-danger); color: var(--c-danger);
}
.w-utxo .flow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: .75rem;
  align-items: stretch;
  margin-top: .75rem;
}
.w-utxo .col { display: grid; gap: .6rem; align-content: start; }
.w-utxo .col-title {
  font-size: .82rem; text-transform: uppercase; letter-spacing: .06em;
  color: var(--fg-muted); font-weight: 700; margin: 0;
}
.w-utxo .mid {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: .65rem .75rem; border-radius: 8px; background: var(--bg-sunk);
  border: 1px dashed var(--border); text-align: center; min-width: 7.5rem;
}
.w-utxo .mid .fee { font-family: var(--font-mono); font-size: .85rem; font-weight: 700; color: var(--accent); margin-top: .35rem; }
.w-utxo .card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .7rem .8rem;
  background: var(--bg);
  text-align: left;
  cursor: pointer;
  color: var(--fg);
  font: inherit;
  width: 100%;
  min-height: 2.75rem;
}
.w-utxo .card:hover { border-color: var(--fg-muted); }
.w-utxo .card[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent);
}
.w-utxo .card.danger { border-left: 4px solid var(--c-danger); }
.w-utxo .card.safe { border-left: 4px solid var(--c-pq); }
.w-utxo .card.spent { border-left: 4px solid var(--c-classical); }
.w-utxo .card-top {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: .3rem;
}
.w-utxo .amt { font-family: var(--font-mono); font-weight: 750; font-size: 1rem; }
.w-utxo .addr { font-family: var(--font-mono); font-size: .78rem; color: var(--fg-muted); overflow-wrap: anywhere; margin-top: .25rem; }
.w-utxo .script {
  font-family: var(--font-mono); font-size: .76rem; background: var(--bg-sunk);
  padding: .35rem .5rem; border-radius: 6px; margin-top: .4rem; overflow-wrap: anywhere;
}
.w-utxo .pill {
  display: inline-block; font-size: .74rem; font-weight: 700;
  padding: .1rem .45rem; border-radius: 999px; margin-top: .4rem;
}
.w-utxo .pill.danger { background: var(--c-danger-bg); color: var(--c-danger); border: 1px solid color-mix(in srgb, var(--c-danger) 45%, transparent); }
.w-utxo .pill.safe { background: var(--c-pq-bg); color: var(--c-pq); border: 1px solid color-mix(in srgb, var(--c-pq) 45%, transparent); }
.w-utxo .pill.info { background: var(--c-classical-bg); color: var(--c-classical); border: 1px solid color-mix(in srgb, var(--c-classical) 45%, transparent); }
.w-utxo .inspector {
  margin-top: .85rem; padding: .8rem .95rem; border-radius: 8px;
  border: 2px solid var(--border); background: var(--bg);
}
.w-utxo .inspector.danger { border-color: var(--c-danger); background: var(--c-danger-bg); }
.w-utxo .inspector.safe { border-color: var(--c-pq); background: var(--c-pq-bg); }
.w-utxo .inspector h4 { margin: 0 0 .35rem; font-size: .98rem; }
.w-utxo .inspector p { margin: .25rem 0 0; font-size: .9rem; }
@media (max-width: 720px) {
  .w-utxo .flow { grid-template-columns: 1fr; }
  .w-utxo .mid { flex-direction: row; justify-content: space-between; gap: .5rem; min-width: 0; }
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

const SCENARIOS = {
  fresh: {
    label: '✓ Fresh change address (best practice)',
    bad: false,
    inAddr: 'bc1q_alice_old_8f2a…91c',
    inType: 'P2WPKH',
    inWitness: 'Witness: [ECDSA_sig_71B] [02a49f…PubKey_Alice_Old]',
    changeAddr: 'bc1q_alice_NEW_4d7e…3b0',
    changeType: 'P2WPKH (brand-new key!)',
    changeLock: 'OP_0 HASH160(PubKey_Alice_NEW)',
    changeSafe: true,
    changePill: '✓ Change pubkey still hidden',
    summaryKind: 'safe',
    summaryTitle: '✓ Short exposure only (~10 min mempool window)',
    summaryText: 'Spending revealed PubKey_Alice_Old, but its balance is now 0 BTC — nothing left to steal! Alice\'s remaining change sits at a fresh address bc1q_alice_NEW whose public key has never been revealed.',
  },
  reused: {
    label: '⚠ Reused address (dangerous!)',
    bad: true,
    inAddr: 'bc1q_alice_old_8f2a…91c',
    inType: 'P2WPKH',
    inWitness: 'Witness: [ECDSA_sig_71B] [02a49f…PubKey_Alice_Old]',
    changeAddr: 'bc1q_alice_old_8f2a…91c  (SAME ADDRESS!)',
    changeType: 'P2WPKH (REUSED KEY!)',
    changeLock: 'OP_0 HASH160(PubKey_Alice_Old)',
    changeSafe: false,
    changePill: '⚠ PERMANENT EXPOSURE — pubkey already on chain!',
    summaryKind: 'danger',
    summaryTitle: '✗ Long exposure created by address reuse!',
    summaryText: 'Because Alice sent her change back to bc1q_alice_old, the input witness just published PubKey_Alice_Old permanently on the blockchain — while her remaining change still sits locked to that exact same key. A future quantum attacker has years, not minutes, to solve d from Q.',
  },
  taproot: {
    label: 'Taproot spend (P2TR)',
    bad: false,
    inAddr: 'bc1p_alice_tr_7c11…e4a',
    inType: 'P2TR (Schnorr)',
    inWitness: 'Witness: [Schnorr_sig_64B]  (pubkey already in prev script!)',
    changeAddr: 'bc1p_alice_tr2_99a0…12f',
    changeType: 'P2TR (fresh key, but tweaked Q\' is on chain)',
    changeLock: 'OP_1 <32-byte tweaked x-only PubKey_Alice_TR2>',
    changeSafe: false,
    changePill: '⚠ Tweaked pubkey visible at rest',
    summaryKind: 'danger',
    summaryTitle: '⚠ Taproot exposes the tweaked output key at rest',
    summaryText: 'Taproot shrinks the witness to a single 64-byte Schnorr signature because the tweaked x-only public key sits directly in the bc1p… output script from the moment coins arrive — even before you ever spend them.',
  },
};

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wutxo${++uid}`;

  const state = {
    scenario: 'fresh',
    paySats: 35000000, // 0.35 BTC out of 1.00 BTC
    feeSats: 20000,    // 0.0002 BTC
    totalSats: 100000000,
    selected: 'change', // 'input' | 'bob' | 'change'
  };

  const tabBtns = Object.entries(SCENARIOS).map(([key, sc]) => {
    const b = el('button', {
      type: 'button',
      class: `btn${sc.bad ? ' bad' : ''}`,
      'aria-pressed': String(key === state.scenario),
      text: sc.label,
    });
    b.addEventListener('click', () => {
      state.scenario = key;
      tabBtns.forEach(([k, btn]) => btn.setAttribute('aria-pressed', String(k === key)));
      render();
    });
    return [key, b];
  });

  const paySlider = el('input', {
    type: 'range', id: `${id}-pay`, min: '5', max: '95', step: '5', value: '35',
  });
  const payOut = el('output', { for: `${id}-pay`, class: 'mono', text: '0.35 BTC' });

  const flowEl = el('div', { class: 'flow' });
  const inspectorEl = el('div', { class: 'inspector', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-utxo' },
    el('div', { class: 'tabs', role: 'group', 'aria-label': 'Transaction scenario' }, ...tabBtns.map(([, b]) => b)),
    el('div', { class: 'controls' },
      el('label', { for: `${id}-pay` }, 'Pay Bob (out of a 1.00 BTC UTXO)', paySlider, payOut)),
    flowEl,
    inspectorEl));

  const fmtBtc = (sats) => (sats / 1e8).toFixed(4) + ' BTC';

  function render() {
    const sc = SCENARIOS[state.scenario];
    const changeSats = state.totalSats - state.paySats - state.feeSats;
    payOut.textContent = fmtBtc(state.paySats);

    const makeCard = (key, cls, title, amt, addr, script, pillCls, pillText) => {
      const btn = el('button', {
        type: 'button',
        class: `card ${cls}`,
        'aria-pressed': String(state.selected === key),
      },
      el('div', { class: 'card-top' }, el('strong', { text: title }), el('span', { class: 'amt', text: amt })),
      el('div', { class: 'addr', text: addr }),
      el('div', { class: 'script', text: script }),
      el('span', { class: `pill ${pillCls}`, text: pillText }));
      btn.addEventListener('click', () => {
        state.selected = key;
        render();
      });
      return btn;
    };

    const inCard = makeCard(
      'input', 'spent',
      `Input #0 (${sc.inType})`,
      fmtBtc(state.totalSats),
      `Spends prev UTXO: ${sc.inAddr}`,
      sc.inWitness,
      'info',
      'Spent whole · Pubkey revealed on spend');

    const midBox = el('div', { class: 'mid' },
      el('strong', { text: 'Transaction' }),
      el('span', { class: 'muted', text: 'Inputs → Outputs' }),
      el('div', { class: 'fee', text: `Fee: ${fmtBtc(state.feeSats)}` }),
      el('span', { class: 'muted', text: '(in − out)' }));

    const bobCard = makeCard(
      'bob', 'safe',
      'Output #0 · Payment to Bob (P2WPKH)',
      fmtBtc(state.paySats),
      'bc1q_bob_fresh_2c91…7e1',
      'OP_0 HASH160(PubKey_Bob)',
      'safe',
      '✓ Unspent · Bob\'s pubkey hidden');

    const changeCard = makeCard(
      'change', sc.changeSafe ? 'safe' : 'danger',
      `Output #1 · Alice's Change (${sc.changeType})`,
      fmtBtc(changeSats),
      sc.changeAddr,
      sc.changeLock,
      sc.changeSafe ? 'safe' : 'danger',
      sc.changePill);

    flowEl.replaceChildren(
      el('div', { class: 'col' }, el('p', { class: 'col-title', text: '1. Inputs (destroyed)' }), inCard),
      midBox,
      el('div', { class: 'col' }, el('p', { class: 'col-title', text: '2. New UTXOs (created)' }), bobCard, changeCard));

    // Inspector detail based on selected card + scenario
    let inspKind = sc.summaryKind;
    let inspTitle = sc.summaryTitle;
    let inspLines = [sc.summaryText];

    if (state.selected === 'input') {
      inspKind = '';
      inspTitle = 'Input #0: tearing up the old 1.0000 BTC bill';
      inspLines = [
        'Bitcoin has no "account balances." Alice cannot shave 0.35 BTC off her coin — she must spend the entire 1.0000 BTC UTXO, send 0.3500 BTC to Bob, and send 0.6498 BTC back to herself as change. The leftover 0.0002 BTC goes implicitly to the miner.',
        state.scenario === 'taproot'
          ? 'In Taproot, the witness only carries the 64-byte Schnorr signature, because the tweaked public key was already visible in the previous output script.'
          : 'In P2WPKH, this witness is the exact moment PubKey_Alice_Old is published to every node on the network.',
      ];
    } else if (state.selected === 'bob') {
      inspKind = 'safe';
      inspTitle = 'Output #0: Bob\'s freshly locked UTXO';
      inspLines = [
        `Locks ${fmtBtc(state.paySats)} to Bob's 20-byte HASH160. Nobody — not even a future quantum computer — can see Bob's raw public key until the day Bob spends this UTXO.`,
      ];
    }

    inspectorEl.className = `inspector ${inspKind}`;
    inspectorEl.replaceChildren(
      el('h4', { text: inspTitle }),
      ...inspLines.map((t) => el('p', { text: t })));
  }

  paySlider.addEventListener('input', () => {
    state.paySats = Number(paySlider.value) * 1000000;
    render();
  });

  render();
}
