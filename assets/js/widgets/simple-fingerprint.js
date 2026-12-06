/**
 * Widget: simple-fingerprint (the no-math version, part 2).
 *
 * Two messages, each with its real SHA-256 fingerprint. The first 8 characters of each fingerprint
 * are also drawn as emoji (one emoji per hex character, 16 different ones), so a reader can compare
 * them at a glance. A sentence counts how many match, so nothing relies on colour.
 *
 * Below: a tiny mining game. Add a "lucky number" to a page until its fingerprint starts with N stars
 * (⭐ stands for the hex digit 0). Each extra star makes it about 16 times harder.
 */
import { sha256 } from '../lib/hash.js';
import { utf8ToBytes, bytesToHex } from '../lib/bytes.js';
import { withCommas, sayDuration } from '../lib/plain-numbers.js';

/** One emoji per hex digit 0–f. ⭐ is 0, the "lucky" symbol miners hunt for. */
export const EMOJI = ['⭐', '🍎', '🐙', '🚀', '🎈', '🌵', '🐢', '🍩', '🎸', '🦊', '🌙', '🧀', '🐝', '🍄', '⚽', '🎩'];
const SHOWN = 8;

const STYLE_ID = 'w-sfp-style';
const CSS = `
.w-sfp .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: .8rem; }
.w-sfp .msg { border: 1px solid var(--border); border-radius: 8px; padding: .7rem .8rem; background: var(--bg); min-width: 0; }
.w-sfp .msg label { display: block; font-weight: 650; font-size: .92rem; margin-bottom: .3rem; }
.w-sfp .msg input { width: 100%; font-family: var(--font-ui); }
.w-sfp .emoji { font-size: 1.6rem; letter-spacing: .1em; margin: .5rem 0 .2rem; line-height: 1.3; }
.w-sfp .emoji span.same { outline: 2px dashed var(--fg-muted); outline-offset: 1px; border-radius: 4px; }
.w-sfp .hex { font-family: var(--font-mono); font-size: .75rem; color: var(--fg-muted); overflow-wrap: anywhere; margin: 0; }
.w-sfp .verdict { margin: .8rem 0 0; font-weight: 600; }
.w-sfp .presets { margin: .25rem 0 .75rem; }
.w-sfp .presets .btn { font-size: .88rem; font-weight: 550; }
.w-sfp hr { border: 0; border-top: 1px dashed var(--border); margin: 1.2rem 0 1rem; }
.w-sfp .mine h4 { margin: 0 0 .35rem; font-size: 1rem; }
.w-sfp .mine p { margin: .35rem 0; }
.w-sfp .stars .btn[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
:root[data-theme="dark"] .w-sfp .stars .btn[aria-pressed="true"] { color: #1a1205; }
.w-sfp .status { font-size: .95rem; min-height: 3em; }
`;

/** Hex fingerprint of a string (SHA-256 of its UTF-8 bytes). */
function fingerprint(text) {
  return bytesToHex(sha256(utf8ToBytes(text)));
}
/** The first `count` hex digits as emoji. */
function asEmoji(hex, count = SHOWN) {
  return [...hex.slice(0, count)].map((h) => EMOJI[parseInt(h, 16)]);
}

export function mount(host) {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.append(s);
  }
  const uid = `sfp${Math.random().toString(36).slice(2, 8)}`;
  host.classList.add('w-sfp');
  host.innerHTML = `
    <div class="controls presets" role="group" aria-label="Try an example">
      <span>Try:</span>
      <button type="button" class="btn" data-a="Pay Bob 10 coins" data-b="Pay Bob 18 coins">One digit changed</button>
      <button type="button" class="btn" data-a="hello" data-b="Hello">One capital letter</button>
      <button type="button" class="btn" data-a="banana" data-b="banana">Exactly the same</button>
    </div>
    <div class="pair">
      ${['a', 'b'].map((w) => `
        <div class="msg">
          <label for="${uid}-${w}">Message ${w.toUpperCase()}</label>
          <input type="text" id="${uid}-${w}" autocomplete="off" spellcheck="false">
          <p class="emoji" aria-live="polite"></p>
          <p class="hex"></p>
        </div>`).join('')}
    </div>
    <p class="verdict" aria-live="polite"></p>
    <hr>
    <div class="mine">
      <h4>Mini mining game</h4>
      <p>Find a lucky number that makes this page's fingerprint start with stars. The only way is to try numbers one by one.</p>
      <p><label for="${uid}-page">Page:</label> <input type="text" id="${uid}-page" value="Alice pays Bob 2 coins" style="width:100%;max-width:22rem;font-family:var(--font-ui)"></p>
      <div class="controls stars" role="group" aria-label="How many stars to find">
        <span>Stars needed:</span>
        ${[1, 2, 3, 4].map((n) => `<button type="button" class="btn" data-stars="${n}" aria-pressed="${n === 3}">${'⭐'.repeat(n)}<span class="visually-hidden"> ${n} star${n > 1 ? 's' : ''}</span></button>`).join('')}
      </div>
      <div class="controls"><button type="button" class="btn primary" data-act="mine">⛏️ Start mining</button></div>
      <p class="status" aria-live="polite"></p>
    </div>`;

  const inputs = ['a', 'b'].map((w) => host.querySelector(`#${uid}-${w}`));
  const cards = inputs.map((i) => i.closest('.msg'));
  const verdict = host.querySelector('.verdict');
  inputs[0].value = 'Pay Bob 10 coins';
  inputs[1].value = 'Pay Bob 18 coins';

  function render() {
    const hexes = inputs.map((i) => fingerprint(i.value));
    const emo = hexes.map((h) => asEmoji(h));
    cards.forEach((card, w) => {
      card.querySelector('.emoji').innerHTML = emo[w]
        .map((e, i) => `<span class="${emo[0][i] === emo[1][i] ? 'same' : ''}">${e}</span>`).join('');
      card.querySelector('.emoji').setAttribute('aria-label', `Fingerprint starts with ${emo[w].join(' ')}`);
      card.querySelector('.hex').textContent = `Full fingerprint: ${hexes[w]}`;
    });
    const same = emo[0].filter((e, i) => e === emo[1][i]).length;
    if (hexes[0] === hexes[1]) {
      verdict.textContent = 'Same message, same fingerprint, every time, on every computer in the world.';
    } else {
      const diffChars = [...hexes[0]].filter((c, i) => c !== hexes[1][i]).length;
      verdict.textContent = `Different messages: ${same} of ${SHOWN} emoji match (dashed boxes), and ${diffChars} of all 64 characters differ. `
        + 'No resemblance at all, even though the messages look almost the same.';
    }
  }
  inputs.forEach((i) => i.addEventListener('input', render));
  host.querySelectorAll('.presets .btn').forEach((b) => b.addEventListener('click', () => {
    inputs[0].value = b.dataset.a; inputs[1].value = b.dataset.b; render();
  }));
  render();

  // ---- mining ----
  let stars = 3;
  let job = null;
  const status = host.querySelector('.status');
  const mineBtn = host.querySelector('[data-act="mine"]');
  const page = host.querySelector(`#${uid}-page`);
  const starBtns = [...host.querySelectorAll('[data-stars]')];
  starBtns.forEach((b) => b.addEventListener('click', () => {
    stars = Number(b.dataset.stars);
    starBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    status.textContent = `On average that takes about ${withCommas(16 ** stars)} tries.`;
  }));

  function stop(msg) {
    if (job) clearTimeout(job.timer);
    job = null;
    mineBtn.textContent = '⛏️ Start mining';
    if (msg) status.textContent = msg;
  }
  mineBtn.addEventListener('click', () => {
    if (job) { stop(`Stopped after ${withCommas(job.tries)} tries.`); return; }
    const target = '0'.repeat(stars);
    const text = page.value;
    job = { tries: 0, start: performance.now(), timer: 0 };
    mineBtn.textContent = '■ Stop';
    const step = () => {
      const until = performance.now() + 30;               // work in short slices so the page stays responsive
      while (performance.now() < until) {
        const hex = fingerprint(`${text} #${job.tries}`);
        job.tries++;
        if (hex.startsWith(target)) {
          const secs = (performance.now() - job.start) / 1000;
          const tries = job.tries;
          const n = tries - 1;
          stop();
          status.innerHTML = `Found it! Lucky number <strong>${withCommas(n)}</strong>: “${escapeHtml(text)} #${n}” → `
            + `<span style="font-size:1.3em">${asEmoji(hex).join('')}</span><br>`
            + `${withCommas(tries)} tries in ${sayDuration(secs)}. Anyone can check it with one try. `
            + 'Real Bitcoin mining needs about 20 stars in a row.';
          return;
        }
      }
      status.textContent = `Tried ${withCommas(job.tries)} numbers so far…`;
      job.timer = setTimeout(step, 0);
    };
    step();
  });
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
