/**
 * hash.js: the hash functions Bitcoin uses, written out by hand so you can read them.
 *
 * - SHA-256        FIPS 180-4  https://csrc.nist.gov/pubs/fips/180-4/upd1/final
 * - RIPEMD-160     Dobbertin, Bosselaers, Preneel  https://homes.esat.kuleuven.be/~bosselae/ripemd160.html
 * - HMAC-SHA256    RFC 2104 / RFC 4231  https://www.rfc-editor.org/rfc/rfc2104
 * - tagged hashes  BIP-340  https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki
 *
 * Both SHA-256 and RIPEMD-160 work on 32-bit words. JavaScript numbers can hold them, and
 * `x >>> 0` turns a result back into an unsigned 32-bit integer after each addition.
 *
 * These are teaching implementations: correct (tested against the official vectors) but
 * not constant-time and not fast.
 */

import { concatBytes, utf8ToBytes } from './bytes.js';

// ---------------------------------------------------------------------------------------
// SHA-256 (FIPS 180-4, section 6.2)
// ---------------------------------------------------------------------------------------

/** First 32 bits of the fractional parts of the cube roots of the first 64 primes (§4.2.2). */
const K256 = Uint32Array.from([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** First 32 bits of the fractional parts of the square roots of the first 8 primes (§5.3.3). */
const H256 = Uint32Array.from([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

/** Rotate a 32-bit word right by n bits. */
const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
/** Rotate a 32-bit word left by n bits. */
const rotl = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;

// The six logical functions of §4.1.2.
const Ch = (x, y, z) => ((x & y) ^ (~x & z)) >>> 0;
const Maj = (x, y, z) => ((x & y) ^ (x & z) ^ (y & z)) >>> 0;
const Sigma0 = (x) => (rotr(x, 2) ^ rotr(x, 13) ^ rotr(x, 22)) >>> 0;
const Sigma1 = (x) => (rotr(x, 6) ^ rotr(x, 11) ^ rotr(x, 25)) >>> 0;
const sigma0 = (x) => (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
const sigma1 = (x) => (rotr(x, 17) ^ rotr(x, 19) ^ (x >>> 10)) >>> 0;

/**
 * Pad a message to a multiple of 64 bytes (§5.1.1): append a 1 bit, then zeros, then the
 * message length in bits as a 64-bit integer. `littleEndian` is for RIPEMD-160, which
 * writes the length the other way round.
 */
function mdPad(bytes, littleEndian = false) {
  const bitLen = BigInt(bytes.length) * 8n;
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  for (let i = 0; i < 8; i++) {
    const byte = Number((bitLen >> BigInt(8 * i)) & 0xffn);
    if (littleEndian) padded[padded.length - 8 + i] = byte;
    else padded[padded.length - 1 - i] = byte;
  }
  return padded;
}

/**
 * Run SHA-256 over bytes, optionally recording every round (used by sha256 and sha256Trace).
 * @param {Uint8Array} bytes
 * @param {object[]|null} trace  if an array, one entry per 64-byte block is pushed
 */
function sha256Core(bytes, trace) {
  const padded = mdPad(bytes);
  const H = Uint32Array.from(H256);
  const W = new Uint32Array(64);
  const view = new DataView(padded.buffer);
  for (let offset = 0; offset < padded.length; offset += 64) {
    // 1. Message schedule: 16 words from the block, 48 more mixed from earlier ones.
    for (let t = 0; t < 16; t++) W[t] = view.getUint32(offset + 4 * t, false);
    for (let t = 16; t < 64; t++) {
      W[t] = (sigma1(W[t - 2]) + W[t - 7] + sigma0(W[t - 15]) + W[t - 16]) >>> 0;
    }
    // 2. Working variables start as the current hash value.
    let [a, b, c, d, e, f, g, h] = H;
    const rounds = trace ? [] : null;
    // 3. 64 rounds of compression.
    for (let t = 0; t < 64; t++) {
      const T1 = (h + Sigma1(e) + Ch(e, f, g) + K256[t] + W[t]) >>> 0;
      const T2 = (Sigma0(a) + Maj(a, b, c)) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + T1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (T1 + T2) >>> 0;
      if (rounds) rounds.push({ t, K: K256[t], W: W[t], T1, T2, state: [a, b, c, d, e, f, g, h] });
    }
    const before = trace ? Array.from(H) : null;
    // 4. Add the compressed chunk to the running hash value.
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
    if (trace) {
      trace.push({
        block: padded.slice(offset, offset + 64),
        schedule: Array.from(W),
        before,
        rounds,
        after: Array.from(H),
      });
    }
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  H.forEach((word, i) => outView.setUint32(4 * i, word, false));
  return { digest: out, padded };
}

/**
 * SHA-256 of a byte array, as 32 bytes.
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 * @see https://csrc.nist.gov/pubs/fips/180-4/upd1/final
 */
export function sha256(bytes) {
  return sha256Core(bytes, null).digest;
}

/**
 * SHA-256 with every internal step exposed, for visualisation.
 *
 * Returns `{ padded, blocks, digest }` where `padded` is the padded message and each entry
 * of `blocks` is
 * `{ block, schedule, before, rounds, after }`:
 * - `block`: the 64 message bytes, `schedule`: the 64 words W[0..63],
 * - `before` / `after`: the eight hash words H0..H7 before and after this block,
 * - `rounds`: 64 entries `{ t, K, W, T1, T2, state }`, where `state` is [a,b,c,d,e,f,g,h]
 *   after round t. All words are plain Numbers in 0 … 2^32-1.
 * @param {Uint8Array} bytes
 * @returns {{padded: Uint8Array, blocks: object[], digest: Uint8Array}}
 */
export function sha256Trace(bytes) {
  const blocks = [];
  const { digest, padded } = sha256Core(bytes, blocks);
  return { padded, blocks, digest };
}

/**
 * Double SHA-256, sha256(sha256(x)), used for Bitcoin block hashes, txids and Base58Check.
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function sha256d(bytes) {
  return sha256(sha256(bytes));
}

// ---------------------------------------------------------------------------------------
// RIPEMD-160 (https://homes.esat.kuleuven.be/~bosselae/ripemd/rmd160.txt)
// Two parallel "lines" of 80 steps each, combined at the end.
// ---------------------------------------------------------------------------------------

/** Which message word each step reads: left line (r) and right line (r'). */
const RMD_R = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
  7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8,
  3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12,
  1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2,
  4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13,
];
const RMD_RP = [
  5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12,
  6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2,
  15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13,
  8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14,
  12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11,
];
/** How far each step rotates: left line (s) and right line (s'). */
const RMD_S = [
  11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8,
  7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12,
  11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5,
  11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12,
  9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6,
];
const RMD_SP = [
  8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6,
  9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11,
  9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5,
  15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8,
  8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11,
];
/** Round constants, one per group of 16 steps (from square and cube roots of 2, 3, 5, 7). */
const RMD_K = [0x00000000, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e];
const RMD_KP = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0x00000000];

/** The five boolean functions f1..f5; group j uses f(j). */
function rmdF(group, x, y, z) {
  switch (group) {
    case 0: return (x ^ y ^ z) >>> 0;
    case 1: return ((x & y) | (~x & z)) >>> 0;
    case 2: return ((x | ~y) ^ z) >>> 0;
    case 3: return ((x & z) | (y & ~z)) >>> 0;
    default: return (x ^ (y | ~z)) >>> 0;
  }
}

/**
 * RIPEMD-160 of a byte array, as 20 bytes. Bitcoin uses it (after SHA-256) to shorten
 * public keys into the 20-byte "public key hash" inside addresses.
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 * @see https://homes.esat.kuleuven.be/~bosselae/ripemd160.html
 */
export function ripemd160(bytes) {
  const padded = mdPad(bytes, true);
  const view = new DataView(padded.buffer);
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const X = new Array(16);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) X[i] = view.getUint32(offset + 4 * i, true); // little-endian
    let [al, bl, cl, dl, el] = h; // left line
    let [ar, br, cr, dr, er] = h; // right line
    for (let j = 0; j < 80; j++) {
      const group = Math.floor(j / 16);
      // Left line uses f1, f2, f3, f4, f5 in that order...
      let T = (rotl((al + rmdF(group, bl, cl, dl) + X[RMD_R[j]] + RMD_K[group]) >>> 0, RMD_S[j]) + el) >>> 0;
      [al, el, dl, cl, bl] = [el, dl, rotl(cl, 10), bl, T];
      // ...the right line uses them in reverse: f5, f4, f3, f2, f1.
      T = (rotl((ar + rmdF(4 - group, br, cr, dr) + X[RMD_RP[j]] + RMD_KP[group]) >>> 0, RMD_SP[j]) + er) >>> 0;
      [ar, er, dr, cr, br] = [er, dr, rotl(cr, 10), br, T];
    }
    // Combine the two lines with the previous state.
    const T = (h[1] + cl + dr) >>> 0;
    h[1] = (h[2] + dl + er) >>> 0;
    h[2] = (h[3] + el + ar) >>> 0;
    h[3] = (h[4] + al + br) >>> 0;
    h[4] = (h[0] + bl + cr) >>> 0;
    h[0] = T;
  }
  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  h.forEach((word, i) => outView.setUint32(4 * i, word, true));
  return out;
}

/**
 * HASH160 = RIPEMD-160(SHA-256(x)), the 20-byte hash inside P2PKH and P2WPKH addresses.
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function hash160(bytes) {
  return ripemd160(sha256(bytes));
}

// ---------------------------------------------------------------------------------------
// HMAC (RFC 2104) and BIP-340 tagged hashes
// ---------------------------------------------------------------------------------------

/**
 * HMAC-SHA256(key, message): a keyed hash. Used by RFC 6979 to derive ECDSA nonces.
 * HMAC(K, m) = H((K' ⊕ opad) ‖ H((K' ⊕ ipad) ‖ m)), with K' the key padded to 64 bytes
 * (or hashed first if longer than 64 bytes).
 * @param {Uint8Array} key
 * @param {Uint8Array} message
 * @returns {Uint8Array}
 * @see https://www.rfc-editor.org/rfc/rfc2104
 */
export function hmacSha256(key, message) {
  const BLOCK = 64;
  if (key.length > BLOCK) key = sha256(key);
  const ipad = new Uint8Array(BLOCK).fill(0x36);
  const opad = new Uint8Array(BLOCK).fill(0x5c);
  for (let i = 0; i < key.length; i++) {
    ipad[i] ^= key[i];
    opad[i] ^= key[i];
  }
  return sha256(concatBytes(opad, sha256(concatBytes(ipad, message))));
}

/**
 * BIP-340 tagged hash: SHA256(SHA256(tag) ‖ SHA256(tag) ‖ msg₁ ‖ msg₂ ‖ …).
 * Prefixing a hash of the tag keeps hashes made for different purposes
 * ("BIP0340/challenge", "TapTweak", …) from ever colliding with each other.
 * @param {string|Uint8Array} tag  e.g. "BIP0340/challenge"
 * @param {...Uint8Array} msgs
 * @returns {Uint8Array}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki#design
 */
export function taggedHash(tag, ...msgs) {
  const tagHash = sha256(typeof tag === 'string' ? utf8ToBytes(tag) : tag);
  return sha256(concatBytes(tagHash, tagHash, ...msgs));
}
