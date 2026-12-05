import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mod, gcd, gcdSteps, egcd, modInverse, modPow, modSqrt, bitLength, isProbablePrime, nextPrime,
  sieve, factorSmall, randomBigIntBelow, randomPrime,
} from '../assets/js/lib/modmath.js';

test('mod is always non-negative', () => {
  assert.equal(mod(7, 5), 2n);
  assert.equal(mod(-1, 5), 4n);
  assert.equal(mod(-10n, 5n), 0n);
  assert.equal(mod(0, 1), 0n);
  assert.throws(() => mod(1, 0));
});

test('bitLength', () => {
  assert.equal(bitLength(0n), 0);
  assert.equal(bitLength(1n), 1);
  assert.equal(bitLength(255), 8);
  assert.equal(bitLength(256n), 9);
});

test('gcd and gcdSteps', () => {
  assert.equal(gcd(48, 18), 6n);
  assert.equal(gcd(17n, 3120n), 1n);
  assert.equal(gcd(0, 5), 5n);
  assert.equal(gcd(-12, 18), 6n);
  assert.deepEqual(gcdSteps(48, 18), [
    { a: 48n, b: 18n, q: 2n, r: 12n },
    { a: 18n, b: 12n, q: 1n, r: 6n },
    { a: 12n, b: 6n, q: 2n, r: 0n },
  ]);
  for (const step of gcdSteps(1071n, 462n)) assert.equal(step.a, step.q * step.b + step.r);
  assert.equal(gcdSteps(1071n, 462n).at(-1).b, 21n);
});

test('egcd gives Bézout coefficients', () => {
  assert.deepEqual(egcd(240, 46), { g: 2n, x: -9n, y: 47n });
  for (const [a, b] of [[17n, 3120n], [99n, 78n], [0n, 7n], [123456789n, 987654321n]]) {
    const { g, x, y } = egcd(a, b);
    assert.equal(g, gcd(a, b));
    assert.equal(a * x + b * y, g);
  }
});

test('modInverse', () => {
  assert.equal(modInverse(3, 11), 4n);
  assert.equal(modInverse(17, 3120), 2753n); // the RSA textbook example
  assert.equal(modInverse(-3, 11), 7n);
  assert.throws(() => modInverse(6, 9));
  const p = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
  const a = 0x123456789abcdefn;
  assert.equal(mod(a * modInverse(a, p), p), 1n);
});

test('modPow by square-and-multiply, with trace', () => {
  assert.equal(modPow(4, 13, 497), 445n); // Wikipedia "Modular exponentiation" example
  assert.equal(modPow(2, 0, 7), 1n);
  assert.equal(modPow(5, 3, 1), 0n);
  assert.equal(modPow(3, -1, 11), 4n);
  const trace = [];
  assert.equal(modPow(3n, 13n, 17n, trace), 12n);
  // 13 = 0b1101: four bits, multiply on the 1s.
  assert.deepEqual(trace.map((s) => s.bit), [1, 1, 0, 1]);
  assert.deepEqual(trace.map((s) => s.multiplied), [true, true, false, true]);
  assert.equal(trace.at(-1).result, 12n);
  // Fermat's little theorem on a big prime.
  const p = (1n << 127n) - 1n;
  assert.equal(modPow(123456789n, p - 1n, p), 1n);
});

test('modSqrt for p ≡ 3 (mod 4) and Tonelli-Shanks primes', () => {
  for (const p of [7n, 13n, 17n, 97n, 1009n, 65537n]) {
    for (let a = 0n; a < (p < 200n ? p : 200n); a++) {
      const r = modSqrt(a, p);
      const isSquare = a === 0n || modPow(a, (p - 1n) / 2n, p) === 1n;
      if (isSquare) assert.equal(mod(r * r, p), a, `sqrt(${a}) mod ${p}`);
      else assert.equal(r, null);
    }
  }
});

test('isProbablePrime agrees with the sieve below 10 000', () => {
  const primes = new Set(sieve(10000).map(String));
  assert.equal(primes.size, 1229); // π(10 000)
  for (let n = 0n; n <= 10000n; n++) assert.equal(isProbablePrime(n), primes.has(String(n)), `n = ${n}`);
});

test('isProbablePrime catches pseudoprimes and knows famous primes', () => {
  assert.equal(isProbablePrime(561), false); // Carmichael number
  assert.equal(isProbablePrime(2047), false); // strong pseudoprime to base 2
  assert.equal(isProbablePrime(3215031751n), false); // strong pseudoprime to bases 2, 3, 5, 7
  assert.equal(isProbablePrime(3825123056546413051n), false); // strong pseudoprime to bases 2…23
  assert.equal(isProbablePrime((1n << 61n) - 1n), true); // Mersenne primes
  assert.equal(isProbablePrime((1n << 89n) - 1n), true);
  assert.equal(isProbablePrime((1n << 127n) - 1n), true);
  assert.equal(isProbablePrime((1n << 127n) + 1n), false);
  // secp256k1's field prime and group order are prime.
  assert.equal(isProbablePrime(0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn), true);
  assert.equal(isProbablePrime(0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n), true);
  assert.equal(isProbablePrime((1n << 256n) - 1n), false);
  // A semiprime of two large primes.
  assert.equal(isProbablePrime(((1n << 89n) - 1n) * ((1n << 61n) - 1n)), false);
});

test('nextPrime', () => {
  assert.equal(nextPrime(0), 2n);
  assert.equal(nextPrime(2), 3n);
  assert.equal(nextPrime(13), 17n);
  assert.equal(nextPrime(100), 101n);
  assert.equal(nextPrime(1n << 64n), (1n << 64n) + 13n);
});

test('sieve', () => {
  assert.deepEqual(sieve(1), []);
  assert.deepEqual(sieve(30), [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n]);
  assert.equal(sieve(100).length, 25);
});

test('factorSmall', () => {
  assert.deepEqual(factorSmall(1), []);
  assert.deepEqual(factorSmall(60), [2n, 2n, 3n, 5n]);
  assert.deepEqual(factorSmall(3233), [53n, 61n]);
  assert.deepEqual(factorSmall(97), [97n]);
  assert.deepEqual(factorSmall(3825123056546413051n), [149491n, 747451n, 34233211n]);
  const f = factorSmall(2n ** 10n * 3n ** 5n * 1000003n);
  assert.equal(f.reduce((a, b) => a * b, 1n), 2n ** 10n * 3n ** 5n * 1000003n);
});

test('randomBigIntBelow stays in range and covers it', () => {
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const r = randomBigIntBelow(10n);
    assert.ok(r >= 0n && r < 10n);
    seen.add(r);
  }
  assert.equal(seen.size, 10);
  assert.equal(randomBigIntBelow(1n), 0n);
  const big = 1n << 300n;
  assert.ok(randomBigIntBelow(big) < big);
});

test('randomPrime has the requested size and is prime', () => {
  for (const bits of [2, 3, 8, 16, 32, 64, 128]) {
    const p = randomPrime(bits);
    assert.equal(bitLength(p), bits);
    assert.ok(isProbablePrime(p));
  }
});
