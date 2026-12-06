/**
 * Widget: merkle-tree. Live 4-transaction real SHA-256d Merkle tree builder.
 * Edit any transaction to watch exact hashes ripple up to the root, and toggle
 * an SPV inclusion proof for any chosen transaction.
 */
import { sha256d } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex, concatBytes } from '../lib/bytes.js';

const STYLE_ID = 'w-merkle-style';
const CSS = `
.w-merkle .bar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin-bottom: .75rem; }
.w-merkle .bar button[aria-pressed="true"] {
  background: var(--c-classical-bg); border-color: var(--c-classical); color: var(--c-classical);
}
.w-merkle .tree { display: grid; gap: .75rem; margin-top: .5rem; }
.w-merkle .level { display: grid; gap: .6rem; }
.w-merkle .level.l1 { grid-template-columns: minmax(0, 1fr); max-width: 28rem; margin: 0 auto; width: 100%; }
.w-merkle .level.l2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.w-merkle .level.l3 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.w-merkle .node {
  border: 2px solid var(--border);
  border-radius: 8px;
  padding: .55rem .65rem;
  background: var(--bg);
}
.w-merkle .node.changed {
  border-color: var(--c-danger);
  background: var(--c-danger-bg);
}
.w-merkle .node.spv-target {
  border-color: var(--c-classical);
  background: var(--c-classical-bg);
}
.w-merkle .node.spv-sibling {
  border-color: var(--accent);
  border-style: dashed;
  background: var(--bg-elev);
}
.w-merkle .node.spv-computed {
  border-color: var(--c-pq);
  background: var(--c-pq-bg);
}
.w-merkle .node-head {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .25rem;
  font-size: .82rem; font-weight: 700;
}
.w-merkle .tag-mini {
  font-size: .7rem; font-weight: 700; padding: .08rem .4rem; border-radius: 999px;
  border: 1px solid currentColor;
}
.w-merkle .tag-mini.changed { color: var(--c-danger); }
.w-merkle .tag-mini.target { color: var(--c-classical); }
.w-merkle .tag-mini.sibling { color: var(--accent); }
.w-merkle .tag-mini.computed { color: var(--c-pq); }
.w-merkle .hash {
  font-family: var(--font-mono); font-size: .76rem;
  background: var(--bg-sunk); padding: .3rem .45rem; border-radius: 5px;
  margin-top: .3rem; overflow-wrap: anywhere;
}
.w-merkle .node.changed .hash,
.w-merkle .node.spv-target .hash,
.w-merkle .node.spv-computed .hash { background: var(--bg-elev); }
.w-merkle .tx-input {
  width: 100%; font-family: var(--font-mono); font-size: .8rem;
  min-height: 2.75rem; padding: .35rem .45rem; margin-top: .35rem;
  border: 1px solid var(--border); border-radius: 6px;
  background: var(--bg-elev); color: var(--fg);
}
.w-merkle .conn {
  text-align: center; font-family: var(--font-mono); font-size: .78rem; color: var(--fg-muted);
  line-height: 1;
}
.w-merkle .spv-box {
  margin-top: .85rem; padding: .75rem .9rem; border-radius: 8px;
  border: 1px solid var(--border); background: var(--bg); font-size: .9rem;
}
.w-merkle .spv-box.active {
  border-color: var(--c-pq); background: var(--c-pq-bg);
}
.w-merkle .spv-box code { background: var(--bg-elev); }
@media (max-width: 720px) {
  .w-merkle .level.l3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 440px) {
  .w-merkle .level.l2, .w-merkle .level.l3 { grid-template-columns: 1fr; }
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

const DEFAULTS = [
  'Coinbase: 3.125 BTC → Miner',
  'Alice → Bob: 0.35 BTC',
  'Carol → Dave: 1.20 BTC',
  'Eve → Frank: 0.08 BTC',
];

const shortH = (hex) => `${hex.slice(0, 12)}…${hex.slice(-8)}`;

function computeTree(txs) {
  const leaves = txs.map((t) => sha256d(utf8ToBytes(t)));
  const hAB = sha256d(concatBytes(leaves[0], leaves[1]));
  const hCD = sha256d(concatBytes(leaves[2], leaves[3]));
  const root = sha256d(concatBytes(hAB, hCD));
  return {
    leaves: leaves.map(bytesToHex),
    hAB: bytesToHex(hAB),
    hCD: bytesToHex(hCD),
    root: bytesToHex(root),
    raw: { leaves, hAB, hCD, root },
  };
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  }
  const id = `wmk${++uid}`;

  const state = {
    txs: [...DEFAULTS],
    baseline: computeTree(DEFAULTS),
    spvMode: false,
    spvIdx: 1, // prove Tx B by default
  };

  const tamperBtn = el('button', { type: 'button', class: 'btn', text: 'Tamper Tx B (0.35 → 35.0 BTC)' });
  const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset to baseline' });
  const spvBtn = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Show SPV inclusion proof' });
  const spvSel = el('select', { id: `${id}-spvsel`, class: 'input', style: 'width:auto' },
    el('option', { value: '0', text: 'Prove Tx A' }),
    el('option', { value: '1', text: 'Prove Tx B', selected: '' }),
    el('option', { value: '2', text: 'Prove Tx C' }),
    el('option', { value: '3', text: 'Prove Tx D' }));
  const spvSelWrap = el('label', { for: `${id}-spvsel`, hidden: '' }, 'Target:', spvSel);

  const bar = el('div', { class: 'bar' }, tamperBtn, resetBtn, spvBtn, spvSelWrap);

  // Create persistent inputs so editing doesn't lose cursor focus!
  const txInputs = DEFAULTS.map((val, i) => {
    const inp = el('input', {
      type: 'text',
      id: `${id}-tx${i}`,
      class: 'tx-input',
      value: val,
      'aria-label': `Transaction ${['A', 'B', 'C', 'D'][i]}`,
      autocomplete: 'off',
      spellcheck: 'false',
    });
    inp.addEventListener('input', () => {
      state.txs[i] = inp.value;
      renderNodes();
    });
    return inp;
  });

  // Static DOM shells updated in place
  const nodeRoot = el('div', { class: 'node' });
  const nodeAB = el('div', { class: 'node' });
  const nodeCD = el('div', { class: 'node' });
  const leafHashEls = [0, 1, 2, 3].map(() => el('div', { class: 'hash' }));
  const leafHeadEls = [0, 1, 2, 3].map(() => el('div', { class: 'node-head' }));
  const leafNodes = [0, 1, 2, 3].map((i) =>
    el('div', { class: 'node' }, leafHeadEls[i], leafHashEls[i], txInputs[i]));

  const treeEl = el('div', { class: 'tree' },
    el('div', { class: 'level l1' }, nodeRoot),
    el('div', { class: 'conn', 'aria-hidden': 'true', text: '▲   SHA-256d( H(A‖B) ‖ H(C‖D) )   ▲' }),
    el('div', { class: 'level l2' }, nodeAB, nodeCD),
    el('div', { class: 'conn', 'aria-hidden': 'true', text: '▲  SHA-256d(H(A)‖H(B))      SHA-256d(H(C)‖H(D))  ▲' }),
    el('div', { class: 'level l3' }, ...leafNodes));

  const spvBox = el('div', { class: 'spv-box', 'aria-live': 'polite' });

  host.append(el('div', { class: 'w-merkle' }, bar, treeEl, spvBox));

  function badge(cls, text) {
    return el('span', { class: `tag-mini ${cls}`, text });
  }

  function renderNodes() {
    const cur = computeTree(state.txs);
    const base = state.baseline;
    const names = ['A', 'B', 'C', 'D'];

    const spv = state.spvMode;
    const idx = state.spvIdx;
    const sibLeaf = idx ^ 1;            // sibling at leaf level
    const isLeftBranch = idx < 2;       // true if in AB branch

    // Helper for role
    const roleFor = (which) => {
      if (spv) {
        if (which === `leaf-${idx}`) return { cls: 'spv-target', b: badge('target', 'Target tx') };
        if (which === `leaf-${sibLeaf}`) return { cls: 'spv-sibling', b: badge('sibling', 'Proof sibling #1') };
        if (which === 'AB') {
          return isLeftBranch
            ? { cls: 'spv-computed', b: badge('computed', 'Recomputed') }
            : { cls: 'spv-sibling', b: badge('sibling', 'Proof sibling #2') };
        }
        if (which === 'CD') {
          return !isLeftBranch
            ? { cls: 'spv-computed', b: badge('computed', 'Recomputed') }
            : { cls: 'spv-sibling', b: badge('sibling', 'Proof sibling #2') };
        }
        if (which === 'root') return { cls: 'spv-computed', b: badge('computed', 'Matches header ✓') };
        return { cls: '', b: null };
      }
      // Diff mode vs baseline
      let diff = false;
      if (which === 'root') diff = cur.root !== base.root;
      else if (which === 'AB') diff = cur.hAB !== base.hAB;
      else if (which === 'CD') diff = cur.hCD !== base.hCD;
      else {
        const i = Number(which.split('-')[1]);
        diff = cur.leaves[i] !== base.leaves[i];
      }
      return diff ? { cls: 'changed', b: badge('changed', '≠ Changed!') } : { cls: '', b: null };
    };

    const paintBox = (nodeEl, title, hex, role) => {
      nodeEl.className = `node ${role.cls}`.trim();
      const head = el('div', { class: 'node-head' }, el('span', { text: title }));
      if (role.b) head.append(role.b);
      nodeEl.replaceChildren(head, el('div', { class: 'hash', text: hex, title: hex }));
    };

    paintBox(nodeRoot, 'Merkle Root (lives in the 80-byte block header)', cur.root, roleFor('root'));
    paintBox(nodeAB, 'Branch H(A ‖ B)', shortH(cur.hAB), roleFor('AB'));
    paintBox(nodeCD, 'Branch H(C ‖ D)', shortH(cur.hCD), roleFor('CD'));

    for (let i = 0; i < 4; i++) {
      const role = roleFor(`leaf-${i}`);
      leafNodes[i].className = `node ${role.cls}`.trim();
      leafHeadEls[i].replaceChildren(el('span', { text: `Tx ${names[i]} · SHA-256d` }));
      if (role.b) leafHeadEls[i].append(role.b);
      leafHashEls[i].textContent = shortH(cur.leaves[i]);
      leafHashEls[i].title = cur.leaves[i];
    }

    if (spv) {
      const targetName = names[idx];
      const sibName = names[sibLeaf];
      const branchSibName = isLeftBranch ? 'H(C ‖ D)' : 'H(A ‖ B)';
      const myBranchName = isLeftBranch ? 'H(A ‖ B)' : 'H(C ‖ D)';
      // Re-verify using ONLY target tx + 2 sibling hashes!
      const hLeaf = sha256d(utf8ToBytes(state.txs[idx]));
      const hBranch = idx % 2 === 0
        ? sha256d(concatBytes(hLeaf, cur.raw.leaves[sibLeaf]))
        : sha256d(concatBytes(cur.raw.leaves[sibLeaf], hLeaf));
      const hRootCheck = isLeftBranch
        ? sha256d(concatBytes(hBranch, cur.raw.hCD))
        : sha256d(concatBytes(cur.raw.hAB, hBranch));
      const matches = bytesToHex(hRootCheck) === cur.root;

      spvBox.className = 'spv-box active';
      spvBox.innerHTML =
        `<strong>SPV inclusion proof for Tx ${targetName}:</strong> `
        + `A phone wallet does <em>not</em> need the other transactions. Given just <strong>2 sibling hashes</strong> `
        + `(<code>H(${sibName})</code> and <code>${branchSibName}</code> = 64 bytes), it recomputes `
        + `<code>${myBranchName}</code> → <code>Merkle Root</code> = <code>${shortH(bytesToHex(hRootCheck))}</code> `
        + `— <strong>${matches ? '✓ matches block header!' : '✗ mismatch'}</strong> `
        + `<br><span class="muted">Scaling punchline: in a real 4,096-transaction block, an SPV proof needs only 12 hashes (384 bytes) instead of downloading ~1.5 MB!</span>`;
    } else {
      const changedCount = cur.leaves.filter((h, i) => h !== base.leaves[i]).length;
      spvBox.className = 'spv-box';
      spvBox.innerHTML = changedCount === 0
        ? '<strong>All hashes match the baseline.</strong> Edit any transaction text above (or click <em>Tamper Tx B</em>) to watch the avalanche ripple straight up to the Merkle Root while untouched branches stay frozen.'
        : `<strong>⚠ ${changedCount} transaction${changedCount === 1 ? '' : 's'} modified!</strong> Every hash along the path up to the Merkle Root flipped completely — so changing even one satoshi invalidates the block header's proof of work.`;
    }
  }

  tamperBtn.addEventListener('click', () => {
    state.txs[1] = 'Alice → Bob: 35.0 BTC';
    txInputs[1].value = state.txs[1];
    state.spvMode = false;
    spvBtn.setAttribute('aria-pressed', 'false');
    spvSelWrap.hidden = true;
    renderNodes();
  });
  resetBtn.addEventListener('click', () => {
    state.txs = [...DEFAULTS];
    txInputs.forEach((inp, i) => { inp.value = DEFAULTS[i]; });
    renderNodes();
  });
  spvBtn.addEventListener('click', () => {
    state.spvMode = !state.spvMode;
    spvBtn.setAttribute('aria-pressed', String(state.spvMode));
    spvSelWrap.hidden = !state.spvMode;
    renderNodes();
  });
  spvSel.addEventListener('change', () => {
    state.spvIdx = Number(spvSel.value);
    renderNodes();
  });

  renderNodes();
}
