/**
 * Shared page shell: header, footer, theme toggle, KaTeX, widget mounting, quizzes, progress.
 * Every page loads this with <script type="module" src="…/assets/js/site.js"></script>.
 * All URLs are resolved relative to this file, so the site works from any sub-path.
 *
 * Page kinds (from <body> data attributes):
 *   landing page        – no data-chapter; fills #chapter-grid
 *   chapter overview    – data-chapter="N"; fills #lesson-list
 *   lesson              – data-chapter="N" data-lesson="K" (1-based)
 *   no-math version     – data-chapter="simple" (overview) and data-lesson="K" (its parts)
 */
import { CHAPTERS, SIMPLE, REPO_URL } from './chapters.js';

const ROOT = new URL('../../', import.meta.url);           // site root
const ASSETS = new URL('../', import.meta.url);            // assets/
const PROGRESS_KEY = 'bysb:progress.v2';

const url = (path) => new URL(path, ROOT).href;
const isReady = (c) => c.status === 'ready';
const lessonsOf = (c) => c.lessons || [];
const isSimple = (c) => c === SIMPLE;
const dirOf = (c) => c.dir || `chapters/${c.slug}`;
/** What a lesson is called: the no-math version has "parts", chapters have "lessons". */
const unit = (c) => (isSimple(c) ? 'part' : 'lesson');
const Unit = (c) => (isSimple(c) ? 'Part' : 'Lesson');
/** "Chapter 4 · Public-key crypto & RSA", or just "The no-math version". */
const chapterName = (c) => (isSimple(c) ? c.title : `Chapter ${c.n} · ${c.title}`);
const chapterShort = (c) => (isSimple(c) ? c.title : `${c.n}. ${c.title}`);
export const chapterUrl = (c) => url(`${dirOf(c)}/`);
export const lessonUrl = (c, k) => url(`${dirOf(c)}/${lessonsOf(c)[k - 1].slug}.html`);

// ---------- progress (localStorage only; nothing leaves the browser) ----------
// Shape: { [chapterN]: { visited: true, lessons: { [k]: { visited, done, quiz: { [qi]: true|false } } } } }
export function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; } catch { return {}; }
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}
function updateProgress(n, k, patch) {
  const p = loadProgress();
  const ch = (p[n] ||= { lessons: {} });
  ch.lessons ||= {};
  ch.visited = true;
  if (k) ch.lessons[k] = { ...(ch.lessons[k] || {}), ...patch };
  saveProgress(p);
}
export function lessonsDone(c, progress = loadProgress()) {
  const ls = progress[c.n]?.lessons || {};
  return lessonsOf(c).filter((_, i) => ls[i + 1]?.done).length;
}

// ---------- header ----------
function buildHeader(current) {
  const header = document.createElement('header');
  header.className = 'site-header';
  const options = [SIMPLE, ...CHAPTERS].map((c) =>
    `<option value="${isReady(c) ? chapterUrl(c) : ''}" ${c.n === current?.n ? 'selected' : ''} ${isReady(c) ? '' : 'disabled'}>` +
    `${isSimple(c) ? '★ The no-math version (20 min)' : chapterShort(c)}${isReady(c) ? '' : ' (soon)'}</option>`).join('');
  header.innerHTML = `
    <a class="skip-link" href="#main">Skip to content</a>
    <div class="inner">
      <a class="brand" href="${url('index.html')}"><span>₿</span> <span class="full" style="color:inherit">Read This Before You Sell</span></a>
      <div class="spacer"></div>
      <label class="visually-hidden" for="chapter-jump">Jump to chapter</label>
      <select id="chapter-jump">
        ${current ? '' : '<option value="" selected>Chapters…</option>'}${options}
      </select>
      <button type="button" id="theme-toggle" aria-label="Toggle dark mode"></button>
    </div>
    <div class="reading-progress" aria-hidden="true"></div>`;
  document.body.prepend(header);
  // Back-link to the antvelm.net artifact hub (absolute on purpose: the hub lives outside this site).
  if (location.hostname.endsWith('antvelm.net')) {
    header.insertAdjacentHTML('beforebegin', '<a class="af-back" href="/artifacts">← artifacts</a>');
  }

  header.querySelector('#chapter-jump').addEventListener('change', (e) => {
    if (e.target.value) location.href = e.target.value;
  });

  const btn = header.querySelector('#theme-toggle');
  const paint = () => { btn.textContent = document.documentElement.dataset.theme === 'dark' ? '☀︎' : '☾'; };
  paint();
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('bysb:theme', next); } catch { /* ignore */ }
    paint();
    document.dispatchEvent(new CustomEvent('themechange', { detail: next }));
  });

  const bar = header.querySelector('.reading-progress');
  const onScroll = () => {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    bar.style.width = max > 0 ? `${(h.scrollTop / max) * 100}%` : '0';
  };
  document.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ---------- lesson stepper (top of a lesson page) ----------
function lessonDots(c, activeK) {
  const ls = loadProgress()[c.n]?.lessons || {};
  return `<ol class="lesson-dots" aria-label="${Unit(c)}s in this ${isSimple(c) ? 'path' : 'chapter'}">${lessonsOf(c).map((l, i) => {
    const k = i + 1;
    const done = ls[k]?.done;
    const cls = [k === activeK ? 'active' : '', done ? 'done' : ''].join(' ').trim();
    const label = `${Unit(c)} ${k}: ${l.title}${done ? ' (done)' : ''}${k === activeK ? ' (you are here)' : ''}`;
    return `<li class="${cls}"><a href="${lessonUrl(c, k)}" aria-label="${label}" title="${label}"
      ${k === activeK ? 'aria-current="step"' : ''}>${done ? '✓' : k}</a></li>`;
  }).join('')}</ol>`;
}

function buildLessonHeader(c, k) {
  const h1 = document.querySelector('main h1');
  const total = lessonsOf(c).length;
  const wrap = document.createElement('div');
  wrap.className = 'lesson-head';
  wrap.innerHTML = `<p class="kicker"><a href="${chapterUrl(c)}">${chapterName(c)}</a> · ${Unit(c)} ${k} of ${total}</p>
    ${lessonDots(c, k)}`;
  if (h1) h1.before(wrap); else document.querySelector('main').prepend(wrap);
  const where = isSimple(c) ? c.title : `Ch ${c.n} ${c.title}`;
  document.title = `${lessonsOf(c)[k - 1].title} · ${where} · Read This Before You Sell Your Bitcoin`;
}
function refreshLessonDots(c, k) {
  const old = document.querySelector('.lesson-head .lesson-dots');
  if (old) old.outerHTML = lessonDots(c, k);
}

// ---------- chapter overview: lesson list ----------
function renderLessonList(el, c) {
  const ls = loadProgress()[c.n]?.lessons || {};
  el.innerHTML = lessonsOf(c).map((l, i) => {
    const k = i + 1;
    const state = ls[k]?.done ? '<span class="state done">✓ done</span>' : ls[k]?.visited ? '<span class="state">started</span>' : '';
    return `<li><a href="${lessonUrl(c, k)}"><span class="num">${k}</span><span class="title">${l.title}</span>${state}</a></li>`;
  }).join('');
  const firstOpen = lessonsOf(c).findIndex((_, i) => !ls[i + 1]?.done);
  const done = lessonsDone(c);
  const cta = document.createElement('p');
  cta.className = 'lesson-cta';
  const k = firstOpen === -1 ? 1 : firstOpen + 1;
  const u = unit(c);
  const label = done === 0 ? `Start ${u} 1 →` : firstOpen === -1 ? `All done! Review ${u} 1 →` : `Continue with ${u} ${k} →`;
  cta.innerHTML = `<a class="btn primary" href="${lessonUrl(c, k)}">${label}</a>
    <span class="muted">${done} of ${lessonsOf(c).length} ${u}s done</span>`;
  el.after(cta);
}

// ---------- pointers between the two ways of reading ----------
/** On a chapter overview: offer the no-math version to readers who find the chapter heavy. */
function offerSimpleVersion() {
  const anchor = document.querySelector('main .tldr') || document.querySelector('main h1');
  if (!anchor) return;
  const p = document.createElement('p');
  p.className = 'simple-offer';
  p.innerHTML = `<span aria-hidden="true">🧸</span> Too much math? <a href="${chapterUrl(SIMPLE)}">The no-math version</a>
    tells the whole story with blenders, padlocks and haystacks, in about 20 minutes.`;
  anchor.after(p);
}

/** On the landing page: progress on the no-math version's card. */
function renderSimpleProgress(el) {
  const total = lessonsOf(SIMPLE).length;
  const done = lessonsDone(SIMPLE);
  el.innerHTML = done === 0 ? `${total} short parts · about 20 minutes`
    : done === total ? '<span class="done">✓ All parts done</span>'
      : `${done} of ${total} parts done · <a href="${lessonUrl(SIMPLE, done + 1)}">continue</a>`;
}

// ---------- footer ----------
function navLink(cls, small, href, text) {
  return `<a class="${cls}" href="${href}"><small>${small}</small>${text}</a>`;
}
function buildFooter(current, k) {
  if (current && isSimple(current)) buildSimpleNav(current, k);
  else if (current) {
    const idx = CHAPTERS.findIndex((c) => c.n === current.n);
    const prevCh = CHAPTERS.slice(0, idx).reverse().find(isReady);
    const nextCh = CHAPTERS.slice(idx + 1).find(isReady);
    const total = lessonsOf(current).length;
    let prev = '', next = '';
    if (k) {
      prev = k > 1
        ? navLink('prev', '← Previous lesson', lessonUrl(current, k - 1), `${k - 1}. ${lessonsOf(current)[k - 2].title}`)
        : navLink('prev', '← Chapter overview', chapterUrl(current), `${current.n}. ${current.title}`);
      next = k < total
        ? navLink('next', 'Next lesson →', lessonUrl(current, k + 1), `${k + 1}. ${lessonsOf(current)[k].title}`)
        : nextCh
          ? navLink('next', 'Next chapter →', chapterUrl(nextCh), `${nextCh.n}. ${nextCh.title}`)
          : navLink('next', 'More chapters soon →', url('index.html'), 'Back to all chapters');
    } else {
      if (prevCh) prev = navLink('prev', '← Previous chapter', chapterUrl(prevCh), `${prevCh.n}. ${prevCh.title}`);
      next = total
        ? navLink('next', 'Start →', lessonUrl(current, 1), `1. ${lessonsOf(current)[0].title}`)
        : navLink('next', 'More soon →', url('index.html'), 'Back to all chapters');
    }
    const nav = document.createElement('nav');
    nav.className = 'chapter-nav';
    nav.setAttribute('aria-label', k ? 'Lesson navigation' : 'Chapter navigation');
    nav.innerHTML = prev + next;
    document.querySelector('main').append(nav);
  }

  const where = current
    ? `${isSimple(current) ? current.title : `Ch ${current.n}: ${current.title}`}${k ? ` / ${Unit(current)} ${k}: ${lessonsOf(current)[k - 1].title}` : ''}`
    : 'General';
  const issueBody = `Page: ${location.pathname}\n\nWhat's wrong / unclear:\n\n\nSuggested fix (optional):\n`;
  const issueHref = `${REPO_URL}/issues/new?title=${encodeURIComponent(`[${where}] `)}&body=${encodeURIComponent(issueBody)}`;
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="inner">
      <div><strong>Spotted an error?</strong> <a href="${issueHref}" rel="noopener">Open an issue on GitHub</a>. Corrections are very welcome.</div>
      <div>Not financial advice. This site explains math, not markets.</div>
      <div>By <a href="https://github.com/antvelm" rel="noopener">antvelm</a>. Text &amp; illustrations
        <a href="https://creativecommons.org/licenses/by/4.0/" rel="license noopener">CC BY 4.0</a>, code
        <a href="${REPO_URL}/blob/main/LICENSE" rel="noopener">MIT</a>.
        <a href="${REPO_URL}" rel="noopener">Source</a>. No trackers, no cookies.</div>
    </div>`;
  document.body.append(footer);
}

/** Prev/next for the no-math version. Its last part hands over to the full course. */
function buildSimpleNav(c, k) {
  const total = lessonsOf(c).length;
  const first = CHAPTERS.find(isReady);
  const full = navLink('next', 'Want the real math? →', chapterUrl(first), `The full course: ${chapterShort(first)}`);
  let prev = '', next = '';
  if (k) {
    prev = k > 1
      ? navLink('prev', '← Previous part', lessonUrl(c, k - 1), `${k - 1}. ${lessonsOf(c)[k - 2].title}`)
      : navLink('prev', '← Overview', chapterUrl(c), c.title);
    next = k < total
      ? navLink('next', 'Next part →', lessonUrl(c, k + 1), `${k + 1}. ${lessonsOf(c)[k].title}`)
      : full;
  } else {
    prev = navLink('prev', '← Home', url('index.html'), 'Read This Before You Sell Your Bitcoin');
    next = navLink('next', 'Start →', lessonUrl(c, 1), `1. ${lessonsOf(c)[0].title}`);
  }
  const nav = document.createElement('nav');
  nav.className = 'chapter-nav';
  nav.setAttribute('aria-label', k ? 'Part navigation' : 'Navigation');
  nav.innerHTML = prev + next;
  document.querySelector('main').append(nav);
}

// ---------- KaTeX ----------
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = reject;
    document.head.append(s);
  });
}
async function renderMath(root = document.body) {
  if (!/\\\(|\\\[/.test(root.textContent)) return;
  if (!document.querySelector('link[data-katex]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('vendor/katex/katex.min.css', ASSETS).href; link.dataset.katex = '';
    document.head.append(link);
  }
  if (!window.katex) await loadScript(new URL('vendor/katex/katex.min.js', ASSETS).href);
  if (!window.renderMathInElement) await loadScript(new URL('vendor/katex/contrib/auto-render.min.js', ASSETS).href);
  window.renderMathInElement(root, {
    delimiters: [
      { left: '\\[', right: '\\]', display: true },
      { left: '\\(', right: '\\)', display: false },
    ],
    throwOnError: false,
  });
}
/** Widgets can call this after writing math into their own DOM. */
export const typeset = renderMath;

// ---------- widgets ----------
async function mountWidgets() {
  const els = [...document.querySelectorAll('[data-widget]')];
  await Promise.all(els.map(async (el) => {
    const name = el.dataset.widget;
    const host = el.querySelector('.widget-host') || el;
    try {
      const mod = await import(new URL(`widgets/${name}.js`, import.meta.url).href);
      await mod.mount(host, { ...el.dataset, typeset });
    } catch (err) {
      console.error(`[widget ${name}]`, err);
      const p = document.createElement('p');
      p.className = 'widget-error';
      p.textContent = `This interactive piece failed to load (${name}). The text around it still makes sense without it.`;
      host.append(p);
    }
  }));
}

// ---------- quizzes ----------
function setupQuiz(quiz, chapter, k) {
  const qs = [...quiz.querySelectorAll('.q')];
  const score = document.createElement('p');
  score.className = 'score';
  score.setAttribute('aria-live', 'polite');
  quiz.append(score);
  const state = new Map();
  const saved = chapter ? loadProgress()[chapter.n]?.lessons?.[k]?.quiz || {} : {};

  const refresh = (fromUser) => {
    const right = [...state.values()].filter(Boolean).length;
    const complete = state.size === qs.length && right === qs.length;
    score.textContent = state.size === qs.length
      ? (complete
        ? `${right} / ${qs.length} correct 🎉 ${chapter ? Unit(chapter) : 'Lesson'} complete.`
        : `${right} / ${qs.length} correct. Re-read the bit you missed and try again.`)
      : '';
    if (chapter && k) {
      updateProgress(chapter.n, k, { quiz: Object.fromEntries(state), ...(complete ? { done: true } : {}) });
      if (fromUser) refreshLessonDots(chapter, k);
    }
  };

  qs.forEach((q, qi) => {
    const answer = Number(q.dataset.answer);
    const ol = q.querySelector('.opts');
    const explain = q.querySelector('.explain');
    if (explain) explain.hidden = true;
    const items = [...ol.children];
    const group = document.createElement('div');
    group.className = 'opts';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `Question ${qi + 1} options`);
    const buttons = items.map((li, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span class="mark" aria-hidden="true"></span>${li.innerHTML}`;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => choose(i, true));
      group.append(b);
      return b;
    });
    ol.replaceWith(group);

    function choose(i, fromUser) {
      buttons.forEach((b, j) => {
        const pressed = j === i;
        b.setAttribute('aria-pressed', String(pressed));
        b.classList.toggle('right', pressed && j === answer);
        b.classList.toggle('wrong', pressed && j !== answer);
        b.querySelector('.mark').textContent = pressed ? (j === answer ? '✓ Correct:' : '✗ Not quite:') : '';
      });
      if (explain) explain.hidden = false;
      state.set(qi, i === answer);
      refresh(fromUser);
    }
    if (saved[qi] === true) choose(answer, false);
  });
}

// ---------- landing page grid ----------
function renderChapterGrid(el) {
  const progress = loadProgress();
  el.innerHTML = CHAPTERS.map((c) => {
    const total = lessonsOf(c).length;
    const done = lessonsDone(c, progress);
    let status = '';
    if (isReady(c) && total) {
      status = done === total ? '<span class="done">✓ done</span>'
        : `<span>${done}/${total} lessons</span>`;
    }
    const bar = isReady(c) && total
      ? `<span class="mini-bar" role="img" aria-label="${done} of ${total} lessons done"><span style="width:${(done / total) * 100}%"></span></span>` : '';
    const trackLabel = { classical: 'classical', quantum: 'quantum', pq: 'post-quantum', intro: 'overview' }[c.track];
    const inner = `<span class="num">Chapter ${c.n}</span><span class="title">${c.title}</span>${bar}
      <span class="meta"><span class="tag ${c.track}">${trackLabel}</span>${isReady(c) ? status : '<span>coming soon</span>'}</span>`;
    return `<li>${isReady(c)
      ? `<a class="chapter-card ${c.track}" href="${chapterUrl(c)}">${inner}</a>`
      : `<div class="chapter-card ${c.track} soon" aria-disabled="true">${inner}</div>`}</li>`;
  }).join('');
}

// ---------- boot ----------
function boot() {
  const n = document.body.dataset.chapter;
  const current = n !== undefined ? [SIMPLE, ...CHAPTERS].find((c) => String(c.n) === n) : null;
  const k = current && document.body.dataset.lesson ? Number(document.body.dataset.lesson) : null;
  const main = document.querySelector('main');
  if (main && !main.id) main.id = 'main';
  if (current) updateProgress(current.n, k, k ? { visited: true } : undefined);
  buildHeader(current);
  if (current && k) buildLessonHeader(current, k);
  buildFooter(current, k);
  const grid = document.getElementById('chapter-grid');
  if (grid) renderChapterGrid(grid);
  const list = document.getElementById('lesson-list');
  if (list && current) renderLessonList(list, current);
  if (current && !k && !isSimple(current)) offerSimpleVersion();
  const simpleProgress = document.getElementById('simple-progress');
  if (simpleProgress) renderSimpleProgress(simpleProgress);
  document.querySelectorAll('.quiz').forEach((q) => setupQuiz(q, current, k));
  renderMath();
  mountWidgets();
}

boot();
