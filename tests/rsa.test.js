import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rsaKeygen, rsaEncrypt, rsaDecrypt, rsaSign, rsaVerify } from '../assets/js/lib/rsa.js';
import { gcd, bitLength, isProbablePrime, randomBigIntBelow } from '../assets/js/lib/modmath.js';

// The classic example: https://en.wikipedia.org/wiki/RSA_(cryptosystem)#Example
test('textbook example p = 61, q = 53, e = 17', () => {
  const key = rsaKeygen({ p: 61, q: 53, e: 17 });
  assert.deepEqual(key, { n: 3233n, e: 17n, d: 2753n, p: 61n, q: 53n, phi: 3120n });
  assert.equal(rsaEncrypt(65n, key), 2790n);
  assert.equal(rsaDecrypt(2790n, key), 65n);
  const s = rsaSign(65n, key);
  assert.ok(rsaVerify(65n, s, key));
  assert.ok(!rsaVerify(66n, s, key));
});

test('keygen rejects bad parameters', () => {
  assert.throws(() => rsaKeygen({ p: 61, q: 61, e: 17 }));
  assert.throws(() => rsaKeygen({ p: 60, q: 53, e: 17 }));
  assert.throws(() => rsaKeygen({ p: 61, q: 53, e: 3 * 13 })); // gcd(39, 3120) = 3·13
  assert.throws(() => rsaKeygen({ p: 61 }));
  assert.throws(() => rsaKeygen({}));
});

test('keygen picks a usable e when 65537 does not fit', () => {
  const key = rsaKeygen({ p: 11, q: 13 });
  assert.equal(gcd(key.e, key.phi), 1n);
  assert.equal((key.e * key.d) % key.phi, 1n);
});

test('messages outside [0, n) are rejected', () => {
  const key = rsaKeygen({ p: 61, q: 53, e: 17 });
  assert.throws(() => rsaEncrypt(3233n, key));
  assert.throws(() => rsaEncrypt(-1n, key));
  assert.equal(rsaVerify(3233n, 0n, key), false);
});

test('random keys: decrypt(encrypt(m)) = m and signatures verify', () => {
  for (const bits of [16, 32, 64, 128, 256]) {
    const key = rsaKeygen({ bits });
    assert.ok(isProbablePrime(key.p) && isProbablePrime(key.q));
    assert.equal(key.n, key.p * key.q);
    assert.ok(bitLength(key.n) >= bits - 1 && bitLength(key.n) <= bits);
    assert.equal((key.e * key.d) % key.phi, 1n);
    if (bits >= 64) assert.equal(key.e, 65537n);
    for (let i = 0; i < 10; i++) {
      const m = randomBigIntBelow(key.n);
      assert.equal(rsaDecrypt(rsaEncrypt(m, key), key), m);
      assert.ok(rsaVerify(m, rsaSign(m, key), key));
    }
  }
});

test('textbook RSA is multiplicatively malleable (why real RSA needs padding)', () => {
  const key = rsaKeygen({ p: 61, q: 53, e: 17 });
  const c1 = rsaEncrypt(5n, key);
  const c2 = rsaEncrypt(7n, key);
  assert.equal(rsaDecrypt((c1 * c2) % key.n, key), 35n);
});
