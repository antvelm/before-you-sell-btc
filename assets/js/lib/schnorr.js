/**
 * schnorr.js: BIP-340 Schnorr signatures on secp256k1, used by Taproot (2021).
 *
 * Compared with ECDSA: public keys are 32-byte x-coordinates ("x-only", the y is always
 * taken to be the even one), signatures are 64 bytes (R.x ‖ s), and the signing equation is
 * linear,  s = k + e·d (mod n)  with e = hash(R ‖ P ‖ m),  which makes multisig and batch
 * verification easy.
 *
 * This follows the reference code in the BIP step by step.
 * @see https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki
 *
 * Teaching code: not constant-time. Never use these keys for real funds.
 */

import { secp256k1, scalarMult, pointAdd, pointNeg } from './ec.js';
import { mod, modPow } from './modmath.js';
import { bigintToBytes, bytesToBigint, concatBytes, hexToBytes, randomBytes } from './bytes.js';
import { taggedHash } from './hash.js';

const { p, n, G } = secp256k1;

/** 32-byte big-endian encoding of an integer: bytes(x) in the BIP. */
const bytes32 = (x) => bigintToBytes(x, 32);
/** has_even_y(P) in the BIP. */
const hasEvenY = (P) => P.y % 2n === 0n;
/** Accept hex strings as well as bytes. */
const asBytes = (v) => (typeof v === 'string' ? hexToBytes(v) : v);

/** Accept a private key as BigInt, Number, hex or 32 bytes, and check 1 ≤ d < n. */
function toSecret(priv) {
  const d = priv instanceof Uint8Array || typeof priv === 'string' ? bytesToBigint(asBytes(priv)) : BigInt(priv);
  if (d < 1n || d >= n) throw new RangeError('private key must be in [1, n-1]');
  return d;
}

/**
 * lift_x(x): the point with this x-coordinate and an even y, or null if there is none.
 * Uses y = c^((p+1)/4), which is a square root because p ≡ 3 (mod 4).
 * @param {bigint} x
 * @returns {{x: bigint, y: bigint}|null}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki#specification
 */
export function liftX(x) {
  x = BigInt(x);
  if (x < 0n || x >= p) return null;
  const c = mod(x * x * x + 7n, p);
  const y = modPow(c, (p + 1n) / 4n, p);
  if (mod(y * y, p) !== c) return null;
  return { x, y: y % 2n === 0n ? y : p - y };
}

/**
 * The 32-byte x-only public key: the x-coordinate of d·G.
 * @param {bigint|number|Uint8Array|string} priv
 * @returns {Uint8Array}
 */
export function xOnlyPublicKey(priv) {
  return bytes32(scalarMult(secp256k1, toSecret(priv), G).x);
}

/**
 * BIP-340 signing. Returns the 64-byte signature R.x ‖ s.
 * @param {Uint8Array|string} msg  the message (normally a 32-byte hash; any length is allowed)
 * @param {bigint|number|Uint8Array|string} priv
 * @param {Uint8Array|string} [auxRand32]  32 bytes of fresh randomness (random if omitted)
 * @returns {Uint8Array}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki#default-signing
 */
export function schnorrSign(msg, priv, auxRand32 = randomBytes(32)) {
  msg = asBytes(msg);
  const a = asBytes(auxRand32);
  if (a.length !== 32) throw new Error('schnorrSign: aux_rand must be 32 bytes');
  const d0 = toSecret(priv);
  const P = scalarMult(secp256k1, d0, G);
  // Use the key whose public point has an even y.
  const d = hasEvenY(P) ? d0 : n - d0;
  // Mask the key with hashed randomness, then hash everything into the nonce.
  const t = bytes32(d ^ bytesToBigint(taggedHash('BIP0340/aux', a)));
  const rand = taggedHash('BIP0340/nonce', t, bytes32(P.x), msg);
  const k0 = mod(bytesToBigint(rand), n);
  if (k0 === 0n) throw new Error('schnorrSign: nonce is zero (astronomically unlikely)');
  const R = scalarMult(secp256k1, k0, G);
  const k = hasEvenY(R) ? k0 : n - k0;
  const e = mod(bytesToBigint(taggedHash('BIP0340/challenge', bytes32(R.x), bytes32(P.x), msg)), n);
  const sig = concatBytes(bytes32(R.x), bytes32(mod(k + e * d, n)));
  // The BIP recommends checking our own signature before releasing it.
  if (!schnorrVerify(sig, msg, bytes32(P.x))) throw new Error('schnorrSign: produced an invalid signature');
  return sig;
}

/**
 * BIP-340 verification: checks s·G − e·P has an even y and x-coordinate r.
 * @param {Uint8Array|string} sig  64 bytes
 * @param {Uint8Array|string} msg
 * @param {Uint8Array|string} publicKey  32-byte x-only key
 * @returns {boolean}
 * @see https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki#verification
 */
export function schnorrVerify(sig, msg, publicKey) {
  sig = asBytes(sig);
  msg = asBytes(msg);
  publicKey = asBytes(publicKey);
  if (sig.length !== 64 || publicKey.length !== 32) return false;
  const P = liftX(bytesToBigint(publicKey));
  if (P === null) return false;
  const r = bytesToBigint(sig.subarray(0, 32));
  const s = bytesToBigint(sig.subarray(32, 64));
  if (r >= p || s >= n) return false;
  const e = mod(bytesToBigint(taggedHash('BIP0340/challenge', sig.subarray(0, 32), publicKey, msg)), n);
  const R = pointAdd(secp256k1, scalarMult(secp256k1, s, G), pointNeg(secp256k1, scalarMult(secp256k1, e, P)));
  if (R === null || !hasEvenY(R) || R.x !== r) return false;
  return true;
}

/**
 * BIP-341 Taproot output key: Q = P + t·G with t = hash_TapTweak(P.x ‖ merkleRoot).
 * With no script tree (BIP-86 key-path-only wallets) the merkle root is empty.
 * @param {Uint8Array|string} internalXOnly  32-byte x-only internal key
 * @param {Uint8Array} [merkleRoot]  32-byte script tree root, omitted for key-path only
 * @returns {{outputKey: Uint8Array, parity: number, tweak: bigint}}  outputKey is x-only
 * @see https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki#constructing-and-spending-taproot-outputs
 * @see https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki#address-derivation
 */
export function taprootTweakPublicKey(internalXOnly, merkleRoot = new Uint8Array(0)) {
  internalXOnly = asBytes(internalXOnly);
  const P = liftX(bytesToBigint(internalXOnly));
  if (P === null) throw new Error('taprootTweakPublicKey: internal key is not a valid x-coordinate');
  const tweak = bytesToBigint(taggedHash('TapTweak', internalXOnly, merkleRoot));
  if (tweak >= n) throw new Error('taprootTweakPublicKey: tweak out of range');
  const Q = pointAdd(secp256k1, P, scalarMult(secp256k1, tweak, G));
  if (Q === null) throw new Error('taprootTweakPublicKey: tweaked key is infinity');
  return { outputKey: bytes32(Q.x), parity: Number(Q.y & 1n), tweak };
}
