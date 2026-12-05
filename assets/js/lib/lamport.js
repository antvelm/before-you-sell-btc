/**
 * lamport.js: hash-based one-time signatures (Lamport and a small Winternitz variant).
 *
 * TOY CODE FOR TEACHING. The ideas are the real ones, but this is not a hardened
 * implementation. Never use these keys for real funds.
 *
 * Hash-based signatures need nothing but a hash function, so their security does not rest on
 * factoring or discrete logarithms, the problems Shor's algorithm breaks. Their catch: each key
 * may sign only ONE message. Signing twice reveals enough secrets for forgery; see
 * lamportForgeFromTwoSignatures below. Real schemes (XMSS, RFC 8391; SPHINCS+/SLH-DSA, FIPS 205)
 * build many-time signatures from trees of one-time keys.
 *
 * - Lamport, "Constructing Digital Signatures from a One Way Function" (1979):
 *   https://www.microsoft.com/en-us/research/publication/constructing-digital-signatures-one-way-function/
 * - Winternitz OTS (WOTS+) as standardised in RFC 8391 §3: https://www.rfc-editor.org/rfc/rfc8391#section-3
 * - FIPS 205 (SLH-DSA): https://csrc.nist.gov/pubs/fips/205/final
 */

import { sha256 } from './hash.js';
import { concatBytes, equalBytes, randomBytes, utf8ToBytes } from './bytes.js';

/** SHA-256 output size: every secret, public value and signature piece is this long. */
const HASH_BYTES = 32;
/** We sign the 256-bit SHA-256 digest of the message, one bit at a time. */
const DIGEST_BITS = 256;

/**
 * A repeatable "random" byte source for demos and tests: SHA-256(seed ‖ counter).
 * Deterministic, so NOT suitable for real keys.
 * @param {string | Uint8Array} seed
 * @returns {(n: number) => Uint8Array}
 */
export function seededByteSource(seed) {
  const seedBytes = typeof seed === 'string' ? utf8ToBytes(seed) : seed;
  let counter = 0;
  return function nextBytes(n) {
    const out = new Uint8Array(n);
    for (let filled = 0; filled < n; filled += HASH_BYTES) {
      const block = sha256(concatBytes(seedBytes, utf8ToBytes(`:${counter++}`)));
      out.set(block.subarray(0, Math.min(HASH_BYTES, n - filled)), filled);
    }
    return out;
  };
}

/**
 * The 256 bits of SHA-256(message), most significant bit of the first byte first.
 * @param {Uint8Array} msgBytes
 * @returns {number[]} 256 entries, each 0 or 1
 */
export function messageHashBits(msgBytes) {
  const digest = sha256(msgBytes);
  return Array.from({ length: DIGEST_BITS }, (_, i) => (digest[i >> 3] >> (7 - (i & 7))) & 1);
}

// ---------------------------------------------------------------------------------------------
// Lamport signatures
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {Array<[Uint8Array, Uint8Array]>} LamportKeyPairs 256 pairs: [value for bit 0, value for bit 1]
 */

/**
 * Generate a Lamport key pair.
 * Private key: 256 pairs of random 32-byte secrets. Public key: the SHA-256 of each secret.
 * @param {(n: number) => Uint8Array} [rng=randomBytes] source of random bytes
 * @returns {{sk: LamportKeyPairs, pk: LamportKeyPairs}}
 */
export function lamportKeygen(rng = randomBytes) {
  const sk = [];
  const pk = [];
  for (let i = 0; i < DIGEST_BITS; i++) {
    const pair = [rng(HASH_BYTES), rng(HASH_BYTES)];
    sk.push(pair);
    pk.push([sha256(pair[0]), sha256(pair[1])]);
  }
  return { sk, pk };
}

/**
 * Sign: hash the message, and for bit i of the hash reveal secret sk[i][bit].
 * Reveals exactly half of the private key, which is why a key must never sign twice.
 * @param {Uint8Array} msgBytes
 * @param {LamportKeyPairs} sk
 * @returns {Uint8Array[]} 256 revealed secrets
 */
export function lamportSign(msgBytes, sk) {
  return messageHashBits(msgBytes).map((bit, i) => sk[i][bit]);
}

/**
 * Verify: hash each revealed secret and compare it with the public value for that bit.
 * @param {Uint8Array} msgBytes
 * @param {Uint8Array[]} sig
 * @param {LamportKeyPairs} pk
 * @returns {boolean}
 */
export function lamportVerify(msgBytes, sig, pk) {
  if (!Array.isArray(sig) || sig.length !== DIGEST_BITS) return false;
  const bits = messageHashBits(msgBytes);
  return bits.every((bit, i) => equalBytes(sha256(sig[i]), pk[i][bit]));
}

/**
 * Sizes of Lamport keys and signatures over SHA-256, in bytes.
 * Compare: a Bitcoin Schnorr signature is 64 bytes and its public key 32 bytes.
 * @returns {{privateKeyBytes: number, publicKeyBytes: number, signatureBytes: number,
 *   publicKeyHashBytes: number}}
 */
export function lamportSizes() {
  return {
    privateKeyBytes: 2 * DIGEST_BITS * HASH_BYTES, // 16,384
    publicKeyBytes: 2 * DIGEST_BITS * HASH_BYTES, // 16,384
    signatureBytes: DIGEST_BITS * HASH_BYTES, // 8,192
    publicKeyHashBytes: HASH_BYTES, // if you publish only SHA-256(pk), as an address would
  };
}

/**
 * SHA-256 of the concatenated public key: a 32-byte fingerprint, like a hash-based address.
 * @param {LamportKeyPairs} pk
 */
export function lamportPublicKeyHash(pk) {
  return sha256(concatBytes(...pk.flat()));
}

/**
 * What an attacker learns from several signatures made with the SAME Lamport key.
 *
 * For each bit position, every signature reveals one of the two secrets. Where two messages'
 * hashes differ, both secrets of that position are now public, and the attacker can choose
 * that bit of a forged message's hash freely. Where they agree, the bit is still pinned.
 *
 * @param {Array<{msg: Uint8Array, sig: Uint8Array[]}>} signed messages and their signatures
 * @returns {{
 *   revealed: Array<[Uint8Array | null, Uint8Array | null]>,
 *   revealedCount: number,
 *   freeBits: number,
 *   fixedBits: number,
 *   fixedPositions: Array<{index: number, bit: number}>,
 *   expectedTries: number,
 *   sign: (msgBytes: Uint8Array) => Uint8Array[] | null,
 * }} `freeBits` = positions with both secrets known; `expectedTries` ≈ 2^fixedBits messages an
 *   attacker must try before one's hash matches all pinned bits; `sign` forges a signature
 *   when the revealed secrets allow it, else returns null.
 */
export function lamportForgeFromSignatures(signed) {
  /** @type {Array<[Uint8Array | null, Uint8Array | null]>} */
  const revealed = Array.from({ length: DIGEST_BITS }, () => [null, null]);
  for (const { msg, sig } of signed) {
    messageHashBits(msg).forEach((bit, i) => {
      revealed[i][bit] = sig[i];
    });
  }
  let freeBits = 0;
  let revealedCount = 0;
  const fixedPositions = [];
  revealed.forEach(([zero, one], index) => {
    revealedCount += (zero ? 1 : 0) + (one ? 1 : 0);
    if (zero && one) freeBits++;
    else fixedPositions.push({ index, bit: zero ? 0 : 1 });
  });
  const fixedBits = DIGEST_BITS - freeBits;

  const sign = (msgBytes) => {
    const bits = messageHashBits(msgBytes);
    if (bits.some((bit, i) => revealed[i][bit] === null)) return null;
    return bits.map((bit, i) => revealed[i][bit]);
  };

  return {
    revealed,
    revealedCount,
    freeBits,
    fixedBits,
    fixedPositions,
    expectedTries: 2 ** fixedBits,
    sign,
  };
}

/**
 * The classic key-reuse mistake: two messages signed with one Lamport key.
 * On average the two hashes differ in 128 positions, so about 128 of the 256 hash bits are now
 * free for the attacker. The other ~128 are still pinned, so forging needs ~2^128 tries: two
 * signatures already halve the security, and every further reuse halves the pinned bits again.
 * @param {Uint8Array} msg1
 * @param {Uint8Array[]} sig1
 * @param {Uint8Array} msg2
 * @param {Uint8Array[]} sig2
 * @returns {ReturnType<typeof lamportForgeFromSignatures>}
 */
export function lamportForgeFromTwoSignatures(msg1, sig1, msg2, sig2) {
  return lamportForgeFromSignatures([
    { msg: msg1, sig: sig1 },
    { msg: msg2, sig: sig2 },
  ]);
}

/**
 * Brute-force a forgery: try messages `makeMessage(0)`, `makeMessage(1)`, … until one can be
 * signed with the leaked secrets. Practical only when few bits are pinned (many reuses).
 * @param {ReturnType<typeof lamportForgeFromSignatures>} leak
 * @param {(attempt: number) => Uint8Array} makeMessage
 * @param {number} [maxTries=100000]
 * @returns {{msg: Uint8Array, sig: Uint8Array[], tries: number} | null}
 */
export function lamportFindForgery(leak, makeMessage, maxTries = 100000) {
  for (let i = 0; i < maxTries; i++) {
    const msg = makeMessage(i);
    const sig = leak.sign(msg);
    if (sig) return { msg, sig, tries: i + 1 };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Winternitz one-time signatures (simplified W-OTS)
// ---------------------------------------------------------------------------------------------

/**
 * Parameters of W-OTS for Winternitz parameter w (a power of two from 2 to 256).
 * The digest is cut into len1 digits in base w; a checksum adds len2 more digits.
 * Bigger w = shorter keys and signatures but more hashing (each chain is w − 1 hashes long).
 * Formulas from RFC 8391 §3.1.1: https://www.rfc-editor.org/rfc/rfc8391#section-3.1.1
 * @param {number} [w=16]
 */
export function winternitzParams(w = 16) {
  const log2w = Math.log2(w);
  if (!Number.isInteger(log2w) || log2w < 1 || log2w > 8) {
    throw new RangeError('w must be a power of two from 2 to 256');
  }
  const len1 = Math.ceil(DIGEST_BITS / log2w);
  const len2 = Math.floor(Math.log2(len1 * (w - 1)) / log2w) + 1;
  const len = len1 + len2;
  return {
    w,
    log2w,
    len1,
    len2,
    len,
    privateKeyBytes: len * HASH_BYTES,
    publicKeyBytes: len * HASH_BYTES,
    signatureBytes: len * HASH_BYTES,
    /** Hash calls to make a key pair (each chain walked to its end). */
    keygenHashes: len * (w - 1),
  };
}

/**
 * Apply SHA-256 `steps` times. Real WOTS+ mixes in a per-step bitmask and address; this
 * teaching version uses the bare hash.
 * @param {Uint8Array} value
 * @param {number} steps
 */
export function hashChain(value, steps) {
  let out = value;
  for (let i = 0; i < steps; i++) out = sha256(out);
  return out;
}

/**
 * The base-w digits to sign: len1 digits of SHA-256(message) followed by len2 checksum digits.
 * The checksum Σ(w − 1 − digit) stops forgers from just hashing a signature chain further
 * forward: raising any message digit lowers the checksum, which would need a chain walked
 * backwards, i.e. a hash inverted.
 * @param {Uint8Array} msgBytes
 * @param {number} w
 * @returns {number[]} len digits, each 0 … w − 1
 */
export function winternitzDigits(msgBytes, w) {
  const { log2w, len1, len2 } = winternitzParams(w);
  const digest = sha256(msgBytes);
  const digits = [];
  // Read the digest as a bit string, log2w bits at a time, most significant first.
  for (let d = 0; d < len1; d++) {
    let value = 0;
    for (let b = 0; b < log2w; b++) {
      const bitIndex = d * log2w + b;
      const bit = bitIndex < DIGEST_BITS ? (digest[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1 : 0;
      value = (value << 1) | bit;
    }
    digits.push(value);
  }
  let checksum = digits.reduce((sum, digit) => sum + (w - 1 - digit), 0);
  const checksumDigits = [];
  for (let d = 0; d < len2; d++) {
    checksumDigits.unshift(checksum % w);
    checksum = Math.floor(checksum / w);
  }
  return [...digits, ...checksumDigits];
}

/**
 * W-OTS key pair: len random secrets; each public value is its secret hashed w − 1 times.
 * @param {{w?: number, rng?: (n: number) => Uint8Array}} [options]
 * @returns {{sk: {w: number, chains: Uint8Array[]}, pk: {w: number, chains: Uint8Array[]}}}
 */
export function winternitzKeygen({ w = 16, rng = randomBytes } = {}) {
  const { len } = winternitzParams(w);
  const skChains = Array.from({ length: len }, () => rng(HASH_BYTES));
  const pkChains = skChains.map((secret) => hashChain(secret, w - 1));
  return { sk: { w, chains: skChains }, pk: { w, chains: pkChains } };
}

/**
 * W-OTS sign: for each digit d, publish the secret hashed d times.
 * @param {Uint8Array} msgBytes
 * @param {{w: number, chains: Uint8Array[]}} sk
 * @returns {Uint8Array[]}
 */
export function winternitzSign(msgBytes, sk) {
  return winternitzDigits(msgBytes, sk.w).map((d, i) => hashChain(sk.chains[i], d));
}

/**
 * W-OTS verify: hash each signature piece the remaining w − 1 − d times; it must land on the
 * public value.
 * @param {Uint8Array} msgBytes
 * @param {Uint8Array[]} sig
 * @param {{w: number, chains: Uint8Array[]}} pk
 * @returns {boolean}
 */
export function winternitzVerify(msgBytes, sig, pk) {
  const digits = winternitzDigits(msgBytes, pk.w);
  if (!Array.isArray(sig) || sig.length !== digits.length) return false;
  return digits.every((d, i) => equalBytes(hashChain(sig[i], pk.w - 1 - d), pk.chains[i]));
}

