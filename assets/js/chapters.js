/**
 * The chapter list: single source of truth for navigation, the landing page and progress.
 * `status: 'draft'` chapters are listed but not linked yet.
 *
 * A chapter is a folder: chapters/<slug>/index.html is its overview (TL;DR + lesson list),
 * and each lesson is chapters/<slug>/<lesson.slug>.html. Lessons are short (5–10 minutes),
 * so a reader can finish "2 of 5" and already know something.
 */
export const CHAPTERS = [
  { n: 0,  slug: '00-why-care',         title: 'Why care? The December 2026 scare, decoded', track: 'intro',     status: 'draft' },
  { n: 1,  slug: '01-clock-math',       title: 'Clock math',                                track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-remainders',         title: 'Remainders and the clock' },
      { slug: '02-fast-powers',        title: 'Fast powers, slow logs' },
      { slug: '03-primes-and-gcd',     title: 'Primes and the GCD' },
      { slug: '04-division-on-a-clock', title: 'Division on a clock' },
      { slug: '05-the-2-256-clock',    title: 'The 2²⁵⁶ clock' },
    ] },
  { n: 2,  slug: '02-hashing',          title: 'One-way functions & hashing',               track: 'classical', status: 'draft' },
  { n: 3,  slug: '03-hard-problems',    title: 'Hard problems & P vs NP',                   track: 'classical', status: 'draft' },
  { n: 4,  slug: '04-rsa',              title: 'Public-key crypto & RSA',                   track: 'classical', status: 'draft' },
  { n: 5,  slug: '05-diffie-hellman',   title: 'Diffie–Hellman & the discrete log',         track: 'classical', status: 'draft' },
  { n: 6,  slug: '06-elliptic-curves',  title: 'Elliptic curves',                           track: 'classical', status: 'draft' },
  { n: 7,  slug: '07-signatures',       title: 'Digital signatures: ECDSA & Schnorr',       track: 'classical', status: 'draft' },
  { n: 8,  slug: '08-how-bitcoin-works', title: 'How Bitcoin actually works',                track: 'classical', status: 'draft' },
  { n: 9,  slug: '09-quantum-computing', title: 'Quantum computing for skeptics & P vs BQP', track: 'quantum',   status: 'draft' },
  { n: 10, slug: '10-shor',             title: "Shor's algorithm",                          track: 'quantum',   status: 'draft' },
  { n: 11, slug: '11-grover',           title: "Grover's algorithm",                        track: 'quantum',   status: 'draft' },
  { n: 12, slug: '12-post-quantum',     title: 'Post-quantum cryptography',                 track: 'pq',        status: 'draft' },
  { n: 13, slug: '13-saving-bitcoin',   title: 'Saving Bitcoin: the state of play',         track: 'pq',        status: 'draft' },
  { n: 14, slug: '14-glossary',         title: 'Glossary & further reading',                track: 'intro',     status: 'draft' },
];

export const REPO_URL = 'https://github.com/antvelm/before-you-sell-btc';
