import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../assets/js/lib/lamport.js';
import { sha256 } from '../assets/js/lib/hash.js';
import { bytesToHex, utf8ToBytes } from '../assets/js/lib/bytes.js';

const msgA = utf8ToBytes('Pay Alice 1 BTC');
const msgB = utf8ToBytes('Pay Bob 2 BTC');

test('messageHashBits reads SHA-256 most significant bit first', () => {
  const bits = L.messageHashBits(utf8ToBytes('abc'));
  // SHA-256("abc") starts with 0xba = 1011 1010
  assert.deepEqual(bits.slice(0, 8), [1, 0, 1, 1, 1, 0, 1, 0]);
  assert.equal(bits.length, 256);
});

test('seededByteSource is deterministic', () => {
  const a = L.seededByteSource('seed');
  const b = L.seededByteSource('seed');
  assert.equal(bytesToHex(a(40)), bytesToHex(b(40)));
  assert.notEqual(bytesToHex(a(32)), bytesToHex(L.seededByteSource('other')(32)));
});

test('Lamport sign/verify round trip; tampered message or signature fails', () => {
  const { sk, pk } = L.lamportKeygen(L.seededByteSource('lamport-1'));
  assert.equal(sk.length, 256);
  assert.equal(bytesToHex(pk[0][0]), bytesToHex(sha256(sk[0][0])));
  const sig = L.lamportSign(msgA, sk);
  assert.equal(L.lamportVerify(msgA, sig, pk), true);
  assert.equal(L.lamportVerify(utf8ToBytes('Pay Alice 9 BTC'), sig, pk), false);
  const broken = [...sig];
  broken[17] = new Uint8Array(32);
  assert.equal(L.lamportVerify(msgA, broken, pk), false);
  assert.equal(L.lamportVerify(msgA, sig.slice(1), pk), false);
});

test('lamportKeygen uses the platform CSPRNG by default', () => {
  const { sk, pk } = L.lamportKeygen();
  assert.equal(L.lamportVerify(msgB, L.lamportSign(msgB, sk), pk), true);
});

test('Lamport sizes', () => {
  assert.deepEqual(L.lamportSizes(), {
    privateKeyBytes: 16384,
    publicKeyBytes: 16384,
    signatureBytes: 8192,
    publicKeyHashBytes: 32,
  });
  const { pk } = L.lamportKeygen(L.seededByteSource('size'));
  assert.equal(L.lamportPublicKeyHash(pk).length, 32);
});

test('two signatures with one key reveal the secrets where the hashes differ', () => {
  const { sk, pk } = L.lamportKeygen(L.seededByteSource('reuse'));
  const sigA = L.lamportSign(msgA, sk);
  const sigB = L.lamportSign(msgB, sk);
  const leak = L.lamportForgeFromTwoSignatures(msgA, sigA, msgB, sigB);

  const bitsA = L.messageHashBits(msgA);
  const bitsB = L.messageHashBits(msgB);
  const differing = bitsA.filter((bit, i) => bit !== bitsB[i]).length;
  assert.equal(leak.freeBits, differing);
  assert.equal(leak.fixedBits, 256 - differing);
  assert.equal(leak.revealedCount, 256 + differing);
  assert.equal(leak.fixedPositions.length, leak.fixedBits);
  assert.ok(leak.freeBits > 90 && leak.freeBits < 166, `freeBits = ${leak.freeBits}`);
  assert.equal(leak.expectedTries, 2 ** leak.fixedBits);

  // Every revealed secret is genuine.
  leak.revealed.forEach(([zero, one], i) => {
    if (zero) assert.equal(bytesToHex(sha256(zero)), bytesToHex(pk[i][0]));
    if (one) assert.equal(bytesToHex(sha256(one)), bytesToHex(pk[i][1]));
  });
  // The attacker can re-sign the known messages, but not an arbitrary new one.
  assert.equal(L.lamportVerify(msgA, leak.sign(msgA), pk), true);
  assert.equal(leak.sign(utf8ToBytes('Pay Mallory 100 BTC')), null);
});

test('after enough key reuse, a brute-force forgery of a new message verifies', () => {
  const { sk, pk } = L.lamportKeygen(L.seededByteSource('heavy-reuse'));
  const signed = Array.from({ length: 10 }, (_, i) => {
    const msg = utf8ToBytes(`invoice #${i}`);
    return { msg, sig: L.lamportSign(msg, sk) };
  });
  const leak = L.lamportForgeFromSignatures(signed);
  assert.ok(leak.fixedBits < 10, `fixedBits = ${leak.fixedBits}`);
  const forgery = L.lamportFindForgery(leak, (i) => utf8ToBytes(`Pay Mallory 100 BTC, nonce ${i}`));
  assert.ok(forgery, 'expected to find a forgeable message');
  assert.equal(L.lamportVerify(forgery.msg, forgery.sig, pk), true);
  assert.ok(signed.every(({ msg }) => bytesToHex(msg) !== bytesToHex(forgery.msg)));
});

test('Winternitz parameters match RFC 8391 for w = 4 and w = 16', () => {
  const p16 = L.winternitzParams(16);
  assert.equal(p16.len1, 64);
  assert.equal(p16.len2, 3);
  assert.equal(p16.len, 67);
  assert.equal(p16.signatureBytes, 67 * 32);
  const p4 = L.winternitzParams(4);
  assert.equal(p4.len1, 128);
  assert.equal(p4.len2, 5);
  assert.equal(L.winternitzParams(256).len, 34);
  assert.throws(() => L.winternitzParams(10), RangeError);
});

test('winternitzDigits: checksum makes the digit total constant', () => {
  for (const w of [4, 16]) {
    const digits = L.winternitzDigits(msgA, w);
    const { len1, len } = L.winternitzParams(w);
    assert.equal(digits.length, len);
    assert.ok(digits.every((d) => d >= 0 && d < w));
    const msgSum = digits.slice(0, len1).reduce((a, b) => a + b, 0);
    const checksum = digits.slice(len1).reduce((acc, d) => acc * w + d, 0);
    assert.equal(msgSum + checksum, len1 * (w - 1));
  }
});

test('Winternitz sign/verify round trip for several w; tampering fails', () => {
  for (const w of [4, 16, 256]) {
    const { sk, pk } = L.winternitzKeygen({ w, rng: L.seededByteSource(`wots-${w}`) });
    const sig = L.winternitzSign(msgA, sk);
    assert.equal(sig.length, L.winternitzParams(w).len);
    assert.equal(L.winternitzVerify(msgA, sig, pk), true, `w = ${w}`);
    assert.equal(L.winternitzVerify(msgB, sig, pk), false, `w = ${w}`);
  }
});

test('Winternitz: pushing a chain forward breaks the checksum', () => {
  const { sk, pk } = L.winternitzKeygen({ w: 16, rng: L.seededByteSource('wots-forge') });
  const sig = L.winternitzSign(msgA, sk);
  // Anyone can hash piece 0 once more (raising digit 0 by one), but the result no longer
  // matches any message: the checksum digits would have to go down, which needs a preimage.
  const pushed = [L.hashChain(sig[0], 1), ...sig.slice(1)];
  assert.equal(L.winternitzVerify(msgA, pushed, pk), false);
});
