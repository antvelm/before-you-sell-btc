/**
 * ecdsa.js: ECDSA signatures, as used by Bitcoin since 2009 (secp256k1, SHA-256).
 *
 * Private key: an integer d in [1, n−1].   Public key: the point Q = d·G.
 * Sign hash z:   pick a secret nonce k, R = k·G, r = R.x mod n, s = k⁻¹(z + r·d) mod n.
 * Verify:        u₁ = z·s⁻¹, u₂ = r·s⁻¹, check (u₁·G + u₂·Q).x mod n == r.
 *
 * The nonce k must be secret and never reused. Here it is derived deterministically from
 * the key and message (RFC 6979), so the same message always gives the same signature.
 * `recoverPrivateKeyFromNonceReuse` shows what happens if k is reused (Sony PS3, 2010).
 *
 * Every function takes an optional curve (default secp256k1) so the same code runs on the
 * tiny toy curve, where you can follow the numbers by hand.
 *
 * Specs:
 * - SEC 1 v2 §4.1   https://www.secg.org/sec1-v2.pdf
 * - RFC 6979        https://www.rfc-editor.org/rfc/rfc6979
 * - Low-S (BIP-62 / BIP-146)  https://github.com/bitcoin/bips/blob/master/bip-0146.mediawiki
 *
 * Teaching code: not constant-time. Never use these keys for real funds.
 */

import { secp256k1, scalarMult, pointAdd, encodePoint, decodePoint } from './ec.js';
import { mod, modInverse, bitLength } from './modmath.js';
import { bigintToBytes, bytesToBigint, concatBytes, hexToBytes } from './bytes.js';
import { hmacSha256 } from './hash.js';

/**
 * @typedef {{r: bigint, s: bigint}} Signature
 * @typedef {import('./ec.js').Curve} Curve
 */

/** Accept a private key as BigInt, Number, hex string or bytes; check 1 ≤ d < n. */
function toPrivateScalar(priv, curve) {
  let d;
  if (priv instanceof Uint8Array) d = bytesToBigint(priv);
  else if (typeof priv === 'string') d = bytesToBigint(hexToBytes(priv));
  else d = BigInt(priv);
  if (d < 1n || d >= curve.n) throw new RangeError('private key must be in [1, n-1]');
  return d;
}

/** Accept a public key as SEC 1 bytes, hex, or a point {x, y}. */
function toPublicPoint(pub, curve) {
  if (pub instanceof Uint8Array) return decodePoint(curve, pub);
  if (typeof pub === 'string') return decodePoint(curve, hexToBytes(pub));
  return pub;
}

/** RFC 6979 §2.3.2 bits2int: the leftmost qlen bits of the hash, as an integer. */
function bits2int(bytes, qlen) {
  const x = bytesToBigint(bytes);
  const blen = bytes.length * 8;
  return blen > qlen ? x >> BigInt(blen - qlen) : x;
}

/**
 * The message hash as an integer z (SEC 1 §4.1.3 step 5). Bytes are truncated to the bit
 * length of n; a BigInt is used directly (handy on the toy curve).
 */
function hashToInt(msgHash, curve) {
  if (msgHash instanceof Uint8Array) return bits2int(msgHash, bitLength(curve.n));
  return BigInt(msgHash);
}

/**
 * All RFC 6979 §3.2 nonce candidates, in order (HMAC-DRBG with SHA-256). Usually the first
 * one is used; the next is only needed if the first gives r = 0 or s = 0 (step h.3).
 */
function* rfc6979Candidates(priv, msgHash, { curve = secp256k1, extraEntropy } = {}) {
  const { n } = curve;
  const qlen = bitLength(n);
  const rlen = Math.ceil(qlen / 8);
  const x = toPrivateScalar(priv, curve);
  const int2octets = (v) => bigintToBytes(v, rlen);
  // bits2octets(h1) = int2octets(bits2int(h1) mod q)
  const h1 = msgHash instanceof Uint8Array ? msgHash : int2octets(mod(msgHash, n));
  const hashOctets = int2octets(mod(bits2int(h1, qlen), n));
  const seed = concatBytes(int2octets(x), hashOctets, extraEntropy ?? new Uint8Array(0));

  // Steps b-g: initialise V and K.
  let V = new Uint8Array(32).fill(0x01);
  let K = new Uint8Array(32).fill(0x00);
  K = hmacSha256(K, concatBytes(V, Uint8Array.of(0x00), seed));
  V = hmacSha256(K, V);
  K = hmacSha256(K, concatBytes(V, Uint8Array.of(0x01), seed));
  V = hmacSha256(K, V);

  // Step h: keep generating; hand out every candidate that lies in [1, n−1].
  for (;;) {
    let T = new Uint8Array(0);
    while (T.length < rlen) {
      V = hmacSha256(K, V);
      T = concatBytes(T, V);
    }
    const k = bits2int(T.subarray(0, rlen), qlen);
    if (k >= 1n && k < n) yield k;
    K = hmacSha256(K, concatBytes(V, Uint8Array.of(0x00)));
    V = hmacSha256(K, V);
  }
}

/**
 * Deterministic nonce k from RFC 6979 §3.2 (HMAC-DRBG with SHA-256).
 * The same (key, message) always gives the same k, and nobody without the key can predict it.
 * @param {bigint|number|Uint8Array|string} priv
 * @param {Uint8Array|bigint} msgHash  32-byte hash (or an integer, for the toy curve)
 * @param {{curve?: Curve, extraEntropy?: Uint8Array}} [options]
 * @returns {bigint} k in [1, n−1]
 * @see https://www.rfc-editor.org/rfc/rfc6979#section-3.2
 */
export function rfc6979Nonce(priv, msgHash, options = {}) {
  return rfc6979Candidates(priv, msgHash, options).next().value;
}

/**
 * The public key d·G, SEC 1 encoded: 33 bytes compressed (02/03 ‖ x) or 65 bytes
 * uncompressed (04 ‖ x ‖ y).
 * @param {bigint|number|Uint8Array|string} priv
 * @param {boolean} [compressed=true]
 * @param {Curve} [curve=secp256k1]
 * @returns {Uint8Array}
 */
export function getPublicKey(priv, compressed = true, curve = secp256k1) {
  return encodePoint(curve, scalarMult(curve, toPrivateScalar(priv, curve)), compressed);
}

/**
 * Sign a message hash with ECDSA.
 *
 * - `k` defaults to the RFC 6979 deterministic nonce. Passing your own `k` is for demos
 *   (for example, reusing one on purpose); it throws if that k gives r = 0 or s = 0.
 * - `lowS` (default true): if s > n/2, replace it by n − s. Both are valid ECDSA, but Bitcoin
 *   relay policy only accepts the low one (BIP-62/146), to stop third parties flipping s.
 *
 * @param {Uint8Array|bigint} msgHash  usually 32 bytes of SHA-256; an integer on the toy curve
 * @param {bigint|number|Uint8Array|string} priv
 * @param {{k?: bigint|number, lowS?: boolean, curve?: Curve, extraEntropy?: Uint8Array}} [options]
 * @returns {Signature & {recovery: number, k: bigint}}  `recovery` is the parity of R.y
 *   (flipped along with s); `k` is the nonce used, returned for teaching
 * @see https://www.secg.org/sec1-v2.pdf (§4.1.3)
 */
export function sign(msgHash, priv, { k, lowS = true, curve = secp256k1, extraEntropy } = {}) {
  const { n } = curve;
  const d = toPrivateScalar(priv, curve);
  const z = hashToInt(msgHash, curve);
  const nonces = k === undefined ? rfc6979Candidates(d, msgHash, { curve, extraEntropy }) : [mod(BigInt(k), n)];
  for (const nonce of nonces) {
    if (nonce === 0n) throw new RangeError('sign: k must not be 0 mod n');
    const R = scalarMult(curve, nonce); // 1. R = k·G
    const r = mod(R.x, n); //               2. r = R.x mod n
    let s = mod(modInverse(nonce, n) * (z + r * d), n); // 3. s = k⁻¹(z + r·d) mod n
    if (r === 0n || s === 0n) continue; // astronomically rare on secp256k1, try the next k
    let recovery = Number(R.y & 1n);
    if (lowS && s > n / 2n) {
      s = n - s;
      recovery ^= 1;
    }
    return { r, s, recovery, k: nonce };
  }
  throw new Error('sign: this k gives r = 0 or s = 0, choose another k');
}

/**
 * Verify an ECDSA signature. Accepts high-S signatures too unless `strictLowS` is set
 * (Bitcoin consensus accepts both; policy rejects high S).
 * @param {Signature|Uint8Array} sig  {r, s} or DER bytes
 * @param {Uint8Array|bigint} msgHash
 * @param {Uint8Array|string|{x: bigint, y: bigint}} publicKey  SEC 1 bytes/hex or a point
 * @param {{curve?: Curve, strictLowS?: boolean}} [options]
 * @returns {boolean}
 * @see https://www.secg.org/sec1-v2.pdf (§4.1.4)
 */
export function verify(sig, msgHash, publicKey, { curve = secp256k1, strictLowS = false } = {}) {
  const { n } = curve;
  let Q;
  try {
    if (sig instanceof Uint8Array) sig = signatureFromDER(sig);
    Q = toPublicPoint(publicKey, curve);
  } catch {
    return false;
  }
  const { r, s } = sig;
  if (Q === null || r < 1n || r >= n || s < 1n || s >= n) return false;
  if (strictLowS && s > n / 2n) return false;
  const z = hashToInt(msgHash, curve);
  const w = modInverse(s, n);
  const u1 = mod(z * w, n);
  const u2 = mod(r * w, n);
  const X = pointAdd(curve, scalarMult(curve, u1), scalarMult(curve, u2, Q));
  if (X === null) return false;
  return mod(X.x, n) === r;
}

/**
 * The PS3 bug: two signatures made with the same nonce k (so the same r) give away the
 * private key with two lines of algebra:
 *   k = (z₁ − z₂) / (s₁ − s₂)      d = (s₁·k − z₁) / r      (all mod n)
 * Low-S normalisation may have negated one s, so both s₁ − s₂ and s₁ + s₂ are tried and
 * the k whose k·G has x ≡ r is kept. Pass `publicKey` to make the check exact.
 * @param {Signature} sig1
 * @param {Signature} sig2
 * @param {Uint8Array|bigint} h1  hash signed by sig1
 * @param {Uint8Array|bigint} h2  hash signed by sig2
 * @param {{curve?: Curve, publicKey?: Uint8Array|string|{x: bigint, y: bigint}}} [options]
 * @returns {{privateKey: bigint, k: bigint}}
 * @see https://fahrplan.events.ccc.de/congress/2010/Fahrplan/events/4087.en.html
 */
export function recoverPrivateKeyFromNonceReuse(sig1, sig2, h1, h2, { curve = secp256k1, publicKey } = {}) {
  const { n } = curve;
  if (sig1.r !== sig2.r) throw new Error('recover: signatures have different r, so the nonce was not reused');
  const r = sig1.r;
  const z1 = mod(hashToInt(h1, curve), n);
  const z2 = mod(hashToInt(h2, curve), n);
  const Q = publicKey === undefined ? null : toPublicPoint(publicKey, curve);
  for (const s2 of [sig2.s, n - sig2.s]) {
    const ds = mod(sig1.s - s2, n);
    if (ds === 0n) continue;
    const k = mod((z1 - z2) * modInverse(ds, n), n);
    if (k === 0n) continue;
    const privateKey = mod((sig1.s * k - z1) * modInverse(r, n), n);
    if (privateKey === 0n) continue;
    const R = scalarMult(curve, k);
    if (mod(R.x, n) !== r) continue;
    if (Q) {
      const P = scalarMult(curve, privateKey);
      if (P.x !== Q.x || P.y !== Q.y) continue;
    }
    return { privateKey, k };
  }
  throw new Error('recover: no consistent key found (were these really signed with the same k?)');
}

/**
 * Encode {r, s} in DER, the format inside Bitcoin transactions (before the sighash byte):
 * 30 len 02 len(r) r 02 len(s) s, with each integer minimal and positive.
 * @param {Signature} sig
 * @returns {Uint8Array}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0066.mediawiki
 */
export function signatureToDER({ r, s }) {
  const derInt = (v) => {
    let bytes = bigintToBytes(v);
    if (bytes[0] & 0x80) bytes = concatBytes(Uint8Array.of(0), bytes); // keep it positive
    return concatBytes(Uint8Array.of(0x02, bytes.length), bytes);
  };
  const body = concatBytes(derInt(r), derInt(s));
  return concatBytes(Uint8Array.of(0x30, body.length), body);
}

/**
 * Parse a strict DER signature (BIP-66 rules) into {r, s}.
 * @param {Uint8Array} der
 * @returns {Signature}
 */
export function signatureFromDER(der) {
  const fail = (why) => {
    throw new Error('signatureFromDER: ' + why);
  };
  if (der.length < 8 || der.length > 72) fail('bad length');
  if (der[0] !== 0x30 || der[1] !== der.length - 2) fail('bad sequence header');
  let pos = 2;
  const readInt = () => {
    if (der[pos] !== 0x02) fail('expected integer');
    const len = der[pos + 1];
    if (len === 0 || pos + 2 + len > der.length) fail('bad integer length');
    const bytes = der.subarray(pos + 2, pos + 2 + len);
    if (bytes[0] & 0x80) fail('negative integer');
    if (len > 1 && bytes[0] === 0 && !(bytes[1] & 0x80)) fail('non-minimal integer');
    pos += 2 + len;
    return bytesToBigint(bytes);
  };
  const r = readInt();
  const s = readInt();
  if (pos !== der.length) fail('trailing bytes');
  return { r, s };
}

/**
 * 64-byte "compact" signature r ‖ s (32 bytes each), as used by many APIs.
 * @param {Signature} sig
 * @param {Curve} [curve=secp256k1]
 * @returns {Uint8Array}
 */
export function signatureToCompact({ r, s }, curve = secp256k1) {
  const len = Math.ceil(bitLength(curve.n) / 8);
  return concatBytes(bigintToBytes(r, len), bigintToBytes(s, len));
}
