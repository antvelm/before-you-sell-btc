/**
 * lattice.js: 2D lattices for pictures, and toy Learning With Errors (LWE) encryption.
 *
 * TOY PARAMETERS THROUGHOUT. Everything here is sized for a widget, not for security: a
 * 2D lattice is solved instantly by gaussReduce, and LWE with n = 8 is broken by brute force in
 * a blink. Real lattice crypto (ML-KEM / Kyber, FIPS 203) works in dimension 512–1024 with
 * structured "module" lattices. Never use these keys for real data or funds.
 *
 * A lattice is every integer combination i·b1 + j·b2 of its basis vectors. The same lattice has
 * many bases: a "good" (short, nearly orthogonal) basis makes closest-vector problems easy, a
 * "bad" (long, skewed) one makes them hard. That gap is the trapdoor of lattice cryptography.
 *
 * Bases are written as rows: basis = [[x1, y1], [x2, y2]] means b1 = (x1, y1), b2 = (x2, y2).
 *
 * - Micciancio & Regev, "Lattice-based Cryptography" (2008):
 *   https://cims.nyu.edu/~regev/papers/pqc.pdf
 * - Regev, "On Lattices, Learning with Errors, Random Linear Codes, and Cryptography" (2005):
 *   https://cims.nyu.edu/~regev/papers/qcrypto.pdf
 * - FIPS 203 (ML-KEM): https://csrc.nist.gov/pubs/fips/203/final
 */

// ---------------------------------------------------------------------------------------------
// Randomness
// ---------------------------------------------------------------------------------------------

/**
 * Default random source: floats in [0, 1) from the platform CSPRNG (crypto.getRandomValues).
 * @returns {number}
 */
export function secureRandom() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

/**
 * Repeatable pseudo-random floats in [0, 1) (mulberry32), for demos and tests. NOT secure.
 * https://gist.github.com/tommyettinger/46a874533244883189143505d203312c
 * @param {number} seed any 32-bit integer
 * @returns {() => number}
 */
export function seededRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random integer in [lo, hi] inclusive. */
function randomInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

// ---------------------------------------------------------------------------------------------
// 2D lattice helpers
// ---------------------------------------------------------------------------------------------

/** Dot product of two 2D vectors. */
const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
/** Euclidean length. */
const length = (v) => Math.hypot(v[0], v[1]);

/**
 * Determinant of the basis matrix: ± the area of one lattice cell. Every basis of the same
 * lattice has the same |determinant|.
 * @param {number[][]} basis
 */
export function determinant(basis) {
  const [[a, b], [c, d]] = basis;
  return a * d - b * c;
}

/**
 * Coordinates of a point in terms of the basis: solve p = i·b1 + j·b2 for real (i, j).
 * @param {number[][]} basis
 * @param {number[]} point
 * @returns {number[]} [i, j]
 */
export function toCoefficients(basis, point) {
  const [[a, b], [c, d]] = basis;
  const det = a * d - b * c;
  if (det === 0) throw new Error('basis vectors are parallel');
  // [x, y] = [i, j] · [[a, b], [c, d]]  ⇒  [i, j] = [x, y] · inverse
  const [x, y] = point;
  return [(x * d - y * c) / det, (y * a - x * b) / det];
}

/**
 * The point i·b1 + j·b2.
 * @param {number[][]} basis
 * @param {number[]} coefficients [i, j]
 */
export function combine(basis, [i, j]) {
  return [i * basis[0][0] + j * basis[1][0], i * basis[0][1] + j * basis[1][1]];
}

/**
 * All lattice points inside a rectangle, for drawing.
 * @param {number[][]} basis
 * @param {{xMin: number, xMax: number, yMin: number, yMax: number}} bounds
 * @returns {Array<{x: number, y: number, i: number, j: number}>}
 */
export function latticePoints(basis, { xMin, xMax, yMin, yMax }) {
  // The rectangle's corners, in basis coordinates, bound the (i, j) we need to try.
  const corners = [[xMin, yMin], [xMin, yMax], [xMax, yMin], [xMax, yMax]].map((p) =>
    toCoefficients(basis, p),
  );
  const iMin = Math.floor(Math.min(...corners.map((c) => c[0])));
  const iMax = Math.ceil(Math.max(...corners.map((c) => c[0])));
  const jMin = Math.floor(Math.min(...corners.map((c) => c[1])));
  const jMax = Math.ceil(Math.max(...corners.map((c) => c[1])));

  const points = [];
  for (let i = iMin; i <= iMax; i++) {
    for (let j = jMin; j <= jMax; j++) {
      const [x, y] = combine(basis, [i, j]);
      if (x >= xMin && x <= xMax && y >= yMin && y <= yMax) points.push({ x, y, i, j });
    }
  }
  return points;
}

/**
 * Babai's rounding technique for the closest vector problem (CVP): write the target in basis
 * coordinates and round each coordinate to the nearest integer. With a good basis the answer is
 * the closest (or nearly closest) lattice point; with a bad basis it can be far off.
 * Babai (1986), https://doi.org/10.1007/BF02579403
 * @param {number[][]} basis
 * @param {number[]} target [x, y]
 * @returns {{point: number[], coefficients: number[], exactCoefficients: number[],
 *   distance: number}}
 */
export function babaiRound(basis, target) {
  const exactCoefficients = toCoefficients(basis, target);
  const coefficients = exactCoefficients.map(Math.round);
  const point = combine(basis, coefficients);
  const distance = Math.hypot(point[0] - target[0], point[1] - target[1]);
  return { point, coefficients, exactCoefficients, distance };
}

/**
 * Lagrange–Gauss reduction: the 2D ancestor of LLL. Repeatedly subtract the best integer
 * multiple of the shorter vector from the longer one, until no subtraction helps. The result
 * is a basis of the same lattice whose first vector is a shortest nonzero lattice vector.
 * https://en.wikipedia.org/wiki/Lattice_reduction#In_two_dimensions
 * @param {number[][]} basis integer basis
 * @returns {{basis: number[][], steps: Array<{basis: number[][], action: string}>}}
 *   `steps` records every swap and subtraction, for animation
 */
export function gaussReduce(basis) {
  let b1 = [...basis[0]];
  let b2 = [...basis[1]];
  const steps = [{ basis: [[...b1], [...b2]], action: 'start' }];
  for (let guard = 0; guard < 1000; guard++) {
    if (dot(b1, b1) > dot(b2, b2)) {
      [b1, b2] = [b2, b1];
      steps.push({ basis: [[...b1], [...b2]], action: 'swap so b1 is the shorter vector' });
    }
    const m = Math.round(dot(b1, b2) / dot(b1, b1));
    if (m === 0) break;
    b2 = [b2[0] - m * b1[0], b2[1] - m * b1[1]];
    steps.push({ basis: [[...b1], [...b2]], action: `b2 ← b2 − ${m}·b1` });
  }
  return { basis: [b1, b2], steps };
}

/**
 * Is the basis Gauss-reduced? |b1| ≤ |b2| and |⟨b1, b2⟩| ≤ |b1|² / 2.
 * @param {number[][]} basis
 */
export function isGaussReduced([b1, b2]) {
  return dot(b1, b1) <= dot(b2, b2) && 2 * Math.abs(dot(b1, b2)) <= dot(b1, b1);
}

/**
 * How "good" is a basis? The Hadamard ratio (|det| / (|b1|·|b2|))^(1/2) is 1 for an orthogonal
 * basis and approaches 0 as the vectors become long and nearly parallel.
 * Hoffstein, Pipher & Silverman, "An Introduction to Mathematical Cryptography", §7.4.
 * @param {number[][]} basis
 * @returns {{determinant: number, lengths: number[], hadamardRatio: number,
 *   orthogonalityDefect: number, angleDegrees: number}}
 */
export function basisQuality(basis) {
  const det = determinant(basis);
  const lengths = basis.map(length);
  const ratio = Math.abs(det) / (lengths[0] * lengths[1]);
  const cos = dot(basis[0], basis[1]) / (lengths[0] * lengths[1]);
  return {
    determinant: det,
    lengths,
    hadamardRatio: Math.sqrt(ratio),
    orthogonalityDefect: 1 / ratio,
    angleDegrees: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI,
  };
}

/**
 * Hide a good basis: multiply it by random unimodular matrices (integer, determinant ±1).
 * Each step adds an integer multiple of one vector to the other, which keeps the lattice the
 * same but makes the vectors longer and more parallel. This is the "public basis" in GGH-style
 * lattice cryptography.
 * @param {number[][]} goodBasis
 * @param {{rng?: () => number, steps?: number, maxMultiplier?: number}} [options]
 * @returns {{basis: number[][], unimodular: number[][]}} basis = unimodular · goodBasis
 */
export function randomBadBasis(goodBasis, { rng = secureRandom, steps = 6, maxMultiplier = 3 } = {}) {
  let b1 = [...goodBasis[0]];
  let b2 = [...goodBasis[1]];
  // Track U so that [b1; b2] = U · goodBasis.
  let u = [[1, 0], [0, 1]];
  for (let k = 0; k < steps; k++) {
    const sign = rng() < 0.5 ? -1 : 1;
    const m = sign * randomInt(rng, 1, maxMultiplier);
    if (k % 2 === 0) {
      b1 = [b1[0] + m * b2[0], b1[1] + m * b2[1]];
      u = [[u[0][0] + m * u[1][0], u[0][1] + m * u[1][1]], u[1]];
    } else {
      b2 = [b2[0] + m * b1[0], b2[1] + m * b1[1]];
      u = [u[0], [u[1][0] + m * u[0][0], u[1][1] + m * u[0][1]]];
    }
  }
  return { basis: [b1, b2], unimodular: u };
}

// ---------------------------------------------------------------------------------------------
// Toy LWE (Regev) encryption of single bits
// ---------------------------------------------------------------------------------------------

/**
 * Default TOY parameters: secret length n = 8, modulus q = 97, m = 16 public samples, errors
 * in {−1, 0, 1}. The worst-case noise is m · errorBound = 16 < q/4 ≈ 24.25, so decryption
 * always works. Real ML-KEM uses n = 256 per module element, k = 2–4, q = 3329.
 */
export const DEFAULT_LWE_PARAMS = Object.freeze({ n: 8, q: 97, m: 16, errorBound: 1 });

/** a mod q, always in 0 … q − 1. */
export function mod(a, q) {
  return ((a % q) + q) % q;
}

/** Map a residue mod q to the representative closest to zero, in (−q/2, q/2]. */
export function centered(a, q) {
  const r = mod(a, q);
  return r > q / 2 ? r - q : r;
}

/**
 * Generate an LWE key pair.
 *   secret s: n random numbers mod q
 *   public A: m × n random matrix mod q
 *   public b = A·s + e (mod q), with each error e_i small (|e_i| ≤ errorBound)
 * Without e, anyone could solve A·s = b for s (see lweSolveNoiseless). With e, recovering s is
 * the Learning With Errors problem, believed hard even for quantum computers at real sizes.
 *
 * @param {{n?: number, q?: number, m?: number, errorBound?: number, rng?: () => number}} [options]
 * @returns {{publicKey: {A: number[][], b: number[], params: object},
 *   secretKey: {s: number[], params: object}, errors: number[], params: object}}
 *   `errors` is exposed only so widgets can show the noise. A real key would keep it secret.
 */
export function lweKeygen(options = {}) {
  const { rng = secureRandom, ...rest } = options;
  const params = { ...DEFAULT_LWE_PARAMS, ...rest };
  const { n, q, m, errorBound } = params;
  const s = Array.from({ length: n }, () => randomInt(rng, 0, q - 1));
  const A = Array.from({ length: m }, () => Array.from({ length: n }, () => randomInt(rng, 0, q - 1)));
  const errors = Array.from({ length: m }, () => randomInt(rng, -errorBound, errorBound));
  const b = A.map((row, i) => mod(row.reduce((sum, a, k) => sum + a * s[k], 0) + errors[i], q));
  return { publicKey: { A, b, params }, secretKey: { s, params }, errors, params };
}

/**
 * Encrypt one bit (Regev): pick a random subset of the public samples and add them up.
 *   u = Σ a_i,   v = Σ b_i + bit · ⌊q/2⌋   (mod q, sums over the subset)
 * A 1 is encoded as "about halfway round the circle", a 0 as "about zero".
 *
 * @param {{A: number[][], b: number[], params: {q: number}}} publicKey
 * @param {0 | 1} bit
 * @param {{rng?: () => number, extraNoise?: number}} [options] extraNoise is added to v, so a
 *   widget can push the noise past q/4 and watch decryption fail
 * @returns {{u: number[], v: number, subset: number[], extraNoise: number}}
 */
export function lweEncrypt(publicKey, bit, { rng = secureRandom, extraNoise = 0 } = {}) {
  if (bit !== 0 && bit !== 1) throw new Error('can only encrypt a single bit, 0 or 1');
  const { A, b, params } = publicKey;
  const { q } = params;
  const subset = [];
  for (let i = 0; i < A.length; i++) if (rng() < 0.5) subset.push(i);
  const u = A[0].map((_, k) => mod(subset.reduce((sum, i) => sum + A[i][k], 0), q));
  const v = mod(subset.reduce((sum, i) => sum + b[i], 0) + bit * Math.floor(q / 2) + extraNoise, q);
  return { u, v, subset, extraNoise };
}

/**
 * Decrypt: compute v − ⟨u, s⟩ = (noise) + bit · ⌊q/2⌋ (mod q). If that is closer to 0 than to
 * q/2, the bit was 0. This works as long as |noise| stays below about q/4 (see noiseBudget).
 * @param {{s: number[], params: {q: number}}} secretKey
 * @param {{u: number[], v: number}} ciphertext
 * @returns {{bit: 0 | 1, value: number, centeredValue: number}} value in 0 … q−1;
 *   centeredValue in (−q/2, q/2]
 */
export function lweDecrypt(secretKey, { u, v }) {
  const { s, params } = secretKey;
  const { q } = params;
  const value = mod(v - u.reduce((sum, uk, k) => sum + uk * s[k], 0), q);
  const centeredValue = centered(value, q);
  return { bit: Math.abs(centeredValue) > q / 4 ? 1 : 0, value, centeredValue };
}

/**
 * The exact noise inside a ciphertext: Σ e_i over the chosen subset, plus any extraNoise.
 * Needs the key generator's error vector, so only a teaching widget can call this.
 * Decryption succeeds while |noise| stays below about q/4 (see noiseBudget).
 * @param {{errors: number[]}} keys result of lweKeygen
 * @param {{subset: number[], extraNoise?: number}} ciphertext
 */
export function lweNoise(keys, { subset, extraNoise = 0 }) {
  return subset.reduce((sum, i) => sum + keys.errors[i], 0) + extraNoise;
}

/**
 * How much noise decryption tolerates: about q/4. Precisely, decryption always works when
 * |noise| < q/4 − 1/2 and always fails once |noise| > q/4. (The half-step is rounding: a 1 is
 * encoded as ⌊q/2⌋ = 48 for q = 97, not exactly 48.5.)
 * @param {number} q
 */
export function noiseBudget(q) {
  return q / 4;
}

/** Inverse of a mod q (q prime) via the extended Euclidean algorithm. */
export function modInverse(a, q) {
  let [oldR, r] = [mod(a, q), q];
  let [oldS, s] = [1, 0];
  while (r !== 0) {
    const quotient = Math.floor(oldR / r);
    [oldR, r] = [r, oldR - quotient * r];
    [oldS, s] = [s, oldS - quotient * s];
  }
  if (oldR !== 1) throw new Error(`${a} has no inverse mod ${q}`);
  return mod(oldS, q);
}

/**
 * Why the errors matter: without them, LWE is just linear algebra. Solve A·s = b (mod q) by
 * Gaussian elimination (q must be prime so every nonzero number has an inverse).
 *
 * With noiseless samples this returns the secret. With noisy samples it still returns
 * *something* (from the first n independent equations), but `consistent` is false: that
 * "solution" does not satisfy the other equations, and the true s is nowhere in sight.
 * https://en.wikipedia.org/wiki/Gaussian_elimination
 *
 * @param {number[][]} A m × n matrix, m ≥ n
 * @param {number[]} b length m
 * @param {number} q prime modulus
 * @returns {{s: number[] | null, consistent: boolean, rank: number}} s is null when the
 *   equations do not pin down a unique solution (rank < n)
 */
export function lweSolveNoiseless(A, b, q) {
  const m = A.length;
  const n = A[0].length;
  // Augmented matrix [A | b], reduced in place.
  const rows = A.map((row, i) => [...row.map((a) => mod(a, q)), mod(b[i], q)]);
  let rank = 0;
  for (let col = 0; col < n && rank < m; col++) {
    const pivot = rows.findIndex((row, i) => i >= rank && row[col] !== 0);
    if (pivot === -1) continue;
    [rows[rank], rows[pivot]] = [rows[pivot], rows[rank]];
    const inv = modInverse(rows[rank][col], q);
    rows[rank] = rows[rank].map((a) => mod(a * inv, q));
    for (let i = 0; i < m; i++) {
      if (i === rank || rows[i][col] === 0) continue;
      const factor = rows[i][col];
      rows[i] = rows[i].map((a, k) => mod(a - factor * rows[rank][k], q));
    }
    rank++;
  }
  if (rank < n) return { s: null, consistent: false, rank };
  // Fully reduced: row k reads s_k = last column.
  const s = rows.slice(0, n).map((row) => row[n]);
  const consistent = A.every(
    (row, i) => mod(row.reduce((sum, a, k) => sum + a * s[k], 0), q) === mod(b[i], q),
  );
  return { s, consistent, rank };
}
