/**
 * encoding.js: how keys and hashes become the strings you paste into a wallet.
 *
 * - Base58 / Base58Check (legacy "1…" addresses, WIF private keys)
 *   https://en.bitcoin.it/wiki/Base58Check_encoding
 * - Bech32 (BIP-173) and Bech32m (BIP-350) (SegWit "bc1q…" and Taproot "bc1p…" addresses)
 *   https://github.com/bitcoin/bips/blob/master/bip-0173.mediawiki
 *   https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki
 * - Output types: P2PK (2009 coinbase coins), P2PKH, P2WPKH, P2TR (BIP-341 / BIP-86)
 *
 * Note the quantum angle: P2PK and P2TR outputs put the public key itself on chain;
 * P2PKH and P2WPKH only show a hash of it until the coins are spent.
 */

import { sha256d, hash160 } from './hash.js';
import { bigintToBytes, bytesToBigint, bytesToHex, concatBytes, equalBytes, hexToBytes } from './bytes.js';
import { taprootTweakPublicKey } from './schnorr.js';

/**
 * Version bytes and prefixes per network.
 * @see https://en.bitcoin.it/wiki/List_of_address_prefixes
 */
export const NETWORKS = Object.freeze({
  mainnet: Object.freeze({ name: 'mainnet', p2pkh: 0x00, p2sh: 0x05, wif: 0x80, bech32: 'bc' }),
  testnet: Object.freeze({ name: 'testnet', p2pkh: 0x6f, p2sh: 0xc4, wif: 0xef, bech32: 'tb' }),
  signet: Object.freeze({ name: 'signet', p2pkh: 0x6f, p2sh: 0xc4, wif: 0xef, bech32: 'tb' }),
  regtest: Object.freeze({ name: 'regtest', p2pkh: 0x6f, p2sh: 0xc4, wif: 0xef, bech32: 'bcrt' }),
});

/** Accept a network name or a network object. */
function getNetwork(network = 'mainnet') {
  if (typeof network === 'object') return network;
  const net = NETWORKS[network];
  if (!net) throw new Error(`unknown network "${network}"`);
  return net;
}

const asBytes = (v) => (typeof v === 'string' ? hexToBytes(v) : v);

// ---------------------------------------------------------------------------------------
// Base58 and Base58Check
// ---------------------------------------------------------------------------------------

/** No 0, O, I or l: characters that are easy to confuse when copied by hand. */
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/**
 * Base58-encode bytes: treat them as one big number and write it in base 58.
 * Each leading zero byte becomes a leading '1'.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function base58Encode(bytes) {
  let num = bytesToBigint(bytes);
  let out = '';
  while (num > 0n) {
    out = BASE58_ALPHABET[Number(num % 58n)] + out;
    num /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = '1' + out;
  }
  return out;
}

/**
 * Decode a Base58 string back to bytes (throws on characters outside the alphabet).
 * @param {string} str
 * @returns {Uint8Array}
 */
export function base58Decode(str) {
  let num = 0n;
  for (const ch of str) {
    const digit = BASE58_ALPHABET.indexOf(ch);
    if (digit < 0) throw new Error(`base58Decode: invalid character "${ch}"`);
    num = num * 58n + BigInt(digit);
  }
  let leadingZeros = 0;
  while (leadingZeros < str.length && str[leadingZeros] === '1') leadingZeros++;
  const body = num === 0n ? new Uint8Array(0) : bigintToBytes(num);
  return concatBytes(new Uint8Array(leadingZeros), body);
}

/**
 * Base58Check: append the first 4 bytes of SHA256(SHA256(payload)) as a checksum, then
 * Base58-encode. The payload normally starts with a version byte.
 * @param {Uint8Array} payload
 * @returns {string}
 */
export function base58checkEncode(payload) {
  const checksum = sha256d(payload).subarray(0, 4);
  return base58Encode(concatBytes(payload, checksum));
}

/**
 * Decode Base58Check and verify the checksum (throws if it does not match).
 * @param {string} str
 * @returns {Uint8Array} payload, including the version byte
 */
export function base58checkDecode(str) {
  const bytes = base58Decode(str);
  if (bytes.length < 4) throw new Error('base58checkDecode: too short');
  const payload = bytes.subarray(0, bytes.length - 4);
  const checksum = bytes.subarray(bytes.length - 4);
  if (!equalBytes(sha256d(payload).subarray(0, 4), checksum)) {
    throw new Error('base58checkDecode: bad checksum');
  }
  return payload;
}

// ---------------------------------------------------------------------------------------
// Bech32 and Bech32m (BIP-173, BIP-350)
// ---------------------------------------------------------------------------------------

const BECH32_ALPHABET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
/** The checksum is XORed with this constant: 1 for Bech32, 0x2bc830a3 for Bech32m. */
const BECH32_CONST = { bech32: 1, bech32m: 0x2bc830a3 };

/** The BCH checksum polynomial from BIP-173 ("polymod"). */
function polymod(values) {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = (((chk & 0x1ffffff) << 5) ^ v) >>> 0;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk = (chk ^ GEN[i]) >>> 0;
  }
  return chk;
}

/** Expand the human-readable part so it is covered by the checksum. */
function hrpExpand(hrp) {
  const high = [...hrp].map((c) => c.charCodeAt(0) >> 5);
  const low = [...hrp].map((c) => c.charCodeAt(0) & 31);
  return [...high, 0, ...low];
}

/**
 * Encode a human-readable part and 5-bit values as Bech32 or Bech32m.
 * @param {string} hrp  e.g. "bc"
 * @param {number[]|Uint8Array} data  values 0…31
 * @param {'bech32'|'bech32m'} [variant='bech32']
 * @returns {string}
 */
export function bech32Encode(hrp, data, variant = 'bech32') {
  hrp = hrp.toLowerCase();
  const values = [...data];
  const mod = polymod([...hrpExpand(hrp), ...values, 0, 0, 0, 0, 0, 0]) ^ BECH32_CONST[variant];
  const checksum = [];
  for (let i = 0; i < 6; i++) checksum.push((mod >>> (5 * (5 - i))) & 31);
  return hrp + '1' + [...values, ...checksum].map((v) => BECH32_ALPHABET[v]).join('');
}

/**
 * Decode a Bech32 or Bech32m string, checking all the BIP-173 rules. The variant is
 * detected from the checksum; pass `variant` to insist on one.
 * @param {string} str
 * @param {'bech32'|'bech32m'} [variant]
 * @returns {{hrp: string, data: number[], variant: 'bech32'|'bech32m'}}  data excludes the checksum
 */
export function bech32Decode(str, variant) {
  if (str.length > 90) throw new Error('bech32Decode: too long');
  for (const c of str) {
    const code = c.charCodeAt(0);
    if (code < 33 || code > 126) throw new Error('bech32Decode: character out of range');
  }
  if (str !== str.toLowerCase() && str !== str.toUpperCase()) throw new Error('bech32Decode: mixed case');
  str = str.toLowerCase();
  const sep = str.lastIndexOf('1');
  if (sep < 1) throw new Error('bech32Decode: missing separator or empty human-readable part');
  if (sep + 7 > str.length) throw new Error('bech32Decode: checksum too short');
  const hrp = str.slice(0, sep);
  const values = [];
  for (const c of str.slice(sep + 1)) {
    const v = BECH32_ALPHABET.indexOf(c);
    if (v < 0) throw new Error(`bech32Decode: invalid data character "${c}"`);
    values.push(v);
  }
  const check = polymod([...hrpExpand(hrp), ...values]);
  const detected = check === BECH32_CONST.bech32 ? 'bech32' : check === BECH32_CONST.bech32m ? 'bech32m' : null;
  if (detected === null) throw new Error('bech32Decode: invalid checksum');
  if (variant && variant !== detected) throw new Error(`bech32Decode: expected ${variant}, got ${detected}`);
  return { hrp, data: values.slice(0, -6), variant: detected };
}

/**
 * Regroup bits: e.g. bytes (8 bits each) into 5-bit groups for Bech32, or back.
 * With `pad`, leftover bits are zero-padded; without, leftover bits must be zero padding
 * shorter than one input group (as BIP-173 requires when decoding).
 * @param {ArrayLike<number>} data
 * @param {number} fromBits
 * @param {number} toBits
 * @param {boolean} pad
 * @returns {number[]}
 */
export function convertBits(data, fromBits, toBits, pad) {
  let acc = 0;
  let bits = 0;
  const out = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    if (value < 0 || value >> fromBits) throw new Error('convertBits: value out of range');
    acc = ((acc << fromBits) | value) & 0xffffff;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      out.push((acc >> bits) & maxv);
    }
  }
  if (pad) {
    if (bits > 0) out.push((acc << (toBits - bits)) & maxv);
  } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxv)) {
    throw new Error('convertBits: invalid padding');
  }
  return out;
}

/**
 * Encode a SegWit address: witness version 0 uses Bech32, versions 1-16 use Bech32m.
 * @param {string} hrp  "bc" (mainnet), "tb" (testnet) …
 * @param {number} version  0…16
 * @param {Uint8Array} program  2…40 bytes (20 or 32 for v0)
 * @returns {string}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki#addresses-for-segregated-witness-outputs
 */
export function segwitEncode(hrp, version, program) {
  checkWitnessProgram(version, program);
  const variant = version === 0 ? 'bech32' : 'bech32m';
  const address = bech32Encode(hrp, [version, ...convertBits(program, 8, 5, true)], variant);
  segwitDecode(hrp, address); // sanity check, as in the reference code
  return address;
}

/**
 * Decode and validate a SegWit address for the expected human-readable part.
 * @param {string} hrp
 * @param {string} address
 * @returns {{version: number, program: Uint8Array}}
 */
export function segwitDecode(hrp, address) {
  const { hrp: gotHrp, data, variant } = bech32Decode(address);
  if (gotHrp !== hrp) throw new Error(`segwitDecode: wrong human-readable part "${gotHrp}"`);
  if (data.length < 1) throw new Error('segwitDecode: empty data');
  const version = data[0];
  if (version > 16) throw new Error('segwitDecode: invalid witness version');
  if ((version === 0) !== (variant === 'bech32')) {
    throw new Error('segwitDecode: v0 must use Bech32 and v1+ must use Bech32m');
  }
  const program = Uint8Array.from(convertBits(data.slice(1), 5, 8, false));
  checkWitnessProgram(version, program);
  return { version, program };
}

function checkWitnessProgram(version, program) {
  if (!Number.isInteger(version) || version < 0 || version > 16) throw new Error('invalid witness version');
  if (program.length < 2 || program.length > 40) throw new Error('invalid witness program length');
  if (version === 0 && program.length !== 20 && program.length !== 32) {
    throw new Error('invalid witness program length for version 0');
  }
}

/**
 * The scriptPubKey of a SegWit output, in hex: OP_version ‖ push(program).
 * (OP_0 is 0x00; OP_1…OP_16 are 0x51…0x60.)
 * @param {number} version
 * @param {Uint8Array} program
 * @returns {string}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki#witness-program
 */
export function segwitScriptPubKeyHex(version, program) {
  const op = version === 0 ? 0x00 : 0x50 + version;
  return bytesToHex(concatBytes(Uint8Array.of(op, program.length), program));
}

// ---------------------------------------------------------------------------------------
// Keys and addresses
// ---------------------------------------------------------------------------------------

/**
 * Wallet Import Format: Base58Check(0x80 ‖ 32-byte key [‖ 0x01 if the pubkey is compressed]).
 * Starts with "K" or "L" (compressed) or "5" (uncompressed) on mainnet.
 * @param {bigint|number|Uint8Array|string} priv
 * @param {{compressed?: boolean, network?: string|object}} [options]
 * @returns {string}
 * @see https://en.bitcoin.it/wiki/Wallet_import_format
 */
export function toWIF(priv, { compressed = true, network = 'mainnet' } = {}) {
  const key = priv instanceof Uint8Array || typeof priv === 'string' ? asBytes(priv) : bigintToBytes(priv, 32);
  if (key.length !== 32) throw new Error('toWIF: private key must be 32 bytes');
  const parts = [Uint8Array.of(getNetwork(network).wif), key];
  if (compressed) parts.push(Uint8Array.of(0x01));
  return base58checkEncode(concatBytes(...parts));
}

/**
 * Decode a WIF string.
 * @param {string} wif
 * @returns {{privateKey: bigint, compressed: boolean, version: number}}
 */
export function fromWIF(wif) {
  const payload = base58checkDecode(wif);
  if (payload.length === 34 && payload[33] === 0x01) {
    return { privateKey: bytesToBigint(payload.subarray(1, 33)), compressed: true, version: payload[0] };
  }
  if (payload.length === 33) {
    return { privateKey: bytesToBigint(payload.subarray(1)), compressed: false, version: payload[0] };
  }
  throw new Error('fromWIF: unexpected length');
}

/**
 * Legacy pay-to-public-key-hash address ("1…"): Base58Check(version ‖ HASH160(pubkey)).
 * Compressed and uncompressed encodings of the same key give *different* addresses.
 * @param {Uint8Array|string} pubkey  33 or 65 byte SEC 1 public key
 * @param {{network?: string|object}} [options]
 * @returns {string}
 */
export function p2pkhAddress(pubkey, { network = 'mainnet' } = {}) {
  pubkey = asBytes(pubkey);
  return base58checkEncode(concatBytes(Uint8Array.of(getNetwork(network).p2pkh), hash160(pubkey)));
}

/**
 * Native SegWit v0 pay-to-witness-public-key-hash address ("bc1q…").
 * Only compressed public keys are allowed (BIP-143).
 * @param {Uint8Array|string} pubkey  33-byte compressed public key
 * @param {{network?: string|object}} [options]
 * @returns {string}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki
 */
export function p2wpkhAddress(pubkey, { network = 'mainnet' } = {}) {
  pubkey = asBytes(pubkey);
  if (pubkey.length !== 33) throw new Error('p2wpkhAddress: needs a 33-byte compressed public key');
  return segwitEncode(getNetwork(network).bech32, 0, hash160(pubkey));
}

/**
 * Taproot (SegWit v1) address ("bc1p…") for a key-path-only output, as in BIP-86:
 * the output key is the internal key tweaked with hash_TapTweak(internal key).
 * Note that the (tweaked) public key itself is visible in the address.
 * @param {Uint8Array|string} internalXOnlyPubkey  32-byte x-only internal key
 * @param {{network?: string|object}} [options]
 * @returns {string}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki
 */
export function p2trAddress(internalXOnlyPubkey, { network = 'mainnet' } = {}) {
  const { outputKey } = taprootTweakPublicKey(asBytes(internalXOnlyPubkey));
  return segwitEncode(getNetwork(network).bech32, 1, outputKey);
}

/**
 * The pay-to-public-key output script of the earliest coins (including Satoshi-era coinbase
 * outputs), in hex: push(pubkey) OP_CHECKSIG. The full public key sits on chain in the clear.
 * @param {Uint8Array|string} pubkey  33 or 65 byte public key
 * @returns {string}
 */
export function p2pkScriptHex(pubkey) {
  pubkey = asBytes(pubkey);
  if (pubkey.length !== 33 && pubkey.length !== 65) throw new Error('p2pkScriptHex: bad public key length');
  return bytesToHex(concatBytes(Uint8Array.of(pubkey.length), pubkey, Uint8Array.of(0xac)));
}

/**
 * The P2PKH output script in hex: OP_DUP OP_HASH160 push(HASH160(pubkey)) OP_EQUALVERIFY OP_CHECKSIG.
 * @param {Uint8Array|string} pubkey
 * @returns {string}
 */
export function p2pkhScriptHex(pubkey) {
  pubkey = asBytes(pubkey);
  return '76a914' + bytesToHex(hash160(pubkey)) + '88ac';
}
