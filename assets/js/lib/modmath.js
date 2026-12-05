/**
 * modmath.js: the "clock arithmetic" toolbox behind RSA and elliptic curves.
 *
 * All functions accept Number or BigInt arguments and return BigInt (or arrays/objects of
 * BigInt). Numbers are converted with `BigInt(x)`, so they must be integers.
 *
 * Background reading:
 * - Modular arithmetic: https://en.wikipedia.org/wiki/Modular_arithmetic
 * - Euclid's algorithm: https://en.wikipedia.org/wiki/Euclidean_algorithm
 * - Miller-Rabin: https://en.wikipedia.org/wiki/Miller%E2%80%93Rabin_primality_test
 *
 * Pure ES module: no DOM, no globals, no dependencies besides ./bytes.js.
 */

import { randomBytes, bytesToBigint } from './bytes.js';

/** @param {bigint|number} x @returns {bigint} */
const big = (x) => (typeof x === 'bigint' ? x : BigInt(x));

/**
 * Number of bits needed to write a non-negative integer (0 needs 0 bits).
 * @param {bigint|number} n
 * @returns {number}
 */
export function bitLength(n) {
  n = big(n);
  if (n < 0n) n = -n;
  return n === 0n ? 0 : n.toString(2).length;
}

/**
 * `a mod n`, always in the range 0 … n-1, even for negative `a`.
 * (JavaScript's `%` keeps the sign of `a`: -1 % 5 is -1, but mod(-1, 5) is 4.)
 * @param {bigint|number} a
 * @param {bigint|number} n  modulus, must be positive
 * @returns {bigint}
 */
export function mod(a, n) {
  a = big(a);
  n = big(n);
  if (n <= 0n) throw new RangeError('mod: modulus must be positive');
  const r = a % n;
  return r < 0n ? r + n : r;
}

/**
 * Greatest common divisor by Euclid's algorithm: gcd(a, b) = gcd(b, a mod b).
 * @param {bigint|number} a
 * @param {bigint|number} b
 * @returns {bigint} always non-negative
 */
export function gcd(a, b) {
  a = big(a);
  b = big(b);
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/**
 * The steps of Euclid's algorithm, for drawing them. Each step records
 * `a = q·b + r`; the next step continues with (b, r). The last step has r = 0,
 * and its `b` is the gcd.
 * @param {bigint|number} a
 * @param {bigint|number} b
 * @returns {{a: bigint, b: bigint, q: bigint, r: bigint}[]}
 * @see https://en.wikipedia.org/wiki/Euclidean_algorithm
 */
export function gcdSteps(a, b) {
  a = big(a);
  b = big(b);
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  const steps = [];
  while (b !== 0n) {
    const q = a / b;
    const r = a % b;
    steps.push({ a, b, q, r });
    [a, b] = [b, r];
  }
  return steps;
}

/**
 * Extended Euclid: finds g = gcd(a, b) and Bézout coefficients x, y with a·x + b·y = g.
 * This is how modular inverses are computed.
 * @param {bigint|number} a
 * @param {bigint|number} b
 * @returns {{g: bigint, x: bigint, y: bigint}}
 * @see https://en.wikipedia.org/wiki/Extended_Euclidean_algorithm
 */
export function egcd(a, b) {
  a = big(a);
  b = big(b);
  // Invariants: oldR = a·oldX + b·oldY  and  r = a·x + b·y
  let [oldR, r] = [a, b];
  let [oldX, x] = [1n, 0n];
  let [oldY, y] = [0n, 1n];
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldX, x] = [x, oldX - q * x];
    [oldY, y] = [y, oldY - q * y];
  }
  if (oldR < 0n) return { g: -oldR, x: -oldX, y: -oldY };
  return { g: oldR, x: oldX, y: oldY };
}

/**
 * The modular inverse: the x in 0 … n-1 with a·x ≡ 1 (mod n).
 * It exists exactly when gcd(a, n) = 1; otherwise this throws.
 * @param {bigint|number} a
 * @param {bigint|number} n
 * @returns {bigint}
 */
export function modInverse(a, n) {
  n = big(n);
  const { g, x } = egcd(mod(a, n), n);
  if (g !== 1n) throw new RangeError(`modInverse: ${a} has no inverse mod ${n} (gcd is ${g})`);
  return mod(x, n);
}

/**
 * Modular exponentiation base^exp mod n by left-to-right square-and-multiply.
 * Reads the exponent's bits from the top: square for every bit, and also multiply by
 * the base when the bit is 1. That takes about log2(exp) steps instead of exp steps.
 *
 * A negative exponent means "the inverse to the power |exp|".
 *
 * Pass an array as `trace` to receive one entry per exponent bit:
 * `{ bit, squared, multiplied, result }` where `squared` is the value after squaring and
 * `result` the value after the (optional) multiplication.
 *
 * @param {bigint|number} base
 * @param {bigint|number} exp
 * @param {bigint|number} n  modulus, positive
 * @param {Array<{bit: number, squared: bigint, multiplied: boolean, result: bigint}>} [trace]
 * @returns {bigint}
 * @see https://en.wikipedia.org/wiki/Exponentiation_by_squaring
 */
export function modPow(base, exp, n, trace) {
  n = big(n);
  exp = big(exp);
  base = mod(base, n);
  if (exp < 0n) {
    base = modInverse(base, n);
    exp = -exp;
  }
  let result = mod(1n, n);
  for (const ch of exp.toString(2)) {
    if (exp === 0n) break;
    const bit = ch === '1' ? 1 : 0;
    result = (result * result) % n;
    const squared = result;
    if (bit) result = (result * base) % n;
    if (trace) trace.push({ bit, squared, multiplied: bit === 1, result });
  }
  return result;
}

/**
 * A square root of `a` modulo an odd prime `p`, or null if `a` is not a square mod p.
 * Uses the shortcut a^((p+1)/4) when p ≡ 3 (mod 4) (true for secp256k1's field),
 * and the Tonelli-Shanks algorithm otherwise. The other root is p − result.
 * @param {bigint|number} a
 * @param {bigint|number} p  an odd prime
 * @returns {bigint|null}
 * @see https://en.wikipedia.org/wiki/Tonelli%E2%80%93Shanks_algorithm
 */
export function modSqrt(a, p) {
  p = big(p);
  a = mod(a, p);
  if (a === 0n) return 0n;
  if (p === 2n) return a;
  // Euler's criterion: a is a square iff a^((p-1)/2) = 1.
  if (modPow(a, (p - 1n) / 2n, p) !== 1n) return null;
  if (p % 4n === 3n) return modPow(a, (p + 1n) / 4n, p);

  // Tonelli-Shanks. Write p - 1 = q·2^s with q odd.
  let q = p - 1n;
  let s = 0n;
  while (q % 2n === 0n) {
    q /= 2n;
    s += 1n;
  }
  let z = 2n; // find a non-square z
  while (modPow(z, (p - 1n) / 2n, p) !== p - 1n) z += 1n;
  let m = s;
  let c = modPow(z, q, p);
  let t = modPow(a, q, p);
  let r = modPow(a, (q + 1n) / 2n, p);
  while (t !== 1n) {
    let i = 0n;
    let t2 = t;
    while (t2 !== 1n) {
      t2 = (t2 * t2) % p;
      i += 1n;
    }
    const b = modPow(c, 1n << (m - i - 1n), p);
    m = i;
    c = (b * b) % p;
    t = (t * c) % p;
    r = (r * b) % p;
  }
  return r;
}

const SMALL_PRIMES = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n];

/**
 * Testing the first 13 primes as Miller-Rabin bases gives a *proof* of primality for every
 * n below this bound (Sorenson & Webster, 2015, https://arxiv.org/abs/1509.00864).
 */
const DETERMINISTIC_LIMIT = 3317044064679887385961981n;

/**
 * Miller-Rabin probable-prime test.
 * - For n < 3.3·10^24 it uses the bases 2, 3, 5, …, 41, which makes the answer exact.
 * - Above that, it uses `rounds` random bases; a composite slips through with probability
 *   at most 4^-rounds.
 * @param {bigint|number} n
 * @param {number} [rounds=40]
 * @returns {boolean}
 * @see https://en.wikipedia.org/wiki/Miller%E2%80%93Rabin_primality_test
 */
export function isProbablePrime(n, rounds = 40) {
  n = big(n);
  if (n < 2n) return false;
  for (const p of SMALL_PRIMES) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  // Write n - 1 = d · 2^s with d odd.
  let d = n - 1n;
  let s = 0;
  while (d % 2n === 0n) {
    d /= 2n;
    s += 1;
  }
  /** Is `a` a witness that n is composite? */
  const isWitness = (a) => {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) return false;
    for (let i = 1; i < s; i++) {
      x = (x * x) % n;
      if (x === n - 1n) return false;
    }
    return true;
  };
  if (n < DETERMINISTIC_LIMIT) {
    return !SMALL_PRIMES.some(isWitness);
  }
  for (let i = 0; i < rounds; i++) {
    const a = 2n + randomBigIntBelow(n - 3n); // a in [2, n-2]
    if (isWitness(a)) return false;
  }
  return true;
}

/**
 * The smallest prime strictly greater than n.
 * @param {bigint|number} n
 * @returns {bigint}
 */
export function nextPrime(n) {
  n = big(n);
  if (n < 2n) return 2n;
  let c = n + 1n;
  if (c > 2n && c % 2n === 0n) c += 1n;
  while (!isProbablePrime(c)) c += 2n;
  return c;
}

/**
 * Sieve of Eratosthenes: all primes ≤ limit, in increasing order.
 * @param {bigint|number} limit
 * @returns {bigint[]}
 * @see https://en.wikipedia.org/wiki/Sieve_of_Eratosthenes
 */
export function sieve(limit) {
  const L = Number(limit);
  if (L < 2) return [];
  const composite = new Uint8Array(L + 1);
  const primes = [];
  for (let i = 2; i <= L; i++) {
    if (composite[i]) continue;
    primes.push(BigInt(i));
    for (let j = i * i; j <= L; j += i) composite[j] = 1;
  }
  return primes;
}

/**
 * Factor n by trial division: returns its prime factors with repetition, smallest first,
 * e.g. factorSmall(60) → [2n, 2n, 3n, 5n].
 * Only meant for small numbers. If trial division passes `limit` before finishing, the
 * remaining cofactor is appended as-is (it might then be composite).
 * @param {bigint|number} n  n ≥ 1
 * @param {bigint|number} [limit=10_000_000n]  largest trial divisor to try
 * @returns {bigint[]}
 */
export function factorSmall(n, limit = 10_000_000n) {
  n = big(n);
  limit = big(limit);
  if (n < 1n) throw new RangeError('factorSmall: n must be ≥ 1');
  const factors = [];
  for (let d = 2n; d * d <= n && d <= limit; d += d === 2n ? 1n : 2n) {
    while (n % d === 0n) {
      factors.push(d);
      n /= d;
    }
  }
  if (n > 1n) factors.push(n);
  return factors;
}

/**
 * A uniformly random integer in [0, n), using rejection sampling on secure random bytes.
 * @param {bigint|number} n  upper bound (exclusive), n ≥ 1
 * @returns {bigint}
 */
export function randomBigIntBelow(n) {
  n = big(n);
  if (n < 1n) throw new RangeError('randomBigIntBelow: n must be ≥ 1');
  const bits = bitLength(n - 1n);
  if (bits === 0) return 0n;
  const bytes = Math.ceil(bits / 8);
  const mask = (1n << BigInt(bits)) - 1n;
  for (;;) {
    const candidate = bytesToBigint(randomBytes(bytes)) & mask; // uniform in [0, 2^bits)
    if (candidate < n) return candidate; // accept with probability > 1/2
  }
}

/**
 * A random prime with exactly `bits` bits (top bit set). Picks random odd candidates and
 * keeps the first that passes Miller-Rabin.
 * @param {number} bits  at least 2
 * @returns {bigint}
 */
export function randomPrime(bits) {
  if (bits < 2) throw new RangeError('randomPrime: need at least 2 bits');
  if (bits === 2) return randomBigIntBelow(2n) === 0n ? 2n : 3n;
  const top = 1n << BigInt(bits - 1);
  for (;;) {
    const candidate = top | randomBigIntBelow(top) | 1n; // top bit set, odd
    if (isProbablePrime(candidate)) return candidate;
  }
}
