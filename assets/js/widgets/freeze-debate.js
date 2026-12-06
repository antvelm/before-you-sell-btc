/**
 * Widget: freeze-debate. Interactive, strictly neutral explorer of Bitcoin's hardest
 * social question: what should happen to unmigrated / lost quantum-vulnerable coins?
 * Presents each camp's strongest arguments, hardest counter-questions, and sources
 * with explicitly no verdict (BYS-OD-10).
 */

const STYLE_ID = 'w-freeze-style';
const DATA_URL = new URL('../../../data/state-of-play.json', import.meta.url);

const CSS = `
.w-freeze .neutral-banner {
  background: var(--bg-sunk);
  border: 1px solid var(--border);
  border-left: 4px solid var(--accent);
  border-radius: 8px;
  padding: .6rem .85rem;
  font-size: .9rem;
  margin-bottom: .9rem;
}
.w-freeze .tabs {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem;
  margin-bottom: .9rem;
}
.w-freeze .tab {
  font: inherit;
  font-size: .88rem;
  font-weight: 600;
  cursor: pointer;
  min-height: 2.75rem;
  padding: .45rem .8rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-sunk);
  color: var(--fg);
}
.w-freeze .tab:hover { border-color: var(--fg-muted); }
.w-freeze .tab[aria-selected="true"] {
  background: var(--bg-elev);
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}
.w-freeze .panel {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .95rem 1.05rem;
  background: var(--bg);
}
.w-freeze .panel h4 { margin: 0 0 .35rem; font-size: 1.08rem; }
.w-freeze .panel .tagline { margin: 0 0 .8rem; color: var(--fg-muted); font-size: .95rem; }
.w-freeze .cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: .85rem;
}
.w-freeze .box {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
  background: var(--bg-sunk);
}
.w-freeze .box.pro { border-top: 3px solid var(--c-classical); }
.w-freeze .box.challenge { border-top: 3px solid var(--c-quantum); }
.w-freeze .box h5 {
  margin: 0 0 .45rem;
  font-size: .86rem;
  text-transform: uppercase;
  letter-spacing: .05em;
  color: var(--fg-muted);
}
.w-freeze .box ul { margin: 0; padding-left: 1.15rem; font-size: .93rem; line-height: 1.5; }
.w-freeze .box li { margin-bottom: .35rem; }
.w-freeze .refs {
  margin-top: .85rem;
  padding-top: .65rem;
  border-top: 1px dashed var(--border);
  font-size: .85rem;
  color: var(--fg-muted);
  display: flex;
  flex-wrap: wrap;
  gap: .35rem .9rem;
}
.w-freeze .matrix-wrap { overflow-x: auto; }
.w-freeze table { margin: 0; font-size: .88rem; }
.w-freeze th, .w-freeze td { padding: .5rem .6rem; }
.w-freeze .asof { font-size: .84rem; color: var(--fg-muted); margin: .75rem 0 0; }
`;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

let uid = 0;

export async function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }

  let data = { asOf: '2026-12-05', bitcoinProposals: [], exposedSupply: [] };
  try {
    const res = await fetch(DATA_URL);
    if (res.ok) data = await res.json();
  } catch {
    /* keep static fallback */
  }

  const bip361 = (data.bitcoinProposals || []).find((p) => p.id === 'BIP-361');
  const bip361Url = bip361?.source || 'https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki';
  const googleSrc = (data.exposedSupply || []).find((s) => s.who.includes('Google'))?.source || 'https://arxiv.org/abs/2603.28846';
  const glassnodeSrc = (data.exposedSupply || []).find((s) => s.who.includes('Glassnode'))?.source || 'https://research.glassnode.com/measuring-bitcoins-quantum-exposed-supply/';

  const id = `wfreeze${++uid}`;

  const POSITIONS = [
    {
      key: 'freeze',
      tabLabel: '1. Freeze / sunset (BIP-361)',
      title: 'Case for a legacy signature sunset (e.g., BIP-361 Phase B)',
      tagline: 'Give holders years of warning to migrate, then disable legacy ECDSA/Schnorr spends so a quantum attacker cannot sweep millions of abandoned coins.',
      pros: [
        'Prevents a multi-million-BTC windfall to whoever builds the first cryptographically relevant quantum computer — over 1.7M BTC sit in early P2PK outputs alone, and 6M+ BTC have exposed keys.',
        'Protects honest holders from a massive supply shock and avoids funding a single state or corporate attacker with tens or hundreds of billions of dollars in stolen bitcoin.',
        'Long lead time: BIP-361 sketches ~3 years before blocking sends to legacy outputs (Phase A) and ~5 years before restricting legacy spends (Phase B), giving active owners ample notice.',
        'Frames freezing not as confiscation, but as retiring broken cryptography — the way TLS stopped accepting MD5 and RC4 once they became unsafe.',
      ],
      challenges: [
        'Breaks the promise that a valid private key can always spend its coins, even after decades in cold storage, inheritance vaults, or long-term custody.',
        'Sets a governance precedent: once Bitcoin uses a soft fork to freeze a class of coins on a schedule, future actors may argue for freezing other coins for other reasons.',
        'Hard to time safely: freeze too early and you lock out legitimate slow-moving holders; freeze too late and the attacker already swept the coins.',
      ],
      refs: [
        { label: 'BIP-361 Draft (primary)', href: bip361Url },
        { label: 'Google Quantum AI paper (primary)', href: googleSrc },
      ],
    },
    {
      key: 'nofreeze',
      tabLabel: '2. Never freeze',
      title: 'Case against freezing (never confiscate or void valid keys)',
      tagline: 'Upgrade Bitcoin with post-quantum outputs for everyone who wants them, but never invalidate old UTXOs by consensus rule.',
      pros: [
        'Preserves Bitcoin’s foundational social contract: consensus enforces math, not deadlines. Nobody — not developers, miners, nor a majority of users — gets to declare someone else’s coins expired.',
        'Avoids the nightmare of distinguishing truly lost coins from coins held by heirs, institutions, prisoners, or offline long-term savers who miss a migration window.',
        'Recognizes that stolen coins still have to be sold into markets; while painful, a one-time redistribution of old coins may be less fatal to Bitcoin’s long-term credibility than proving coins can be confiscated by soft fork.',
        'Avoids a contentious chain split if a large minority refuses to run code that invalidates legacy UTXOs.',
      ],
      challenges: [
        'Accepts that the first party to build a fast CRQC could legally (under protocol rules) claim ~1.7M+ P2PK coins — including Satoshi’s earliest blocks — plus any other exposed unmigrated UTXOs.',
        'Creates an enormous financial bounty for building a secret quantum computer before telling the world, incentivizing covert state-level attacks.',
        'A sudden flood of recovered Satoshi-era coins could severely shake confidence in Bitcoin’s monetary stability anyway.',
      ],
      refs: [
        { label: 'Glassnode exposed supply report (primary)', href: glassnodeSrc },
        { label: 'Chaincode quantum discussion (primary)', href: 'https://delvingbitcoin.org/t/bitcoin-and-quantum-computing/1730' },
      ],
    },
    {
      key: 'middle',
      tabLabel: '3. Middle paths & rescue',
      title: 'Middle paths: rate-limiting & zero-knowledge rescue research',
      tagline: 'Can engineering soften the binary choice between "burn old coins" and "let an attacker sweep everything in a day"?',
      pros: [
        'Zero-knowledge seed rescue (research noted in BIP-361): if legacy signatures are frozen, owners of BIP-32/BIP-39 hashed addresses could prove in a quantum-resistant ZK proof that they know the original seed — unlocking their coins even after the deadline.',
        'Rate-limiting legacy spends (e.g., Hourglass v2): cap P2PK spends to a tiny trickle (such as 1 BTC per block), turning a sudden 1.7M BTC dump into a multi-decade drip that blunts market shock without outright confiscation.',
        'Staged decisions: ship safe post-quantum outputs first (so anyone can opt in right away), and only revisit sunset rules if and when real quantum hardware approaches cryptographically relevant scale.',
      ],
      challenges: [
        'ZK seed rescue cannot help raw P2PK coins (~1.7M+ BTC): those keys predate HD seeds, and anyone who breaks P2PK with Shor knows the exact same private key as the original owner.',
        'Rate-limiting still changes the spending rules of existing outputs — purists argue a decades-long spend cap is still a soft confiscation.',
        'Waiting until hardware is visibly close risks running out of consensus time if progress jumps faster than expected.',
      ],
      refs: [
        { label: 'BIP-361 rescue notes (primary)', href: bip361Url },
        { label: 'Dec 2026 developer statement (primary)', href: 'https://delvingbitcoin.org/t/joint-statement-on-post-quantum-signature-prioritization/3166' },
      ],
    },
    {
      key: 'compare',
      tabLabel: '4. Side-by-side matrix',
      isMatrix: true,
    },
  ];

  let active = 'freeze';

  const banner = el('div', { class: 'neutral-banner' },
    el('strong', { text: 'No verdict: ' }),
    'This debate pits two real Bitcoin values — ',
    el('em', { text: 'immutability of property rights' }),
    ' and ',
    el('em', { text: 'monetary security against quantum theft' }),
    ' — directly against each other. Explore every camp’s strongest case below.');

  const tablist = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Positions on unmigrated quantum-vulnerable coins' });
  const panel = el('div', { class: 'panel', role: 'tabpanel', tabindex: '0' });

  const tabBtns = POSITIONS.map((p, idx) => {
    const b = el('button', {
      type: 'button',
      class: 'tab',
      role: 'tab',
      id: `${id}-tab-${p.key}`,
      'aria-selected': String(p.key === active),
      'aria-controls': `${id}-panel`,
      tabindex: p.key === active ? '0' : '-1',
      text: p.tabLabel,
    });
    b.addEventListener('click', () => {
      active = p.key;
      render();
    });
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      let next = idx;
      if (e.key === 'ArrowRight') next = (idx + 1) % POSITIONS.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + POSITIONS.length) % POSITIONS.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = POSITIONS.length - 1;
      active = POSITIONS[next].key;
      render();
      tabBtns[next].focus();
    });
    tablist.append(b);
    return b;
  });

  panel.id = `${id}-panel`;

  function renderMatrix() {
    const table = el('table', {},
      el('thead', {},
        el('tr', {},
          el('th', { scope: 'col', text: 'Dimension' }),
          el('th', { scope: 'col', text: 'Freeze / sunset' }),
          el('th', { scope: 'col', text: 'Never freeze' }),
          el('th', { scope: 'col', text: 'Middle paths' }))),
      el('tbody', {},
        el('tr', {},
          el('th', { scope: 'row', text: 'Core value' }),
          el('td', { text: 'Monetary stability & denying attackers a huge bounty' }),
          el('td', { text: 'Absolute property rights & credible neutrality' }),
          el('td', { text: 'Minimize harm while preserving recovery where mathematically possible' })),
        el('tr', {},
          el('th', { scope: 'row', text: 'Lost P2PK coins (~1.7M+)' }),
          el('td', { text: 'Permanently unspendable (effectively burned)' }),
          el('td', { text: 'Claimable by the first fast CRQC operator' }),
          el('td', { text: 'Trickle-capped (Hourglass) or deferred until hardware is close' })),
        el('tr', {},
          el('th', { scope: 'row', text: 'Active but offline holders' }),
          el('td', { text: 'Must migrate before deadline (or rely on ZK rescue if hashed)' }),
          el('td', { text: 'No consensus deadline, but vulnerable if key was exposed' }),
          el('td', { text: 'ZK seed rescue could unlock hashed HD wallets even after sunset' })),
        el('tr', {},
          el('th', { scope: 'row', text: 'Hardest risk' }),
          el('td', { text: 'Precedent of soft-fork confiscation & locking out real owners' }),
          el('td', { text: 'Multi-million-BTC theft & supply shock from CRQC' }),
          el('td', { text: 'Added protocol complexity; still cannot rescue raw P2PK' }))));

    panel.replaceChildren(
      el('h4', { text: 'Side-by-side comparison' }),
      el('p', { class: 'tagline', text: 'Every option trades one serious risk against another.' }),
      el('div', { class: 'matrix-wrap' }, table),
    );
  }

  function render() {
    POSITIONS.forEach((p, i) => {
      const sel = p.key === active;
      tabBtns[i].setAttribute('aria-selected', String(sel));
      tabBtns[i].setAttribute('tabindex', sel ? '0' : '-1');
    });
    panel.setAttribute('aria-labelledby', `${id}-tab-${active}`);

    const pos = POSITIONS.find((p) => p.key === active);
    if (pos.isMatrix) {
      renderMatrix();
      return;
    }

    const proBox = el('div', { class: 'box pro' },
      el('h5', { text: 'Strongest arguments for this view' }),
      el('ul', {}, ...pos.pros.map((t) => el('li', { text: t }))));

    const chalBox = el('div', { class: 'box challenge' },
      el('h5', { text: 'Hardest counter-questions it faces' }),
      el('ul', {}, ...pos.challenges.map((t) => el('li', { text: t }))));

    const refsRow = el('div', { class: 'refs' },
      el('span', { text: 'Sources:' }),
      ...pos.refs.map((r) => el('a', { href: r.href, rel: 'noopener', target: '_blank', text: `${r.label} ↗` })));

    panel.replaceChildren(
      el('h4', { text: pos.title }),
      el('p', { class: 'tagline', text: pos.tagline }),
      el('div', { class: 'cols' }, proBox, chalBox),
      refsRow,
    );
  }

  const asof = el('p', {
    class: 'asof',
    text: `Linked figures and proposal status from data/state-of-play.json (as of ${data.asOf}). Not financial advice.`,
  });

  host.append(el('div', { class: 'w-freeze' }, banner, tablist, panel, asof));
  render();
}
