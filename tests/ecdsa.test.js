import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  getPublicKey, sign, verify, rfc6979Nonce, recoverPrivateKeyFromNonceReuse,
  signatureToDER, signatureFromDER, signatureToCompact,
} from '../assets/js/lib/ecdsa.js';
import { secp256k1, toyCurve, scalarMult, encodePoint } from '../assets/js/lib/ec.js';
import { sha256 } from '../assets/js/lib/hash.js';
import { bytesToHex, hexToBytes, utf8ToBytes, bytesToBigint, randomBytes } from '../assets/js/lib/bytes.js';
import { randomBigIntBelow } from '../assets/js/lib/modmath.js';

const { n } = secp256k1;
const H = (s) => sha256(utf8ToBytes(s));
const N_MINUS_1 = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140n;

test('getPublicKey: private key 1 is the generator', () => {
  assert.equal(bytesToHex(getPublicKey(1n)), '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798');
  assert.equal(
    bytesToHex(getPublicKey(1n, false)),
    '0479be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798' +
      '483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8',
  );
  assert.deepEqual(getPublicKey('01'.padStart(64, '0')), getPublicKey(1n));
  assert.throws(() => getPublicKey(0n));
  assert.throws(() => getPublicKey(n));
});

// RFC 6979 nonces on secp256k1 from python-ecdsa's test suite (test_SECP256k1, _2 … _6):
// https://github.com/tlsfuzzer/python-ecdsa/blob/master/src/ecdsa/test_pyecdsa.py
test('RFC 6979 nonces: python-ecdsa vectors', () => {
  const vectors = [
    [0x9d0219792467d7d37b4d43298a7d0c05n, 'sample', 0x8fa1f95d514760e498f28957b824ee6ec39ed64826ff4fecc2b5739ec45b91cdn],
    [0xcca9fbcc1b41e5a95d369eaa6ddcff73b61a4efaa279cfc6567e8daa39cbaf50n, 'sample', 0x2df40ca70e639d89528a6b670d9d48d9165fdc0febc0974056bdce192b8e16a3n],
    [1n, 'Satoshi Nakamoto', 0x8f8a276c19f4149656b280621e358cce24f5f52542772691ee69063b74f15d15n],
    [1n, 'All those moments will be lost in time, like tears in rain. Time to die...', 0x38aa22d72376b4dbc472e06c3ba403ee0a394da63fc58d88686c611aba98d6b3n],
    [N_MINUS_1, 'Satoshi Nakamoto', 0x33a19b60e25fb6f4435af53a3d42d493644827367e6453928554f43e49aa6f90n],
    [0xf8b8af8ce3c7cca5e300d33939540c10d45ce001b8f252bfbc57ba0342904181n, 'Alan Turing', 0x525a82b70e67874398067543fd84c83d30c175fdc45fdeee082fe13b1d7cfdf1n],
  ];
  for (const [d, msg, k] of vectors) assert.equal(rfc6979Nonce(d, H(msg)), k, msg);
});

// bitcoinjs-lib v3.3.2 test/fixtures/ecdsa.json, "rfc6979" section (k0 = first nonce):
// https://github.com/bitcoinjs/bitcoinjs-lib/blob/v3.3.2/test/fixtures/ecdsa.json
test('RFC 6979 nonces: bitcoinjs-lib vectors', () => {
  const vectors = [
    ['test data', 'fee0a1f7afebf9d2a5a80c0c98a31c709681cce195cbcd06342b517970c0be1e', 'fcce1de7a9bcd6b2d3defade6afa1913fb9229e3b7ddf4749b55c4848b2a196e'],
    ['Everything should be made as simple as possible, but not simpler.', '0000000000000000000000000000000000000000000000000000000000000001', 'ec633bd56a5774a0940cb97e27a9e4e51dc94af737596a0c5cbb3d30332d92a5'],
    ['Satoshi Nakamoto', '0000000000000000000000000000000000000000000000000000000000000002', 'd3edc1b8224e953f6ee05c8bbf7ae228f461030e47caf97cde91430b4607405e'],
    ['Diffie Hellman', '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f', 'c378a41cb17dce12340788dd3503635f54f894c306d52f6e9bc4b8f18d27afcc'],
    ['Japan', '8080808080808080808080808080808080808080808080808080808080808080', 'f471e61b51d2d8db78f3dae19d973616f57cdc54caaa81c269394b8c34edcf59'],
    ['Bitcoin', 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140', '36c848ffb2cbecc5422c33a994955b807665317c1ce2a0f59c689321aaa631cc'],
    ['i2FLPP8WEus5WPjpoHwheXOMSobUJVaZM1JPMQZq', 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140', '6e9b434fcc6bbb081a0463c094356b47d62d7efae7da9c518ed7bac23f4e2ed6'],
    ['lEE55EJNP7aLrMtjkeJKKux4Yg0E8E1SAJnWTCEh', '3881e5286abc580bb6139fe8e83d7c8271c6fe5e5c2d640c1f0ed0e1ee37edc9', '5b606665a16da29cc1c5411d744ab554640479dd8abd3c04ff23bd6b302e7034'],
    ['2SaVPvhxkAPrayIVKcsoQO5DKA8Uv5X/esZFlf+y', '7259dff07922de7f9c4c5720d68c9745e230b32508c497dd24cb95ef18856631', '3ab6c19ab5d3aea6aa0c6da37516b1d6e28e3985019b3adb388714e8f536686b'],
    ['00A0OwO2THi7j5Z/jp0FmN6nn7N/DQd6eBnCS+/b', '0d6ea45d62b334777d6995052965c795a4f8506044b4fd7dc59c15656a28f7aa', '79487de0c8799158294d94c0eb92ee4b567e4dc7ca18addc86e49d31ce1d2db6'],
  ];
  for (const [msg, d, k] of vectors) assert.equal(rfc6979Nonce(hexToBytes(d), H(msg)).toString(16).padStart(64, '0'), k, msg);
});

// bitcoinjs-lib v3.3.2 test/fixtures/ecdsa.json, "ecdsa" section: low-S DER signatures.
test('ECDSA signatures: bitcoinjs-lib vectors (DER, low-S, deterministic k)', () => {
  const vectors = [
    ['01', 'Everything should be made as simple as possible, but not simpler.', '3044022033a69cd2065432a30f3d1ce4eb0d59b8ab58c74f27c41a7fdb5696ad4e6108c902206f807982866f785d3f6418d24163ddae117b7db4d5fdf0071de069fa54342262'],
    ['fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140', 'Equations are more important to me, because politics is for the present, but an equation is something for eternity.', '3044022054c4a33c6423d689378f160a7ff8b61330444abb58fb470f96ea16d99d4a2fed022007082304410efa6b2943111b6a4e0aaa7b7db55a07e9861d1fb3cb1f421044a5'],
    ['fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140', 'Not only is the Universe stranger than we think, it is stranger than we can think.', '3045022100ff466a9f1b7b273e2f4c3ffe032eb2e814121ed18ef84665d0f515360dab3dd002206fc95f5132e5ecfdc8e5e6e616cc77151455d46ed48f5589b7db7771a332b283'],
    ['0000000000000000000000000000000000000000000000000000000000000001', 'How wonderful that we have met with a paradox. Now we have some hope of making progress.', '3045022100c0dafec8251f1d5010289d210232220b03202cba34ec11fec58b3e93a85b91d3022075afdc06b7d6322a590955bf264e7aaa155847f614d80078a90292fe205064d3'],
    ['69ec59eaa1f4f2e36b639716b7c30ca86d9a5375c7b38d8918bd9c0ebc80ba64', 'Computer science is no more about computers than astronomy is about telescopes.', '304402207186363571d65e084e7f02b0b77c3ec44fb1b257dee26274c38c928986fea45d02200de0b38e06807e46bda1f1e293f4f6323e854c86d58abdd00c46c16441085df6'],
    ['00000000000000000000000000007246174ab1e92e9149c6e446fe194d072637', "...if you aren't, at any given time, scandalized by code you wrote five or even three years ago, you're not learning anywhere near enough", '3045022100fbfe5076a15860ba8ed00e75e9bd22e05d230f02a936b653eb55b61c99dda48702200e68880ebb0050fe4312b1b1eb0899e1b82da89baa5b895f612619edf34cbd37'],
    ['000000000000000000000000000000000000000000056916d0f9b31dc9b637f3', 'The question of whether computers can think is like the question of whether submarines can swim.', '3045022100cde1302d83f8dd835d89aef803c74a119f561fbaef3eb9129e45f30de86abbf9022006ce643f5049ee1f27890467b77a6a8e11ec4661cc38cd8badf90115fbd03cef'],
  ];
  for (const [d, msg, der] of vectors) {
    const priv = bytesToBigint(hexToBytes(d));
    const sig = sign(H(msg), priv);
    assert.equal(bytesToHex(signatureToDER(sig)), der, msg);
    assert.deepEqual(signatureFromDER(hexToBytes(der)), { r: sig.r, s: sig.s });
    assert.ok(verify(hexToBytes(der), H(msg), getPublicKey(priv)));
  }
});

// The widely circulated secp256k1 RFC 6979 vector for private key 1 and "Satoshi Nakamoto"
// (its nonce is python-ecdsa's test_SECP256k1_3 above).
test('ECDSA: "Satoshi Nakamoto" signed with private key 1', () => {
  const sig = sign(H('Satoshi Nakamoto'), 1n);
  assert.equal(sig.r, 0x934b1ea10a4b3c1757e2b0c017d0b6143ce3c9a7e6a4a49860d7a6ab210ee3d8n);
  assert.equal(sig.s, 0x2442ce9d2b916064108014783e923ec36b49743e2ffa1c4496f01a512aafd9e5n);
  assert.ok(verify(sig, H('Satoshi Nakamoto'), getPublicKey(1n)));
});

test('ECDSA cross-checks with node:crypto for random keys', () => {
  for (let i = 0; i < 8; i++) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
    const jwk = privateKey.export({ format: 'jwk' });
    const d = bytesToBigint(Buffer.from(jwk.d, 'base64url'));
    const x = Buffer.from(jwk.x, 'base64url').toString('hex');
    const y = Buffer.from(jwk.y, 'base64url').toString('hex');
    assert.equal(bytesToHex(getPublicKey(d, false)), '04' + x + y);

    const msg = randomBytes(1 + i * 13);
    const hash = sha256(msg);
    // node signs, we verify
    const nodeSig = crypto.sign('sha256', msg, { key: privateKey, dsaEncoding: 'ieee-p1363' });
    const nodeRS = { r: bytesToBigint(nodeSig.subarray(0, 32)), s: bytesToBigint(nodeSig.subarray(32)) };
    assert.ok(verify(nodeRS, hash, getPublicKey(d)));
    assert.ok(verify(crypto.sign('sha256', msg, privateKey), hash, getPublicKey(d))); // DER
    // we sign, node verifies
    const ours = sign(hash, d);
    assert.ok(ours.s <= n / 2n);
    assert.ok(crypto.verify('sha256', msg, { key: publicKey, dsaEncoding: 'ieee-p1363' }, signatureToCompact(ours)));
    assert.ok(crypto.verify('sha256', msg, publicKey, signatureToDER(ours)));
    // and with a random, non-deterministic k and high S allowed
    const other = sign(hash, d, { k: 1n + randomBigIntBelow(n - 1n), lowS: false });
    assert.ok(crypto.verify('sha256', msg, publicKey, signatureToDER(other)));
  }
});

test('verify rejects tampering and out-of-range values', () => {
  const d = 0x1234567890abcdefn;
  const pub = getPublicKey(d);
  const h = H('hello');
  const sig = sign(h, d);
  assert.ok(verify(sig, h, pub));
  assert.ok(verify(sig, h, getPublicKey(d, false)));
  assert.ok(verify(sig, h, scalarMult(secp256k1, d)));
  assert.ok(!verify(sig, H('hellp'), pub));
  assert.ok(!verify(sig, h, getPublicKey(d + 1n)));
  assert.ok(!verify({ r: sig.r, s: sig.s + 1n }, h, pub));
  assert.ok(!verify({ r: 0n, s: sig.s }, h, pub));
  assert.ok(!verify({ r: sig.r, s: 0n }, h, pub));
  assert.ok(!verify({ r: sig.r, s: sig.s + n }, h, pub));
  assert.ok(!verify(Uint8Array.of(0x30, 0x00), h, pub));
  assert.ok(!verify(sig, h, Uint8Array.of(2, 1, 2)));
  // High S is valid ECDSA, but not under strict low-S rules.
  const high = { r: sig.r, s: n - sig.s };
  assert.ok(verify(high, h, pub));
  assert.ok(!verify(high, h, pub, { strictLowS: true }));
  assert.ok(verify(sig, h, pub, { strictLowS: true }));
});

test('DER encoding round trips and rejects non-strict encodings', () => {
  for (let i = 0; i < 20; i++) {
    const sig = { r: 1n + randomBigIntBelow(n - 1n), s: 1n + randomBigIntBelow(n - 1n) };
    assert.deepEqual(signatureFromDER(signatureToDER(sig)), sig);
  }
  assert.deepEqual(signatureFromDER(signatureToDER({ r: 1n, s: 128n })), { r: 1n, s: 128n });
  assert.equal(bytesToHex(signatureToDER({ r: 1n, s: 128n })), '3007020101020200' + '80');
  assert.throws(() => signatureFromDER(hexToBytes('300802020001020200' + '80'))); // non-minimal r
  assert.throws(() => signatureFromDER(hexToBytes('3006020181020101'))); // negative r
  assert.throws(() => signatureFromDER(hexToBytes('3007020101020101' + '00'))); // bad length
});

test('nonce reuse leaks the private key (PS3 bug)', () => {
  for (let i = 0; i < 6; i++) {
    const d = 1n + randomBigIntBelow(n - 1n);
    const k = 1n + randomBigIntBelow(n - 1n);
    const h1 = H(`message one ${i}`);
    const h2 = H(`message two ${i}`);
    const sig1 = sign(h1, d, { k });
    const sig2 = sign(h2, d, { k });
    assert.equal(sig1.r, sig2.r);
    const { privateKey, k: recoveredK } = recoverPrivateKeyFromNonceReuse(sig1, sig2, h1, h2);
    assert.equal(privateKey, d);
    assert.ok(recoveredK === k || recoveredK === n - k);
  }
  const a = sign(H('a'), 5n, { k: 7n });
  const b = sign(H('b'), 5n, { k: 8n });
  assert.throws(() => recoverPrivateKeyFromNonceReuse(a, b, H('a'), H('b')));
});

test('the same code runs on the toy curve (n = 79)', () => {
  const d = 7n;
  const pub = getPublicKey(d, true, toyCurve);
  assert.deepEqual(pub, encodePoint(toyCurve, scalarMult(toyCurve, d)));
  let checked = 0;
  for (let z = 0n; z < 79n; z++) {
    const sig = sign(z, d, { curve: toyCurve });
    assert.ok(verify(sig, z, pub, { curve: toyCurve }), `z = ${z}`);
    // (No "wrong message fails" check here: with only 79 possible r values, a forged
    // match is a real possibility on the toy curve. That is the point of big curves.)
    checked++;
  }
  assert.equal(checked, 79);
  // 32-byte hashes are truncated to n's 7 bits, as the standard says.
  const sig = sign(H('toy'), d, { curve: toyCurve });
  assert.ok(verify(sig, H('toy'), pub, { curve: toyCurve }));
  const k = rfc6979Nonce(d, H('toy'), { curve: toyCurve });
  assert.ok(k >= 1n && k < 79n);
  // Nonce reuse on the toy curve, made unambiguous with the public key.
  const s1 = sign(10n, d, { curve: toyCurve, k: 5n });
  const s2 = sign(20n, d, { curve: toyCurve, k: 5n });
  const rec = recoverPrivateKeyFromNonceReuse(s1, s2, 10n, 20n, { curve: toyCurve, publicKey: pub });
  assert.equal(rec.privateKey, d);
});
