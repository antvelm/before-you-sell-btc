/**
 * ec.js: elliptic curves y² = x³ + a·x + b over the integers mod a prime p
 * ("short Weierstrass form"), with Bitcoin's curve secp256k1 and a tiny toy curve.
 *
 * Points are plain objects `{ x, y }` with BigInt coordinates. The point at infinity
 * (the group's "zero": P + ∞ = P) is represented by `null`.
 *
 * The group law, in words: draw the line through P and Q, find the third point where it
 * meets the curve, and reflect it across the x-axis. Over F_p the "line" is algebra only,
 * but the formulas are the same as over the real numbers.
 *
 * Specs:
 * - SEC 1 v2 (formulas, point encoding)   https://www.secg.org/sec1-v2.pdf
 * - SEC 2 v2 (secp256k1 parameters, §2.4.1) https://www.secg.org/sec2-v2.pdf
 *
 * Teaching code: affine coordinates, not constant-time, not fast.
 */

import { mod, modInverse, modSqrt, bitLength } from './modmath.js';
import { bigintToBytes, bytesToBigint } from './bytes.js';

/**
 * @typedef {{x: bigint, y: bigint} | null} Point  null is the point at infinity
 * @typedef {object} Curve
 * @property {string} name
 * @property {bigint} p  field prime
 * @property {bigint} a  curve coefficient a
 * @property {bigint} b  curve coefficient b
 * @property {{x: bigint, y: bigint}} G  generator (base point)
 * @property {bigint} n  order of G: n·G = ∞
 * @property {bigint} h  cofactor: (number of points on the curve) / n
 */

/**
 * Build a curve object. Numbers are converted to BigInt.
 * @param {{name?: string, p: bigint|number, a: bigint|number, b: bigint|number,
 *          G?: {x: bigint|number, y: bigint|number}, n?: bigint|number, h?: bigint|number}} params
 * @returns {Curve}
 */
export function makeCurve({ name = 'custom', p, a, b, G, n, h = 1n }) {
  const curve = {
    name,
    p: BigInt(p),
    a: BigInt(a),
    b: BigInt(b),
    G: G ? { x: BigInt(G.x), y: BigInt(G.y) } : null,
    n: n === undefined ? null : BigInt(n),
    h: BigInt(h),
  };
  return Object.freeze(curve);
}

/**
 * secp256k1, Bitcoin's curve: y² = x³ + 7 over the prime p = 2²⁵⁶ − 2³² − 977.
 * @see https://www.secg.org/sec2-v2.pdf (§2.4.1)
 */
export const secp256k1 = makeCurve({
  name: 'secp256k1',
  p: 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn,
  a: 0n,
  b: 7n,
  G: {
    x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
    y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n,
  },
  n: 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n,
  h: 1n,
});

/**
 * A toy curve with the same equation as Bitcoin's, y² = x³ + 7, but over F_97 so every
 * point can be listed and drawn. It has 79 points (78 plus ∞). 79 is prime, so every
 * point except ∞ generates the whole group; we use G = (1, 28).
 */
export const toyCurve = makeCurve({
  name: 'toy y² = x³ + 7 over F_97',
  p: 97n,
  a: 0n,
  b: 7n,
  G: { x: 1n, y: 28n },
  n: 79n,
  h: 1n,
});

/**
 * Does P satisfy the curve equation y² = x³ + a·x + b (mod p)? ∞ (null) counts as on the curve.
 * @param {Curve} curve
 * @param {Point} P
 * @returns {boolean}
 */
export function isOnCurve(curve, P) {
  if (P === null) return true;
  const { p, a, b } = curve;
  const { x, y } = P;
  if (x < 0n || x >= p || y < 0n || y >= p) return false;
  return mod(y * y - (x * x * x + a * x + b), p) === 0n;
}

/**
 * Are two points the same (both ∞, or equal coordinates)?
 * @param {Point} P
 * @param {Point} Q
 * @returns {boolean}
 */
export function pointEquals(P, Q) {
  if (P === null || Q === null) return P === Q;
  return P.x === Q.x && P.y === Q.y;
}

/**
 * −P: the reflection (x, −y). Adding P and −P gives ∞.
 * @param {Curve} curve
 * @param {Point} P
 * @returns {Point}
 */
export function pointNeg(curve, P) {
  if (P === null) return null;
  return { x: P.x, y: mod(-P.y, curve.p) };
}

/**
 * P + P, using the tangent line at P: slope λ = (3x² + a) / (2y).
 * @param {Curve} curve
 * @param {Point} P
 * @returns {Point}
 * @see https://www.secg.org/sec1-v2.pdf (§2.2.1, rule 5)
 */
export function pointDouble(curve, P) {
  if (P === null) return null;
  const { p, a } = curve;
  if (P.y === 0n) return null; // vertical tangent
  const lambda = mod((3n * P.x * P.x + a) * modInverse(2n * P.y, p), p);
  const x = mod(lambda * lambda - 2n * P.x, p);
  const y = mod(lambda * (P.x - x) - P.y, p);
  return { x, y };
}

/**
 * P + Q, using the chord through P and Q: slope λ = (y₂ − y₁) / (x₂ − x₁).
 * Handles every special case: ∞, P = Q (doubling) and P = −Q (result ∞).
 * @param {Curve} curve
 * @param {Point} P
 * @param {Point} Q
 * @returns {Point}
 * @see https://www.secg.org/sec1-v2.pdf (§2.2.1)
 */
export function pointAdd(curve, P, Q) {
  if (P === null) return Q;
  if (Q === null) return P;
  const { p } = curve;
  if (P.x === Q.x) {
    if (P.y === Q.y) return pointDouble(curve, P);
    return null; // P + (−P) = ∞: the line is vertical
  }
  const lambda = mod((Q.y - P.y) * modInverse(Q.x - P.x, p), p);
  const x = mod(lambda * lambda - P.x - Q.x, p);
  const y = mod(lambda * (P.x - x) - P.y, p);
  return { x, y };
}

/**
 * k·P = P + P + … + P (k times), by left-to-right double-and-add: for each bit of k from
 * the top, double the running total, and add P when the bit is 1. About log2(k) steps.
 *
 * Negative k computes |k|·(−P). k is *not* reduced mod n, so n·G really returns ∞.
 *
 * Pass an array as `trace` to receive one entry per bit of k:
 * `{ bit, doubled, added, result }` (`doubled` is the point after doubling,
 * `result` after the optional addition).
 *
 * @param {Curve} curve
 * @param {bigint|number} k
 * @param {Point} [P=curve.G]
 * @param {Array<{bit: number, doubled: Point, added: boolean, result: Point}>} [trace]
 * @returns {Point}
 * @see https://en.wikipedia.org/wiki/Elliptic_curve_point_multiplication#Double-and-add
 */
export function scalarMult(curve, k, P = curve.G, trace) {
  k = BigInt(k);
  if (k < 0n) {
    k = -k;
    P = pointNeg(curve, P);
  }
  let result = null;
  if (k === 0n || P === null) return null;
  for (const ch of k.toString(2)) {
    const bit = ch === '1' ? 1 : 0;
    result = pointDouble(curve, result);
    const doubled = result;
    if (bit) result = pointAdd(curve, result, P);
    if (trace) trace.push({ bit, doubled, added: bit === 1, result });
  }
  return result;
}

/**
 * Every point on a small curve, sorted by x then y (∞ not included).
 * Brute force over all x, so only for small p (refuses p > 100 000).
 * @param {Curve} curve
 * @returns {{x: bigint, y: bigint}[]}
 */
export function enumeratePoints(curve) {
  const { p, a, b } = curve;
  if (p > 100000n) throw new RangeError('enumeratePoints: p is too large to list every point');
  const points = [];
  for (let x = 0n; x < p; x++) {
    const rhs = mod(x * x * x + a * x + b, p);
    const y = modSqrt(rhs, p);
    if (y === null) continue;
    if (y === 0n) points.push({ x, y });
    else {
      const other = p - y;
      points.push({ x, y: y < other ? y : other }, { x, y: y < other ? other : y });
    }
  }
  return points;
}

/**
 * The order of P: the smallest k ≥ 1 with k·P = ∞. Found by adding P to itself, so only
 * for small curves (gives up after `limit` additions).
 * @param {Curve} curve
 * @param {Point} P
 * @param {bigint|number} [limit=1_000_000n]
 * @returns {bigint}
 */
export function pointOrder(curve, P, limit = 1_000_000n) {
  limit = BigInt(limit);
  let k = 1n;
  let Q = P;
  while (Q !== null) {
    Q = pointAdd(curve, Q, P);
    k += 1n;
    if (k > limit) throw new RangeError('pointOrder: order exceeds limit; curve too large');
  }
  return k;
}

/**
 * Number of bytes needed for one coordinate (32 for secp256k1, 1 for the toy curve).
 * @param {Curve} curve
 * @returns {number}
 */
export function coordinateBytes(curve) {
  return Math.ceil(bitLength(curve.p) / 8);
}

/**
 * Serialise a point the SEC 1 way (§2.3.3):
 * compressed   = 02 or 03 (y even / odd) ‖ x
 * uncompressed = 04 ‖ x ‖ y
 * @param {Curve} curve
 * @param {{x: bigint, y: bigint}} P
 * @param {boolean} [compressed=true]
 * @returns {Uint8Array}
 * @see https://www.secg.org/sec1-v2.pdf (§2.3.3)
 */
export function encodePoint(curve, P, compressed = true) {
  if (P === null) throw new Error('encodePoint: cannot encode the point at infinity');
  const len = coordinateBytes(curve);
  if (compressed) {
    const out = new Uint8Array(1 + len);
    out[0] = P.y % 2n === 0n ? 0x02 : 0x03;
    out.set(bigintToBytes(P.x, len), 1);
    return out;
  }
  const out = new Uint8Array(1 + 2 * len);
  out[0] = 0x04;
  out.set(bigintToBytes(P.x, len), 1);
  out.set(bigintToBytes(P.y, len), 1 + len);
  return out;
}

/**
 * Parse a SEC 1 encoded point (compressed or uncompressed) and check it lies on the curve.
 * For compressed points, y is recovered as a square root of x³ + a·x + b.
 * @param {Curve} curve
 * @param {Uint8Array} bytes
 * @returns {{x: bigint, y: bigint}}
 * @see https://www.secg.org/sec1-v2.pdf (§2.3.4)
 */
export function decodePoint(curve, bytes) {
  const len = coordinateBytes(curve);
  const { p, a, b } = curve;
  const prefix = bytes[0];
  let P;
  if ((prefix === 0x02 || prefix === 0x03) && bytes.length === 1 + len) {
    const x = bytesToBigint(bytes.subarray(1));
    if (x >= p) throw new Error('decodePoint: x is not a field element');
    let y = modSqrt(x * x * x + a * x + b, p);
    if (y === null) throw new Error('decodePoint: no point on the curve has this x');
    if (Number(y & 1n) !== (prefix & 1)) y = mod(-y, p);
    P = { x, y };
  } else if (prefix === 0x04 && bytes.length === 1 + 2 * len) {
    P = { x: bytesToBigint(bytes.subarray(1, 1 + len)), y: bytesToBigint(bytes.subarray(1 + len)) };
  } else {
    throw new Error('decodePoint: unrecognised point encoding');
  }
  if (!isOnCurve(curve, P)) throw new Error('decodePoint: point is not on the curve');
  return P;
}

/**
 * The upper half (y ≥ 0) of the real-number curve y² = x³ + a·x + b, for plotting the
 * smooth picture. Returns null where x³ + a·x + b < 0 (no real point there); the lower
 * half is −y.
 * @param {number} x
 * @param {number} a
 * @param {number} b
 * @returns {number|null}
 */
export function realCurveY(x, a, b) {
  const rhs = x * x * x + a * x + b;
  if (rhs < 0) return null;
  return Math.sqrt(rhs);
}
