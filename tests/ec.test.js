import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import {
  makeCurve, secp256k1, toyCurve, isOnCurve, pointEquals, pointAdd, pointDouble, pointNeg,
  scalarMult, enumeratePoints, pointOrder, encodePoint, decodePoint, realCurveY,
} from '../assets/js/lib/ec.js';
import { bytesToHex, bigintToBytes } from '../assets/js/lib/bytes.js';
import { randomBigIntBelow, isProbablePrime } from '../assets/js/lib/modmath.js';

test('secp256k1 parameters: G is on the curve and n·G = ∞', () => {
  const { p, n, G } = secp256k1;
  assert.equal(p, 2n ** 256n - 2n ** 32n - 977n);
  assert.ok(isOnCurve(secp256k1, G));
  assert.ok(isProbablePrime(n));
  assert.equal(scalarMult(secp256k1, n), null);
  assert.deepEqual(scalarMult(secp256k1, n - 1n), pointNeg(secp256k1, G));
  assert.deepEqual(scalarMult(secp256k1, n + 1n), G);
  assert.deepEqual(scalarMult(secp256k1, 1n), G); // private key 1 → G
});

test('secp256k1 scalar multiplication matches node:crypto ECDH', () => {
  const ks = [1n, 2n, 3n, 7n, 255n, secp256k1.n - 1n];
  for (let i = 0; i < 8; i++) ks.push(1n + randomBigIntBelow(secp256k1.n - 1n));
  for (const k of ks) {
    const ecdh = createECDH('secp256k1');
    ecdh.setPrivateKey(bigintToBytes(k, 32));
    const expected = ecdh.getPublicKey('hex', 'uncompressed');
    const P = scalarMult(secp256k1, k);
    assert.ok(isOnCurve(secp256k1, P));
    assert.equal(bytesToHex(encodePoint(secp256k1, P, false)), expected, `k = ${k}`);
    assert.equal(bytesToHex(encodePoint(secp256k1, P, true)), ecdh.getPublicKey('hex', 'compressed'));
  }
});

test('group law on secp256k1: doubling, addition, negation', () => {
  const G = secp256k1.G;
  const G2 = pointDouble(secp256k1, G);
  assert.deepEqual(pointAdd(secp256k1, G, G), G2);
  assert.deepEqual(scalarMult(secp256k1, 2n), G2);
  assert.deepEqual(pointAdd(secp256k1, G2, G), scalarMult(secp256k1, 3n));
  assert.equal(pointAdd(secp256k1, G, pointNeg(secp256k1, G)), null);
  assert.deepEqual(pointAdd(secp256k1, null, G), G);
  assert.deepEqual(pointAdd(secp256k1, G, null), G);
  assert.equal(pointDouble(secp256k1, null), null);
  assert.equal(pointNeg(secp256k1, null), null);
  assert.deepEqual(scalarMult(secp256k1, -5n), pointNeg(secp256k1, scalarMult(secp256k1, 5n)));
  assert.equal(scalarMult(secp256k1, 0n), null);
  // (a + b)·G = a·G + b·G
  const a = randomBigIntBelow(secp256k1.n);
  const b = randomBigIntBelow(secp256k1.n);
  assert.deepEqual(scalarMult(secp256k1, a + b), pointAdd(secp256k1, scalarMult(secp256k1, a), scalarMult(secp256k1, b)));
});

test('scalarMult trace follows double-and-add', () => {
  const trace = [];
  const P = scalarMult(toyCurve, 13n, toyCurve.G, trace);
  assert.deepEqual(trace.map((s) => s.bit), [1, 1, 0, 1]); // 13 = 0b1101
  assert.deepEqual(trace.at(-1).result, P);
  let Q = null;
  for (let i = 0; i < 13; i++) Q = pointAdd(toyCurve, Q, toyCurve.G);
  assert.deepEqual(P, Q);
});

test('toy curve y² = x³ + 7 over F_97: every point is on the curve, 79 points, n·G = ∞', () => {
  const points = enumeratePoints(toyCurve);
  assert.equal(points.length + 1, 79); // + the point at infinity
  assert.equal(toyCurve.n * toyCurve.h, 79n);
  for (const P of points) assert.ok(isOnCurve(toyCurve, P), `(${P.x}, ${P.y})`);
  assert.ok(points.some((P) => pointEquals(P, toyCurve.G)));
  assert.equal(scalarMult(toyCurve, toyCurve.n), null);
  assert.equal(pointOrder(toyCurve, toyCurve.G), 79n);
  // 79 is prime, so every finite point has order 79.
  for (const P of points) assert.equal(scalarMult(toyCurve, 79n, P), null);
  // G generates everything: the multiples 1·G … 78·G are exactly the 78 points.
  const multiples = new Set();
  for (let k = 1n; k < 79n; k++) {
    const P = scalarMult(toyCurve, k);
    multiples.add(`${P.x},${P.y}`);
  }
  assert.equal(multiples.size, 78);
  for (const P of points) assert.ok(multiples.has(`${P.x},${P.y}`));
});

test('group law on a small curve with a ≠ 0 (y² = x³ + 2x + 3 over F_97)', () => {
  const curve = makeCurve({ p: 97, a: 2, b: 3 });
  const points = enumeratePoints(curve);
  const N = BigInt(points.length + 1);
  // Hasse: |N − (p + 1)| ≤ 2√p
  assert.ok(Math.abs(Number(N) - 98) <= 2 * Math.sqrt(97));
  const sample = points.slice(0, 12);
  for (const P of sample) {
    assert.equal(N % pointOrder(curve, P), 0n); // Lagrange: order divides group size
    for (const Q of sample) {
      const R = pointAdd(curve, P, Q);
      assert.ok(isOnCurve(curve, R));
      assert.deepEqual(R, pointAdd(curve, Q, P));
      for (const S of sample.slice(0, 4)) {
        assert.deepEqual(pointAdd(curve, pointAdd(curve, P, Q), S), pointAdd(curve, P, pointAdd(curve, Q, S)));
      }
    }
  }
  assert.ok(!isOnCurve(curve, { x: 0n, y: 0n }));
  assert.ok(isOnCurve(curve, null));
});

test('SEC 1 point encoding round trips', () => {
  for (const curve of [secp256k1, toyCurve]) {
    for (let i = 0; i < 5; i++) {
      const P = scalarMult(curve, 1n + randomBigIntBelow(curve.n - 1n));
      assert.deepEqual(decodePoint(curve, encodePoint(curve, P, true)), P);
      assert.deepEqual(decodePoint(curve, encodePoint(curve, P, false)), P);
    }
  }
  assert.equal(
    bytesToHex(encodePoint(secp256k1, secp256k1.G)),
    '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
  );
  assert.throws(() => decodePoint(secp256k1, Uint8Array.of(0x05, 1, 2)));
  assert.throws(() => encodePoint(secp256k1, null));
  const bad = encodePoint(secp256k1, secp256k1.G, false);
  bad[64] ^= 1;
  assert.throws(() => decodePoint(secp256k1, bad));
});

test('realCurveY for plotting', () => {
  assert.equal(realCurveY(0, 0, 7), Math.sqrt(7));
  assert.equal(realCurveY(1, 0, 7), Math.sqrt(8));
  assert.equal(realCurveY(-2, 0, 7), null); // -8 + 7 < 0
  assert.equal(realCurveY(-1, -1, 1), 1);
});
