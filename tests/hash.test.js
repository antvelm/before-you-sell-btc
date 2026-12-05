import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import {
  sha256, sha256Trace, sha256d, ripemd160, hash160, hmacSha256, taggedHash,
} from '../assets/js/lib/hash.js';
import { bytesToHex, hexToBytes, utf8ToBytes, randomBytes, concatBytes } from '../assets/js/lib/bytes.js';

const hex = (b) => bytesToHex(b);
const nodeHash = (alg, b) => createHash(alg).update(b).digest('hex');

// NIST FIPS 180 examples: https://csrc.nist.gov/projects/cryptographic-standards-and-guidelines/example-values
test('SHA-256: NIST examples', () => {
  assert.equal(hex(sha256(utf8ToBytes(''))), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(hex(sha256(utf8ToBytes('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(
    hex(sha256(utf8ToBytes('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))),
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
  );
  assert.equal(
    hex(sha256(utf8ToBytes('a'.repeat(1_000_000)))),
    'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
  );
});

test('SHA-256: random inputs match node:crypto, including every padding boundary', () => {
  for (let len = 0; len <= 200; len++) {
    const msg = randomBytes(len);
    assert.equal(hex(sha256(msg)), nodeHash('sha256', msg), `length ${len}`);
  }
  for (let i = 0; i < 20; i++) {
    const msg = randomBytes(1 + Math.floor(Math.random() * 5000));
    assert.equal(hex(sha256(msg)), nodeHash('sha256', msg));
  }
});

test('sha256Trace exposes 64 rounds per block and the same digest', () => {
  const t = sha256Trace(utf8ToBytes('abc'));
  assert.equal(hex(t.digest), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(t.padded.length, 64);
  assert.equal(t.blocks.length, 1);
  const [block] = t.blocks;
  assert.equal(block.rounds.length, 64);
  assert.equal(block.schedule.length, 64);
  assert.equal(block.before[0], 0x6a09e667);
  // FIPS 180-2 Appendix B.1 lists the working variables for "abc": after round t = 0,
  // a = 5d6aebcd and e = fa2a4622; after round 63, a = 506e3058.
  assert.equal(block.rounds[0].state[0], 0x5d6aebcd);
  assert.equal(block.rounds[0].state[4], 0xfa2a4622);
  assert.equal(block.rounds[63].state[0], 0x506e3058);
  // Final hash = initial value + state after round 63, word by word.
  block.after.forEach((w, i) => assert.equal(w, (block.before[i] + block.rounds[63].state[i]) >>> 0));

  const two = sha256Trace(utf8ToBytes('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'));
  assert.equal(two.blocks.length, 2);
  assert.deepEqual(two.blocks[1].before, two.blocks[0].after);
  assert.equal(hex(two.digest), '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
});

test('sha256d is SHA-256 twice (Bitcoin genesis block header hash)', () => {
  const header = hexToBytes(
    '01000000' + '00'.repeat(32) +
    '3ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a' +
    '29ab5f49' + 'ffff001d' + '1dac2b7c',
  );
  // Block hashes are displayed byte-reversed.
  assert.equal(
    hex(sha256d(header).reverse()),
    '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f',
  );
});

// https://homes.esat.kuleuven.be/~bosselae/ripemd160.html
test('RIPEMD-160: Bosselaers test vectors', () => {
  const vectors = [
    ['', '9c1185a5c5e9fc54612808977ee8f548b2258d31'],
    ['a', '0bdc9d2d256b3ee9daae347be6f4dc835a467ffe'],
    ['abc', '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc'],
    ['message digest', '5d0689ef49d2fae572b881b123a85ffa21595f36'],
    ['abcdefghijklmnopqrstuvwxyz', 'f71c27109c692c1b56bbdceb5b9d2865b3708dbc'],
    ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '12a053384a9c0c88e405a06c27dcf49ada62eb2b'],
    ['ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', 'b0e20b6e3116640286ed3a87a5713079b21f5189'],
    ['1234567890'.repeat(8), '9b752e45573d4b39f4dbd3323cab82bf63326bfb'],
    ['a'.repeat(1_000_000), '52783243c1697bdbe16d37f97f68f08325dc1528'],
  ];
  for (const [msg, digest] of vectors) assert.equal(hex(ripemd160(utf8ToBytes(msg))), digest, JSON.stringify(msg.slice(0, 20)));
});

test('RIPEMD-160 and HASH160: random inputs match node:crypto', () => {
  for (let len = 0; len <= 130; len++) {
    const msg = randomBytes(len);
    assert.equal(hex(ripemd160(msg)), nodeHash('ripemd160', msg));
    assert.equal(hex(hash160(msg)), nodeHash('ripemd160', createHash('sha256').update(msg).digest()));
  }
});

// RFC 4231 §4: https://www.rfc-editor.org/rfc/rfc4231
test('HMAC-SHA256: RFC 4231 test cases', () => {
  const aa131 = 'aa'.repeat(131);
  const cases = [
    ['0b'.repeat(20), '4869205468657265', 'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7'],
    ['4a656665', '7768617420646f2079612077616e7420666f72206e6f7468696e673f', '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'],
    ['aa'.repeat(20), 'dd'.repeat(50), '773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe'],
    ['0102030405060708090a0b0c0d0e0f10111213141516171819', 'cd'.repeat(50), '82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b'],
    // Test case 5 is truncated to 128 bits.
    ['0c'.repeat(20), '546573742057697468205472756e636174696f6e', 'a3b6167473100ee06e0c796c2955552b'],
    [aa131, '54657374205573696e67204c6172676572205468616e20426c6f636b2d53697a65204b6579202d2048617368204b6579204669727374', '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54'],
    [aa131, '5468697320697320612074657374207573696e672061206c6172676572207468616e20626c6f636b2d73697a65206b657920616e642061206c6172676572207468616e20626c6f636b2d73697a6520646174612e20546865206b6579206e6565647320746f20626520686173686564206265666f7265206265696e6720757365642062792074686520484d414320616c676f726974686d2e', '9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2'],
  ];
  for (const [key, data, mac] of cases) {
    const out = hex(hmacSha256(hexToBytes(key), hexToBytes(data)));
    assert.equal(out.slice(0, mac.length), mac);
  }
});

test('HMAC-SHA256: random keys and messages match node:crypto', () => {
  for (const keyLen of [0, 1, 32, 63, 64, 65, 200]) {
    const key = randomBytes(keyLen);
    const msg = randomBytes(Math.floor(Math.random() * 300));
    assert.equal(hex(hmacSha256(key, msg)), createHmac('sha256', key).update(msg).digest('hex'));
  }
});

test('taggedHash follows BIP-340: SHA256(SHA256(tag) || SHA256(tag) || msg)', () => {
  const tag = 'BIP0340/challenge';
  const msg1 = randomBytes(32);
  const msg2 = randomBytes(17);
  const th = createHash('sha256').update(tag).digest();
  const expected = createHash('sha256').update(th).update(th).update(msg1).update(msg2).digest('hex');
  assert.equal(hex(taggedHash(tag, msg1, msg2)), expected);
  assert.equal(hex(taggedHash(utf8ToBytes(tag), concatBytes(msg1, msg2))), expected);
  assert.equal(hex(taggedHash('TapTweak')), createHash('sha256').update(createHash('sha256').update('TapTweak').digest()).update(createHash('sha256').update('TapTweak').digest()).digest('hex'));
});
