import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hexToBytes, bytesToHex, utf8ToBytes, bytesToUtf8, concatBytes, equalBytes,
  bigintToBytes, bytesToBigint, randomBytes,
} from '../assets/js/lib/bytes.js';

test('hexToBytes / bytesToHex round trip', () => {
  assert.deepEqual(hexToBytes('00ff10Ab'), Uint8Array.of(0x00, 0xff, 0x10, 0xab));
  assert.deepEqual(hexToBytes('0xdead'), Uint8Array.of(0xde, 0xad));
  assert.deepEqual(hexToBytes(''), new Uint8Array(0));
  assert.equal(bytesToHex(Uint8Array.of(0, 1, 254, 255)), '0001feff');
  const r = randomBytes(100);
  assert.deepEqual(hexToBytes(bytesToHex(r)), r);
});

test('hexToBytes rejects bad input', () => {
  assert.throws(() => hexToBytes('abc'));
  assert.throws(() => hexToBytes('zz'));
  assert.throws(() => hexToBytes(12));
});

test('utf8ToBytes encodes UTF-8', () => {
  assert.equal(bytesToHex(utf8ToBytes('abc')), '616263');
  assert.equal(bytesToHex(utf8ToBytes('₿')), 'e282bf');
  assert.equal(bytesToUtf8(utf8ToBytes('héllo ₿')), 'héllo ₿');
});

test('concatBytes and equalBytes', () => {
  const c = concatBytes(Uint8Array.of(1, 2), new Uint8Array(0), Uint8Array.of(3));
  assert.deepEqual(c, Uint8Array.of(1, 2, 3));
  assert.deepEqual(concatBytes(), new Uint8Array(0));
  assert.ok(equalBytes(c, Uint8Array.of(1, 2, 3)));
  assert.ok(!equalBytes(c, Uint8Array.of(1, 2, 4)));
  assert.ok(!equalBytes(c, Uint8Array.of(1, 2)));
});

test('bigintToBytes / bytesToBigint', () => {
  assert.deepEqual(bigintToBytes(0n), Uint8Array.of(0));
  assert.deepEqual(bigintToBytes(256n), Uint8Array.of(1, 0));
  assert.deepEqual(bigintToBytes(1n, 4), Uint8Array.of(0, 0, 0, 1));
  assert.deepEqual(bigintToBytes(255, 1), Uint8Array.of(255));
  assert.throws(() => bigintToBytes(256n, 1));
  assert.throws(() => bigintToBytes(-1n));
  assert.equal(bytesToBigint(Uint8Array.of(1, 0)), 256n);
  assert.equal(bytesToBigint(new Uint8Array(0)), 0n);
  const n = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  assert.equal(bytesToBigint(bigintToBytes(n, 32)), n);
});

test('randomBytes gives the requested length and varies', () => {
  assert.equal(randomBytes(0).length, 0);
  assert.equal(randomBytes(70000).length, 70000);
  assert.ok(!equalBytes(randomBytes(32), randomBytes(32)));
});
