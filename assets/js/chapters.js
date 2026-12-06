/**
 * The chapter list: single source of truth for navigation, the landing page and progress.
 * `status: 'draft'` chapters are listed but not linked yet.
 *
 * A chapter is a folder: chapters/<slug>/index.html is its overview (TL;DR + lesson list),
 * and each lesson is chapters/<slug>/<lesson.slug>.html. Lessons are short (5–10 minutes),
 * so a reader can finish "2 of 5" and already know something.
 */
export const CHAPTERS = [
  { n: 0,  slug: '00-why-care',         title: 'Why care? The December 2026 scare, decoded', track: 'intro',     status: 'ready',
    lessons: [
      { slug: '01-the-december-2026-scare', title: 'The December 2026 scare, decoded' },
      { slug: '02-whats-actually-at-risk',  title: 'What quantum computers actually break' },
      { slug: '03-the-roadmap',             title: 'Your roadmap from clocks to post-quantum' },
    ] },
  { n: 1,  slug: '01-clock-math',       title: 'Clock math',                                track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-remainders',         title: 'Remainders and the clock' },
      { slug: '02-fast-powers',        title: 'Fast powers, slow logs' },
      { slug: '03-primes-and-gcd',     title: 'Primes and the GCD' },
      { slug: '04-division-on-a-clock', title: 'Division on a clock' },
      { slug: '05-the-2-256-clock',    title: 'The 2²⁵⁶ clock' },
    ] },
  { n: 2,  slug: '02-hashing',          title: 'One-way functions & hashing',               track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-fingerprints-and-avalanche', title: 'Digital fingerprints and the avalanche effect' },
      { slug: '02-inside-sha256',              title: 'Inside SHA-256, one round at a time' },
      { slug: '03-preimage-and-mining',        title: 'Searching backwards: preimages and mining' },
      { slug: '04-hashes-in-bitcoin',          title: 'Everywhere hashes hide in Bitcoin' },
    ] },
  { n: 3,  slug: '03-hard-problems',    title: 'Hard problems & P vs NP',                   track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-easy-to-check',     title: 'Easy to check, brutal to find' },
      { slug: '02-p-and-np',          title: 'The map of P, NP, and the mysterious middle' },
      { slug: '03-exponential-walls', title: 'Polynomial roads vs. exponential walls' },
    ] },
  { n: 4,  slug: '04-rsa',              title: 'Public-key crypto & RSA',                   track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-public-key-idea', title: 'Padlocks in the mail: the public-key revolution' },
      { slug: '02-building-rsa',    title: 'Encrypt, sign, and why textbook RSA breaks' },
      { slug: '03-breaking-rsa',    title: "Breaking RSA: from trial division to Shor's cliff" },
    ] },
  { n: 5,  slug: '05-diffie-hellman',   title: 'Diffie–Hellman & the discrete log',         track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-shared-secret-in-public', title: 'A shared secret in public' },
      { slug: '02-diffie-hellman-mod-p',    title: 'Diffie–Hellman on a prime clock' },
      { slug: '03-discrete-log-problem',    title: 'The discrete logarithm problem' },
    ] },
  { n: 6,  slug: '06-elliptic-curves',  title: 'Elliptic curves',                           track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-curves-over-reals',    title: 'Smooth curves and the point-addition game' },
      { slug: '02-curves-on-a-clock',    title: 'Elliptic curves on a prime clock' },
      { slug: '03-secp256k1-and-ecdlp',  title: 'secp256k1 and why Bitcoin uses 256-bit keys' },
    ] },
  { n: 7,  slug: '07-signatures',       title: 'Digital signatures: ECDSA & Schnorr',       track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-how-ecdsa-signs',     title: 'How ECDSA signs and verifies' },
      { slug: '02-the-nonce-trap',      title: 'The nonce trap: how one reused number leaks your key' },
      { slug: '03-schnorr-and-taproot', title: 'Schnorr signatures and Taproot' },
    ] },
  { n: 8,  slug: '08-how-bitcoin-works', title: 'How Bitcoin actually works',                track: 'classical', status: 'ready',
    lessons: [
      { slug: '01-keys-to-addresses',      title: 'From private key to Bitcoin address' },
      { slug: '02-utxos-and-transactions', title: 'UTXOs, scripts, and how coins actually move' },
      { slug: '03-blocks-and-merkle-trees', title: 'Blocks, Merkle trees, and SPV proofs' },
      { slug: '04-where-every-lock-sits',  title: 'Where every cryptographic lock sits' },
    ] },
  { n: 9,  slug: '09-quantum-computing', title: 'Quantum computing for skeptics & P vs BQP', track: 'quantum',   status: 'ready',
    lessons: [
      { slug: '01-qubits-without-mysticism', title: 'Qubits without the mysticism' },
      { slug: '02-interference-is-the-trick', title: 'Interference is the whole trick' },
      { slug: '03-entanglement-and-circuits', title: 'Entanglement and quantum circuits' },
      { slug: '04-p-np-and-bqp',              title: 'P, NP, and BQP: what quantum actually speeds up' },
    ] },
  { n: 10, slug: '10-shor',             title: "Shor's algorithm",                          track: 'quantum',   status: 'ready',
    lessons: [
      { slug: '01-factoring-as-period-finding',  title: 'Factoring is secretly period-finding' },
      { slug: '02-qft-and-factoring-15-21',      title: 'The QFT, continued fractions, and factoring 15 & 21 live' },
      { slug: '03-why-elliptic-curves-fall-too', title: 'Why elliptic curves — and Bitcoin — fall too' },
    ] },
  { n: 11, slug: '11-grover',           title: "Grover's algorithm",                        track: 'quantum',   status: 'ready',
    lessons: [
      { slug: '01-amplitude-amplification', title: 'Amplitude amplification: flipping the needle' },
      { slug: '02-sqrt-n-not-magic',        title: '√N, not magic: why hashes survive' },
      { slug: '03-grover-vs-bitcoin-mining', title: 'Grover vs. Bitcoin mining' },
    ] },
  { n: 12, slug: '12-post-quantum',     title: 'Post-quantum cryptography',                 track: 'pq',        status: 'ready',
    lessons: [
      { slug: '01-lattices-good-and-bad-bases', title: 'Lattices: good bases and bad bases' },
      { slug: '02-learning-with-errors',        title: 'Learning With Errors: hiding secrets in noise' },
      { slug: '03-hash-based-signatures',       title: 'Hash-based signatures: Lamport and Winternitz' },
      { slug: '04-comparing-pq-schemes',        title: 'Comparing post-quantum schemes for Bitcoin' },
    ] },
  { n: 13, slug: '13-saving-bitcoin',   title: 'Saving Bitcoin: the state of play',         track: 'pq',        status: 'ready',
    lessons: [
      { slug: '01-which-coins-are-exposed',  title: 'Which coins are actually exposed?' },
      { slug: '02-the-upgrade-proposals',    title: 'The upgrade proposals and NIST standards' },
      { slug: '03-the-freeze-debate',        title: "The freeze debate: Bitcoin's hardest social question" },
      { slug: '04-what-you-can-actually-do', title: 'Short exposure, the mempool race, and what you can do' },
    ] },
  { n: 14, slug: '14-glossary',         title: 'Glossary & further reading',                track: 'intro',     status: 'ready',
    lessons: [
      { slug: '01-searchable-glossary', title: 'Searchable glossary' },
      { slug: '02-further-reading',     title: 'Further reading & primary sources' },
    ] },
];

/**
 * The no-math version: one short path through the whole story for readers without the math
 * (BYS-OD-22). It lives in simple/ instead of chapters/, and its progress is stored under the key
 * 'simple'. site.js treats it like a chapter whose lessons are called "parts".
 */
export const SIMPLE = {
  n: 'simple', dir: 'simple', slug: 'simple', title: 'The no-math version', track: 'simple', status: 'ready',
  lessons: [
    { slug: '01-a-notebook-nobody-owns',   title: 'A notebook nobody owns' },
    { slug: '02-fingerprints',             title: 'Fingerprints for data' },
    { slug: '03-keys-and-signatures',      title: 'Secret keys and magic signatures' },
    { slug: '04-where-your-lock-shows',    title: 'Where your lock shows' },
    { slug: '05-quantum-without-the-hype', title: 'Quantum computers without the hype' },
    { slug: '06-new-locks',                title: 'New locks for a quantum world' },
    { slug: '07-what-happens-now',         title: 'So what happens now?' },
  ],
};

export const REPO_URL = 'https://github.com/antvelm/before-you-sell-btc';
