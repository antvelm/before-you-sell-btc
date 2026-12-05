/**
 * rsa.js: TOY "textbook" RSA, for learning only.
 *
 * ⚠ Never use this for anything real. There is no padding (real RSA needs OAEP for
 * encryption and PSS for signatures), the keys are tiny if you ask for tiny keys, and nothing
 * is constant-time. Textbook RSA is deterministic and malleable: E(a)·E(b) = E(a·b).
 *
 * The idea (Rivest, Shamir, Adleman 1977; RFC 8017 §3-§5 for the modern standard):
 *   pick primes p, q;  n = p·q;  φ = (p−1)(q−1)
 *   pick e with gcd(e, φ) = 1;  d = e⁻¹ mod φ
 *   encrypt  c = mᵉ mod n      decrypt  m = cᵈ mod n
 *   sign     s = mᵈ mod n      verify   sᵉ mod n == m
 * It works because m^(e·d) ≡ m (mod n) (Euler's theorem). Breaking it means finding d,
 * which is as easy as factoring n, which is what Shor's algorithm does on a quantum computer.
 *
 * @see https://www.rfc-editor.org/rfc/rfc8017
 * @see https://en.wikipedia.org/wiki/RSA_(cryptosystem)
 */

import { gcd, modInverse, modPow, isProbablePrime, randomPrime } from './modmath.js';

/**
 * @typedef {object} RsaKey
 * @property {bigint} n    public modulus p·q
 * @property {bigint} e    public exponent
 * @property {bigint} d    private exponent, e⁻¹ mod φ
 * @property {bigint} p    secret prime
 * @property {bigint} q    secret prime
 * @property {bigint} phi  Euler's totient (p−1)(q−1)
 */

/**
 * Make a toy RSA key, either from your own primes or random primes.
 *
 * - `rsaKeygen({ p: 61, q: 53, e: 17 })` → n = 3233, d = 2753 (the classic textbook example)
 * - `rsaKeygen({ bits: 64 })` → random primes giving an n of about 64 bits.
 *
 * `e` defaults to 65537. If that does not fit (φ too small, or not coprime with φ), the
 * smallest odd e ≥ 3 that works is used instead when `e` was not given explicitly.
 * @param {{p?: bigint|number, q?: bigint|number, e?: bigint|number, bits?: number}} options
 * @returns {RsaKey}
 */
export function rsaKeygen({ p, q, e, bits } = {}) {
  const eGiven = e !== undefined;
  e = eGiven ? BigInt(e) : 65537n;

  if (p !== undefined || q !== undefined) {
    if (p === undefined || q === undefined) throw new Error('rsaKeygen: give both p and q');
    p = BigInt(p);
    q = BigInt(q);
    if (!isProbablePrime(p) || !isProbablePrime(q)) throw new Error('rsaKeygen: p and q must be prime');
    if (p === q) throw new Error('rsaKeygen: p and q must be different');
  } else {
    if (!bits || bits < 8) throw new Error('rsaKeygen: give {p, q} or {bits} with bits ≥ 8');
    const pBits = Math.ceil(bits / 2);
    const qBits = bits - pBits;
    for (;;) {
      p = randomPrime(pBits);
      q = randomPrime(qBits);
      // Retry until e is usable (when φ is big enough for e to fit at all).
      const phiTry = (p - 1n) * (q - 1n);
      if (p !== q && (e >= phiTry || gcd(e, phiTry) === 1n)) break;
    }
  }

  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  if (!eGiven && (e >= phi || gcd(e, phi) !== 1n)) {
    e = 3n;
    while (gcd(e, phi) !== 1n) e += 2n;
  }
  if (e <= 1n || e >= phi) throw new Error(`rsaKeygen: e must satisfy 1 < e < φ = ${phi}`);
  if (gcd(e, phi) !== 1n) throw new Error(`rsaKeygen: e = ${e} shares a factor with φ = ${phi}`);
  const d = modInverse(e, phi);
  return { n, e, d, p, q, phi };
}

/** Messages must be integers 0 ≤ m < n (a bigger m would wrap around and be lost). */
function checkRange(m, n, what) {
  m = BigInt(m);
  if (m < 0n || m >= n) throw new RangeError(`${what} must satisfy 0 ≤ ${what} < n = ${n}`);
  return m;
}

/**
 * Textbook RSA encryption: c = mᵉ mod n.
 * @param {bigint|number} m  message as an integer, 0 ≤ m < n
 * @param {{n: bigint, e: bigint}} publicKey
 * @returns {bigint} ciphertext
 */
export function rsaEncrypt(m, { n, e }) {
  return modPow(checkRange(m, n, 'm'), e, n);
}

/**
 * Textbook RSA decryption: m = cᵈ mod n.
 * @param {bigint|number} c  ciphertext, 0 ≤ c < n
 * @param {{n: bigint, d: bigint}} privateKey
 * @returns {bigint} message
 */
export function rsaDecrypt(c, { n, d }) {
  return modPow(checkRange(c, n, 'c'), d, n);
}

/**
 * Textbook RSA signature: s = mᵈ mod n. (Real systems sign a padded hash, never m itself.)
 * @param {bigint|number} m  message (or hash) as an integer, 0 ≤ m < n
 * @param {{n: bigint, d: bigint}} privateKey
 * @returns {bigint} signature
 */
export function rsaSign(m, { n, d }) {
  return modPow(checkRange(m, n, 'm'), d, n);
}

/**
 * Check a textbook RSA signature: valid when sᵉ mod n equals m.
 * @param {bigint|number} m
 * @param {bigint|number} s
 * @param {{n: bigint, e: bigint}} publicKey
 * @returns {boolean}
 */
export function rsaVerify(m, s, { n, e }) {
  m = BigInt(m);
  s = BigInt(s);
  if (m < 0n || m >= n || s < 0n || s >= n) return false;
  return modPow(s, e, n) === m;
}
