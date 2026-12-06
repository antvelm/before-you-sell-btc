/**
 * Widget: simple-lock-check (the no-math version, part 4).
 *
 * "Is my lock showing?" Three plain questions about one address lead to one of four answers:
 * hidden, visible, visible-but-empty, or "look it up first". It mirrors the exposure rules of
 * chapter 8 lesson 4 and chapter 13 lesson 1:
 *   - Taproot (bc1p…) puts the public key in the address itself.
 *   - 1…, 3… and bc1q… addresses show only a hash until the address is spent from.
 *   - Coins from 2009–2010 that never moved often sit in pay-to-public-key outputs, with no hash at all.
 * Every answer has an icon and a heading in words, never colour alone. Nothing leaves the page.
 */

const STYLE_ID = 'w-slock-style';
const CSS = `
.w-slock .step { border: 1px solid var(--border); border-radius: 8px; padding: .75rem .9rem; background: var(--bg); }
.w-slock .step > p:first-child { margin-top: 0; font-weight: 650; }
.w-slock .opts { display: grid; gap: .45rem; }
.w-slock .opts .btn { text-align: left; font-weight: 500; }
.w-slock .trail { font-size: .88rem; color: var(--fg-muted); margin: 0 0 .6rem; }
.w-slock .result { border-radius: 8px; padding: .8rem .95rem; border: 2px solid var(--border); background: var(--bg); }
.w-slock .result h4 { margin: 0 0 .35rem; font-size: 1.1rem; }
.w-slock .result p { margin: .35rem 0; }
.w-slock .result.hidden-lock { border-color: var(--c-pq); }
.w-slock .result.visible-lock { border-color: var(--c-danger); }
.w-slock .result.empty-lock { border-color: var(--accent); }
.w-slock .always { font-size: .9rem; color: var(--fg-muted); }
`;

/** The decision tree. A node is a question (q + options) or a result (r). */
const TREE = {
  start: {
    q: 'When did these coins arrive, and have they moved since?',
    options: [
      ['They were mined or received in 2009–2010 and have never moved', 'ancient'],
      ['Later than that, or I am not sure', 'prefix'],
    ],
  },
  prefix: {
    q: 'What does the address start with? (Your wallet shows it on its “Receive” screen.)',
    options: [
      ['bc1p…', 'taproot'],
      ['bc1q…, or 1…, or 3…', 'spent'],
    ],
  },
  spent: {
    q: 'Has this exact address ever been used to send coins?',
    options: [
      ['No, coins only ever arrived there', 'hidden'],
      ['Yes', 'leftover'],
      ['I am not sure', 'unsure'],
    ],
  },
  leftover: {
    q: 'Are there still coins on that address now?',
    options: [
      ['Yes, some coins are still there', 'reused'],
      ['No, it is empty', 'empty'],
    ],
  },
  ancient: {
    r: 'visible-lock', icon: '👀', title: 'Probably visible',
    text: 'Many coins from Bitcoin’s first two years were sent in the oldest style, “pay to public key”, which never had a fingerprint in front of the lock. If yours are like that, the lock has been on display since day one. About 1.7 million BTC sit like this, many of them thought to be Satoshi’s.',
  },
  taproot: {
    r: 'visible-lock', icon: '👀', title: 'Visible, by design',
    text: 'Taproot addresses (bc1p…) put the lock itself in the address. That made them smaller and more private, and nobody minded while the one-way machine was one-way. A draft proposal, BIP-360, would add a new address type without this.',
  },
  hidden: {
    r: 'hidden-lock', icon: '🙈', title: 'Hidden behind its fingerprint',
    text: 'The notebook only shows a fingerprint of your lock. Even a big quantum computer would have nothing to work backwards from, until the day you spend from this address.',
  },
  reused: {
    r: 'visible-lock', icon: '👀', title: 'Visible: the address was reused',
    text: 'Sending from the address put your lock in the notebook, and coins are still sitting behind it. Most modern wallets avoid this by giving you a fresh address each time and sending “change” to a new one.',
  },
  empty: {
    r: 'empty-lock', icon: '📭', title: 'Visible, but there’s nothing behind it',
    text: 'The lock is on display, but the box is empty, so there is nothing to steal. Just don’t receive coins there again.',
  },
  unsure: {
    r: 'empty-lock', icon: '🔎', title: 'Worth a look',
    text: 'Paste the address into any block explorer: if it lists a payment going out, it has been spent from. Many wallets also hide this detail from you by using a new address for each payment and for “change”, which keeps locks hidden automatically.',
  },
};

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.append(s);
  }
  host.classList.add('w-slock');
  const trail = [];

  function show(id) {
    const node = TREE[id];
    const crumbs = trail.length ? `<p class="trail">${trail.map((t) => `✓ ${t}`).join('<br>')}</p>` : '';
    if (node.q) {
      host.innerHTML = `${crumbs}<div class="step"><p id="slock-q">${node.q}</p>
        <div class="opts" role="group" aria-labelledby="slock-q">
          ${node.options.map(([label], i) => `<button type="button" class="btn" data-i="${i}">${label}</button>`).join('')}
        </div></div>`;
      host.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        const [label, next] = node.options[Number(b.dataset.i)];
        trail.push(label);
        show(next);
        host.querySelector('button')?.focus();
      }));
    } else {
      host.innerHTML = `${crumbs}<div class="result ${node.r}" role="status">
          <h4><span aria-hidden="true">${node.icon}</span> ${node.title}</h4>
          <p>${node.text}</p>
          <p class="always">Whatever the answer: every address shows its lock for the few minutes a payment waits to be confirmed.
            That only matters once quantum computers are fast enough to win that race.</p>
        </div>
        <div class="controls"><button type="button" class="btn" data-act="again">↺ Check another address</button></div>`;
      host.querySelector('[data-act="again"]').addEventListener('click', () => { trail.length = 0; show('start'); host.querySelector('button')?.focus(); });
    }
  }
  show('start');
}
