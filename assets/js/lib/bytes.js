/**
 * bytes.js: small helpers for moving between bytes, hex strings, text and BigInts.
 *
 * Everything in this library works on `Uint8Array` (raw bytes) and `BigInt` (big integers).
 * Bitcoin serialises integers big-endian (most significant byte first) almost everywhere
 * that matters here, so that is what these helpers use.
 *
 * Pure ES module: no DOM, no globals, no dependencies.
 */

/**
 * Convert a hex string such as "deadBEEF" into bytes. Case does not matter.
 * An optional "0x" prefix is accepted.
 * @param {string} hex
 * @returns {Uint8Array}
 */
export function hexToBytes(hex) {
  if (typeof hex !== 'string') throw new TypeError('hexToBytes: expected a string');
  if (hex.startsWith('0x') || hex.startsWith('0X')) hex = hex.slice(2);
  if (hex.length % 2 !== 0) throw new Error('hexToBytes: hex string must have an even length');
  if (!/^[0-9a-fA-F]*$/.test(hex)) throw new Error('hexToBytes: invalid hex character');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  }
  return out;
}

/**
 * Convert bytes into a lowercase hex string, two characters per byte.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function bytesToHex(bytes) {
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return hex;
}

/**
 * Encode a JavaScript string as UTF-8 bytes (what you get when you "type a message").
 * @param {string} str
 * @returns {Uint8Array}
 */
export function utf8ToBytes(str) {
  return new TextEncoder().encode(str);
}

/**
 * Decode UTF-8 bytes back into a JavaScript string.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function bytesToUtf8(bytes) {
  return new TextDecoder().decode(bytes);
}

/**
 * Glue several byte arrays together, in order.
 * @param {...Uint8Array} arrays
 * @returns {Uint8Array}
 */
export function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

/**
 * Do two byte arrays hold exactly the same bytes?
 * (Not constant-time: fine for teaching, not for comparing secrets in production.)
 * @param {Uint8Array} a
 * @param {Uint8Array} b
 * @returns {boolean}
 */
export function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Write a non-negative BigInt as big-endian bytes.
 * With `len`, the result is left-padded with zeros to exactly `len` bytes (throws if it
 * does not fit). Without `len`, the shortest encoding is used (at least one byte).
 * @param {bigint|number} n
 * @param {number} [len]
 * @returns {Uint8Array}
 */
export function bigintToBytes(n, len) {
  n = BigInt(n);
  if (n < 0n) throw new RangeError('bigintToBytes: negative numbers are not supported');
  let hex = n.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  if (len === undefined) return hexToBytes(hex);
  if (hex.length / 2 > len) throw new RangeError(`bigintToBytes: ${n} does not fit in ${len} bytes`);
  return hexToBytes(hex.padStart(2 * len, '0'));
}

/**
 * Read big-endian bytes as a non-negative BigInt. Empty input gives 0n.
 * @param {Uint8Array} bytes
 * @returns {bigint}
 */
export function bytesToBigint(bytes) {
  if (bytes.length === 0) return 0n;
  return BigInt('0x' + bytesToHex(bytes));
}

/**
 * `n` cryptographically secure random bytes, from the platform's CSPRNG
 * (`crypto.getRandomValues`, available in browsers and in Node 19+).
 * @param {number} n
 * @returns {Uint8Array}
 */
export function randomBytes(n) {
  const out = new Uint8Array(n);
  // getRandomValues refuses more than 65536 bytes per call, so fill in chunks.
  for (let i = 0; i < n; i += 65536) {
    globalThis.crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  }
  return out;
}
