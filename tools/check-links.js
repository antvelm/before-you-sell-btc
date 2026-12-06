// Static checks for the site (run in CI): every relative href/src resolves to a file,
// no root-absolute links (the site is served under a sub-path), every data-widget has a module,
// and every chapter marked 'ready' in chapters.js (plus the no-math version) has its pages.
import { readFile, readdir, access } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAPTERS, SIMPLE } from '../assets/js/chapters.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED_ABSOLUTE = new Set(['/artifacts']);
const errors = [];
const exists = (p) => access(p).then(() => true, () => false);

async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'vendor') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await htmlFiles(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

for (const file of await htmlFiles(ROOT)) {
  const html = await readFile(file, 'utf8');
  const rel = relative(ROOT, file);
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const link = m[1];
    if (/^(https?:|mailto:|data:|#|javascript:)/.test(link)) continue;
    if (link.startsWith('/')) {
      if (!ALLOWED_ABSOLUTE.has(link)) errors.push(`${rel}: root-absolute link "${link}" breaks under the sub-path`);
      continue;
    }
    const target = resolve(dirname(file), link.split('#')[0].split('?')[0]);
    if (!await exists(target)) errors.push(`${rel}: broken link "${link}"`);
  }
  for (const m of html.matchAll(/data-widget="([^"]+)"/g)) {
    if (!await exists(join(ROOT, 'assets/js/widgets', `${m[1]}.js`))) errors.push(`${rel}: missing widget module "${m[1]}"`);
  }
}

// The no-math version (simple/) is checked like a chapter: overview, parts, takeaways, quizzes.
for (const c of [SIMPLE, ...CHAPTERS].filter((c) => c.status === 'ready')) {
  const dir = join(ROOT, c.dir || join('chapters', c.slug));
  const overview = join(dir, 'index.html');
  if (!await exists(overview)) errors.push(`chapters.js: chapter ${c.n} is 'ready' but ${relative(ROOT, overview)} is missing`);
  else {
    const html = await readFile(overview, 'utf8');
    if (!html.includes(`data-chapter="${c.n}"`)) errors.push(`${relative(ROOT, overview)}: body lacks data-chapter="${c.n}"`);
    if (!html.includes('id="lesson-list"')) errors.push(`${relative(ROOT, overview)}: missing #lesson-list`);
  }
  if (!c.lessons?.length) errors.push(`chapters.js: chapter ${c.n} is 'ready' but has no lessons`);
  for (const [i, l] of (c.lessons || []).entries()) {
    const page = join(dir, `${l.slug}.html`);
    if (!await exists(page)) { errors.push(`chapters.js: lesson ${c.n}.${i + 1} → ${relative(ROOT, page)} is missing`); continue; }
    const html = await readFile(page, 'utf8');
    if (!html.includes(`data-chapter="${c.n}"`) || !html.includes(`data-lesson="${i + 1}"`)) {
      errors.push(`${relative(ROOT, page)}: body needs data-chapter="${c.n}" data-lesson="${i + 1}"`);
    }
    if (!html.includes('class="quiz"')) errors.push(`${relative(ROOT, page)}: lesson has no quiz`);
    if (!html.includes('class="takeaway"')) errors.push(`${relative(ROOT, page)}: lesson has no takeaway`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem(s).`);
  process.exit(1);
}
console.log('Links OK.');
