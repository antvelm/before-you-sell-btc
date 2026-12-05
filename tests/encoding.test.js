import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NETWORKS, base58Encode, base58Decode, base58checkEncode, base58checkDecode,
  bech32Encode, bech32Decode, convertBits, segwitEncode, segwitDecode, segwitScriptPubKeyHex,
  toWIF, fromWIF, p2pkhAddress, p2wpkhAddress, p2trAddress, p2pkScriptHex, p2pkhScriptHex,
} from '../assets/js/lib/encoding.js';
import { getPublicKey } from '../assets/js/lib/ecdsa.js';
import { hash160, sha256 } from '../assets/js/lib/hash.js';
import { bytesToHex, hexToBytes, concatBytes, randomBytes } from '../assets/js/lib/bytes.js';

// Bitcoin Core src/test/data/base58_encode_decode.json, verbatim:
// https://github.com/bitcoin/bitcoin/blob/master/src/test/data/base58_encode_decode.json
const BASE58_VECTORS = [
["", ""],
["61", "2g"],
["626262", "a3gV"],
["636363", "aPEr"],
["73696d706c792061206c6f6e6720737472696e67", "2cFupjhnEsSn59qHXstmK2ffpLv2"],
["00eb15231dfceb60925886b67d065299925915aeb172c06647", "1NS17iag9jJgTHD1VXjvLCEnZuQ3rJDE9L"],
["516b6fcd0f", "ABnLTmg"],
["bf4f89001e670274dd", "3SEo3LWLoPntC"],
["572e4794", "3EFU7m"],
["ecac89cad93923c02321", "EJDM8drfXA6uyA"],
["10c8511e", "Rt5zm"],
["00000000000000000000", "1111111111"],
["00000000000000000000000000000000000000000000000000000000000000000000000000000000", "1111111111111111111111111111111111111111"],
["00000000000000000000000000000000000000000000000000000000000000000000000000000001", "1111111111111111111111111111111111111112"],
["0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000ec39d04c37e71e5d591881f6", "111111111111111111111111111111111111111111111111111111111111111111111111111111111111115TYzLYH1udmLdzCLM"],
["000111d38e5fc9071ffcd20b4a763cc9ae4f252bb4e48fd66a835e252ada93ff480d6dd43dc62a641155a5", "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"],
["000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f404142434445464748494a4b4c4d4e4f505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f707172737475767778797a7b7c7d7e7f808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9fa0a1a2a3a4a5a6a7a8a9aaabacadaeafb0b1b2b3b4b5b6b7b8b9babbbcbdbebfc0c1c2c3c4c5c6c7c8c9cacbcccdcecfd0d1d2d3d4d5d6d7d8d9dadbdcdddedfe0e1e2e3e4e5e6e7e8e9eaebecedeeeff0f1f2f3f4f5f6f7f8f9fafbfcfdfeff", "1cWB5HCBdLjAuqGGReWE3R3CguuwSjw6RHn39s2yuDRTS5NsBgNiFpWgAnEx6VQi8csexkgYw3mdYrMHr8x9i7aEwP8kZ7vccXWqKDvGv3u1GxFKPuAkn8JCPPGDMf3vMMnbzm6Nh9zh1gcNsMvH3ZNLmP5fSG6DGbbi2tuwMWPthr4boWwCxf7ewSgNQeacyozhKDDQQ1qL5fQFUW52QKUZDZ5fw3KXNQJMcNTcaB723LchjeKun7MuGW5qyCBZYzA1KjofN1gYBV3NqyhQJ3Ns746GNuf9N2pQPmHz4xpnSrrfCvy6TVVz5d4PdrjeshsWQwpZsZGzvbdAdN8MKV5QsBDY"],
["271F359E", "zzzzy"],
["271F359F", "zzzzz"],
["271F35A0", "211111"],
["271F35A1", "211112"]
];

test('Base58: Bitcoin Core vectors', () => {
  for (const [hex, b58] of BASE58_VECTORS) {
    assert.equal(base58Encode(hexToBytes(hex)), b58);
    assert.equal(bytesToHex(base58Decode(b58)), hex.toLowerCase());
  }
  for (const bad of ['0', 'O', 'I', 'l', '3mJr0', ' ']) assert.throws(() => base58Decode(bad));
});

test('Base58Check round trip and checksum failure', () => {
  for (let i = 0; i < 10; i++) {
    const payload = concatBytes(new Uint8Array(i % 3), randomBytes(i * 3));
    assert.deepEqual(base58checkDecode(base58checkEncode(payload)), payload);
  }
  assert.throws(() => base58checkDecode('1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMJ'));
  assert.throws(() => base58checkDecode('1'));
});

test('P2PKH addresses for private key 1 (compressed and uncompressed)', () => {
  assert.equal(p2pkhAddress(getPublicKey(1n, true)), '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH');
  assert.equal(p2pkhAddress(getPublicKey(1n, false)), '1EHNa6Q4Jz2uvNExL497mE43ikXhwF6kZm');
  const payload = base58checkDecode('1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH');
  assert.equal(payload[0], 0x00);
  assert.deepEqual(payload.subarray(1), hash160(getPublicKey(1n)));
  assert.equal(p2pkhScriptHex(getPublicKey(1n)), '76a914' + bytesToHex(hash160(getPublicKey(1n))) + '88ac');
  assert.ok(p2pkhAddress(getPublicKey(1n), { network: 'testnet' }).match(/^[mn]/));
});

// https://en.bitcoin.it/wiki/Wallet_import_format
test('WIF: Bitcoin wiki example and private key 1', () => {
  const key = hexToBytes('0C28FCA386C7A227600B2FE50B7CAE11EC86D3BF1FBE471BE89827E19D72AA1D');
  assert.equal(toWIF(key, { compressed: false }), '5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ');
  assert.deepEqual(fromWIF('5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ'), {
    privateKey: 0x0C28FCA386C7A227600B2FE50B7CAE11EC86D3BF1FBE471BE89827E19D72AA1Dn,
    compressed: false,
    version: 0x80,
  });
  const k1 = toWIF(1n);
  assert.match(k1, /^[KL]/);
  assert.deepEqual(fromWIF(k1), { privateKey: 1n, compressed: true, version: 0x80 });
  assert.match(toWIF(1n, { compressed: false }), /^5/);
  assert.match(toWIF(1n, { network: 'testnet' }), /^c/);
});

// BIP-173 "Examples" section: all use the public key of private key 1.
test('P2WPKH and P2WSH: BIP-173 examples', () => {
  const pub = hexToBytes('0279BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798');
  assert.deepEqual(pub, getPublicKey(1n));
  assert.equal(p2wpkhAddress(pub), 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4');
  assert.equal(p2wpkhAddress(pub, { network: 'testnet' }), 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx');
  // P2WSH of the script "<key> OP_CHECKSIG", which is exactly the old P2PK script.
  const script = hexToBytes(p2pkScriptHex(pub));
  assert.equal(segwitEncode('bc', 0, sha256(script)), 'bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3');
  assert.throws(() => p2wpkhAddress(getPublicKey(1n, false)));
});

test('P2PK script: push(pubkey) OP_CHECKSIG', () => {
  const pub = getPublicKey(1n, false);
  assert.equal(p2pkScriptHex(pub), '41' + bytesToHex(pub) + 'ac');
  assert.equal(p2pkScriptHex(getPublicKey(1n)), '21' + bytesToHex(getPublicKey(1n)) + 'ac');
  assert.throws(() => p2pkScriptHex(new Uint8Array(20)));
});

// BIP-86 test vectors, first receiving address m/86'/0'/0'/0/0.
test('P2TR: BIP-86 first receiving address', () => {
  assert.equal(
    p2trAddress('cc8a4bc64d897bddc5fbc2f670f7a8ba0b386779106cf1223c6fc5d7cd6fc115'),
    'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr',
  );
  const { version, program } = segwitDecode('bc', 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr');
  assert.equal(segwitScriptPubKeyHex(version, program), '5120a60869f0dbcf1dc659c9cecbaf8050135ea9e8cdc487053f1dc6880949dc684c');
});

// BIP-173 test vectors: https://github.com/bitcoin/bips/blob/master/bip-0173.mediawiki#test-vectors
test('Bech32: BIP-173 valid strings', () => {
  const valid = [
    'A12UEL5L',
    'a12uel5l',
    'an83characterlonghumanreadablepartthatcontainsthenumber1andtheexcludedcharactersbio1tt5tgs',
    'abcdef1qpzry9x8gf2tvdw0s3jn54khce6mua7lmqqqxw',
    '11qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqc8247j',
    'split1checkupstagehandshakeupstreamerranterredcaperred2y9e3w',
    '?1ezyfcl',
  ];
  for (const s of valid) {
    const { hrp, data, variant } = bech32Decode(s);
    assert.equal(variant, 'bech32', s);
    assert.equal(bech32Encode(hrp, data, 'bech32'), s.toLowerCase());
    assert.throws(() => bech32Decode(s, 'bech32m'));
  }
});

test('Bech32: BIP-173 invalid strings', () => {
  const invalid = [
    '\x20' + '1nwldj5', // HRP character out of range
    '\x7f' + '1axkwrx', // HRP character out of range
    '\x80' + '1eym55h', // HRP character out of range
    'an84characterslonghumanreadablepartthatcontainsthenumber1andtheexcludedcharactersbio1569pvx', // too long
    'pzry9x0s0muk', // no separator
    '1pzry9x0s0muk', // empty HRP
    'x1b4n0q5v', // invalid data character
    'li1dgmt3', // too short checksum
    'de1lg7wt' + '\xff', // invalid character in checksum
    'A1G7SGD8', // checksum calculated with uppercase form of HRP
    '10a06t8', // empty HRP
    '1qzzfhee', // empty HRP
  ];
  for (const s of invalid) assert.throws(() => bech32Decode(s, 'bech32'), JSON.stringify(s));
});

// BIP-350 test vectors: https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki#test-vectors
test('Bech32m: BIP-350 valid strings', () => {
  const valid = [
    'A1LQFN3A',
    'a1lqfn3a',
    'an83characterlonghumanreadablepartthatcontainsthetheexcludedcharactersbioandnumber11sg7hg6',
    'abcdef1l7aum6echk45nj3s0wdvt2fg8x9yrzpqzd3ryx',
    '11llllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllludsr8',
    'split1checkupstagehandshakeupstreamerranterredcaperredlc445v',
    '?1v759aa',
  ];
  for (const s of valid) {
    const { hrp, data, variant } = bech32Decode(s);
    assert.equal(variant, 'bech32m', s);
    assert.equal(bech32Encode(hrp, data, 'bech32m'), s.toLowerCase());
    assert.throws(() => bech32Decode(s, 'bech32'));
  }
});

test('Bech32m: BIP-350 invalid strings', () => {
  const invalid = [
    '\x20' + '1xj0phk', // HRP character out of range
    '\x7f' + '1g6xzxy', // HRP character out of range
    '\x80' + '1vctc34', // HRP character out of range
    'an84characterslonghumanreadablepartthatcontainsthetheexcludedcharactersbioandnumber11d6pts4', // too long
    'qyrz8wqd2c9m', // no separator
    '1qyrz8wqd2c9m', // empty HRP
    'y1b0jsk6g', // invalid data character
    'lt1igcx5c0', // invalid data character
    'in1muywd', // too short checksum
    'mm1crxm3i', // invalid character in checksum
    'au1s5cgom', // invalid character in checksum
    'M1VUXWEZ', // checksum calculated with uppercase form of HRP
    '16plkw9', // empty HRP
    '1p2gdwpf', // empty HRP
  ];
  for (const s of invalid) assert.throws(() => bech32Decode(s, 'bech32m'), JSON.stringify(s));
});

// BIP-350 "v0-v16 native segregated witness addresses" (supersedes BIP-173's v1+ examples).
test('SegWit addresses: BIP-350 valid addresses and scriptPubKeys', () => {
  const valid = [
    ['BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4', '0014751e76e8199196d454941c45d1b3a323f1433bd6'],
    ['tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7', '00201863143c14c5166804bd19203356da136c985678cd4d27a1b8c6329604903262'],
    ['bc1pw508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7kt5nd6y', '5128751e76e8199196d454941c45d1b3a323f1433bd6751e76e8199196d454941c45d1b3a323f1433bd6'],
    ['BC1SW50QGDZ25J', '6002751e'],
    ['bc1zw508d6qejxtdg4y5r3zarvaryvaxxpcs', '5210751e76e8199196d454941c45d1b3a323'],
    ['tb1qqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesrxh6hy', '0020000000c4a5cad46221b2a187905e5266362b99d5e91c6ce24d165dab93e86433'],
    ['tb1pqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesf3hn0c', '5120000000c4a5cad46221b2a187905e5266362b99d5e91c6ce24d165dab93e86433'],
    ['bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0', '512079be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'],
  ];
  for (const [address, script] of valid) {
    const hrp = address.slice(0, 2).toLowerCase();
    const { version, program } = segwitDecode(hrp, address);
    assert.equal(segwitScriptPubKeyHex(version, program), script, address);
    assert.equal(segwitEncode(hrp, version, program), address.toLowerCase());
  }
});

test('SegWit addresses: BIP-350 and BIP-173 invalid addresses', () => {
  const invalid = [
    // BIP-350
    'tc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq5zuyut', // invalid HRP
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd', // Bech32 instead of Bech32m
    'tb1z0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqglt7rf', // Bech32 instead of Bech32m
    'BC1S0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQ54WELL', // Bech32 instead of Bech32m
    'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh', // Bech32m instead of Bech32
    'tb1q0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq24jc47', // Bech32m instead of Bech32
    'bc1p38j9r5y49hruaue7wxjce0updqjuyyx0kh56v8s25huc6995vvpql3jow4', // invalid character in checksum
    'BC130XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQ7ZWS8R', // invalid witness version
    'bc1pw5dgrnzv', // invalid program length (1 byte)
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v8n0nx0muaewav253zgeav', // 41 bytes
    'BC1QR508D6QEJXTDG4Y5R3ZARVARYV98GJ9P', // invalid program length for v0
    'tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq47Zagq', // mixed case
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v07qwwzcrf', // zero padding of more than 4 bits
    'tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vpggkg4j', // non-zero padding
    'bc1gmk9yu', // empty data section
    // BIP-173
    'tc1qw508d6qejxtdg4y5r3zarvary0c5xw7kg3g4ty', // invalid HRP
    'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5', // invalid checksum
    'BC13W508D6QEJXTDG4Y5R3ZARVARY0C5XW7KN40WF2', // invalid witness version
    'bc1rw5uspcuh', // invalid program length
    'bc10w508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7kw5rljs90', // invalid program length
    'tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sL5k7', // mixed case
    'bc1zw508d6qejxtdg4y5r3zarvaryvqyzf3du', // zero padding of more than 4 bits
    'tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3pjxtptv', // non-zero padding
    // BIP-173's original *valid* v1+ examples use Bech32; BIP-350 makes them invalid.
    'bc1pw508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7k7grplx',
    'BC1SW50QA3JX3S',
    'bc1zw508d6qejxtdg4y5r3zarvaryvg6kdaj',
  ];
  for (const address of invalid) {
    for (const hrp of ['bc', 'tb']) assert.throws(() => segwitDecode(hrp, address), address);
  }
});

test('convertBits regroups bits and checks padding', () => {
  assert.deepEqual(convertBits([0xff], 8, 5, true), [31, 28]);
  assert.deepEqual(convertBits([31, 28], 5, 8, false), [0xff]);
  assert.throws(() => convertBits([31, 29], 5, 8, false)); // non-zero padding
  const data = randomBytes(40);
  assert.deepEqual(Uint8Array.from(convertBits(convertBits(data, 8, 5, true), 5, 8, false)), data);
});

test('networks', () => {
  assert.equal(NETWORKS.mainnet.bech32, 'bc');
  assert.match(p2wpkhAddress(getPublicKey(1n), { network: 'regtest' }), /^bcrt1q/);
  assert.match(p2trAddress(getPublicKey(1n).subarray(1), { network: 'testnet' }), /^tb1p/);
  assert.throws(() => p2pkhAddress(getPublicKey(1n), { network: 'moon' }));
});
