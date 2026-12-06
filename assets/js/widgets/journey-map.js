/**
 * Widget: journey-map. Interactive map of all 15 chapters with reading-path filters,
 * live local progress badges, and links to every ready chapter.
 */
import { CHAPTERS } from '../chapters.js';
import { chapterUrl, loadProgress, lessonsDone } from '../site.js';

const STYLE_ID = 'w-journey-style';
const CSS = `
.w-journey .paths { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .85rem; }
.w-journey .paths .btn { font-size: .9rem; font-weight: 550; }
.w-journey .paths .btn[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--bg-elev); }
.w-journey .tracks { display: grid; gap: .85rem; }
.w-journey .track-group {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: .75rem .9rem;
  background: var(--bg);
}
.w-journey .track-head { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin: 0 0 .55rem; }
.w-journey .track-head h4 { margin: 0; font-size: .96rem; }
.w-journey .nodes { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(13.5rem, 1fr)); gap: .5rem; }
.w-journey .node {
  display: flex;
  flex-direction: column;
  gap: .2rem;
  padding: .55rem .7rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  border-left: 4px solid var(--fg-muted);
  background: var(--bg-elev);
  color: var(--fg);
  text-decoration: none;
  font-size: .88rem;
  min-height: 3.4rem;
}
.w-journey .node.classical { border-left-color: var(--c-classical); }
.w-journey .node.quantum { border-left-color: var(--c-quantum); }
.w-journey .node.pq { border-left-color: var(--c-pq); }
.w-journey .node.dim { opacity: .34; }
.w-journey .node.soon { border-style: dashed; }
.w-journey a.node:hover { border-color: var(--fg-muted); }
.w-journey .node .top { display: flex; justify-content: space-between; gap: .4rem; font-family: var(--font-mono); font-size: .78rem; color: var(--fg-muted); }
.w-journey .node .st.done { color: var(--c-pq); font-weight: 700; }
.w-journey .node .st.ready { color: var(--c-classical); font-weight: 600; }
.w-journey .node .title { font-weight: 600; line-height: 1.3; }
.w-journey .readout { margin-top: .75rem; }
`;

const PATHS = [
  {
    id: 'all',
    label: 'Full journey (0 → 14)',
    chapters: CHAPTERS.map((c) => c.n),
    note: 'The full sequence: classical crypto from scratch, then Bitcoin, then quantum attacks, then post-quantum fixes.',
  },
  {
    id: 'fast',
    label: 'Fast track to the BTC threat',
    chapters: [0, 1, 2, 6, 7, 8, 10, 13],
    note: 'Skips RSA, Diffie–Hellman and complexity theory to get straight from clock math & hashing to elliptic curves, Shor, and Bitcoin\'s migration.',
  },
  {
    id: 'classical',
    label: 'How Bitcoin works (1 → 8)',
    chapters: [1, 2, 3, 4, 5, 6, 7, 8],
    note: 'Every mathematical building block inside Bitcoin, before a single qubit appears.',
  },
  {
    id: 'quantum',
    label: 'Quantum & post-quantum (9 → 13)',
    chapters: [9, 10, 11, 12, 13],
    note: 'For readers who already know public-key crypto and want interference, Shor, Grover, lattices, hash-based signatures, and BIP-360/361.',
  },
];

const GROUPS = [
  { key: 'intro', title: 'Framing & reference', tag: 'overview', cls: 'intro', nums: [0, 14] },
  { key: 'classical', title: 'Part 1: Classical cryptography & Bitcoin', tag: 'classical', cls: 'classical', nums: [1, 2, 3, 4, 5, 6, 7, 8] },
  { key: 'quantum', title: 'Part 2: Quantum computing & attacks', tag: 'quantum', cls: 'quantum', nums: [9, 10, 11] },
  { key: 'pq', title: 'Part 3: Post-quantum & saving Bitcoin', tag: 'post-quantum', cls: 'pq', nums: [12, 13] },
];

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
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));

  let activePath = PATHS[0];
  const progress = loadProgress();

  const pathBar = el('div', { class: 'paths', role: 'group', 'aria-label': 'Choose a reading path' });
  const tracksEl = el('div', { class: 'tracks' });
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });

  const btns = PATHS.map((p) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(p === activePath), text: p.label });
    b.addEventListener('click', () => {
      activePath = p;
      btns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(PATHS[i] === activePath)));
      render();
    });
    pathBar.append(b);
    return b;
  });

  function render() {
    const picked = new Set(activePath.chapters);
    const byNum = new Map(CHAPTERS.map((c) => [c.n, c]));

    tracksEl.replaceChildren(...GROUPS.map((g) => {
      const list = el('ul', { class: 'nodes' });
      g.nums.forEach((num) => {
        const c = byNum.get(num);
        if (!c) return;
        const ready = c.status === 'ready';
        const total = (c.lessons || []).length;
        const done = ready ? lessonsDone(c, progress) : 0;
        const onPath = picked.has(c.n);

        let stText = 'soon';
        let stCls = 'st';
        if (ready && total) {
          if (done === total) { stText = '✓ done'; stCls = 'st done'; }
          else { stText = `${done}/${total}`; stCls = 'st ready'; }
        } else if (ready) {
          stText = 'ready'; stCls = 'st ready';
        }

        const cls = `node ${c.track}${ready ? '' : ' soon'}${onPath ? '' : ' dim'}`;
        const content = [
          el('span', { class: 'top' }, el('span', { text: `Ch ${c.n}` }), el('span', { class: stCls, text: stText })),
          el('span', { class: 'title', text: c.title }),
        ];
        const card = ready
          ? el('a', { class: cls, href: chapterUrl(c) }, ...content)
          : el('div', { class: cls, 'aria-disabled': 'true' }, ...content);
        list.append(el('li', {}, card));
      });
      return el('section', { class: 'track-group' },
        el('div', { class: 'track-head' },
          el('span', { class: `tag ${g.cls}`, text: g.tag }),
          el('h4', { text: g.title })),
        list);
    }));

    const readyOnPath = activePath.chapters.filter((n) => CHAPTERS.find((c) => c.n === n)?.status === 'ready').length;
    readout.textContent = `${activePath.label}: ${activePath.chapters.length} chapters (${readyOnPath} published so far). ${activePath.note}`;
  }

  host.append(el('div', { class: 'w-journey' }, pathBar, tracksEl, readout));
  render();
}
