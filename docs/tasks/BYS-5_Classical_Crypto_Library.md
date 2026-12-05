# BYS-5: Classical crypto library

**Status:** check · **Decision:** [BYS-OD-19](../decisions/BYS-OD-19_Official_Test_Vectors_Gate_Deploy.md) · **Needs:** nothing

## Goal

Chapters 1–8 have tested modular maths, SHA-256, RSA, elliptic curves, ECDSA, Schnorr and address encoding to build widgets on.

## Done when

- `npm test` passes against NIST, RFC 4231/6979, BIP-340, BIP-173/350 and BIP-86 vectors.
- Private key 1 gives `1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH` (compressed P2PKH).

## Checklist

- [x] `bytes.js`, `modmath.js`
- [x] `hash.js` (SHA-256 with round trace, RIPEMD-160, HMAC, tagged hash)
- [x] `rsa.js`
- [x] `ec.js` (generic curve, secp256k1, toy curve over GF(97))
- [x] `ecdsa.js` (RFC 6979, low-S, nonce-reuse recovery)
- [x] `schnorr.js` (BIP-340)
- [x] `encoding.js` (base58check, bech32/m, P2PKH, P2WPKH, P2TR)
- [x] Tests for all of the above

## Notes

- 2026-12-05: Built by a sub-agent. 92 tests of its own (135 in the whole suite) pass against NIST SHA-256, RIPEMD-160, RFC 4231 HMAC, all 19 BIP-340 rows, BIP-173/350 valid+invalid, BIP-86, Bitcoin Core base58, RFC 6979 nonces (python-ecdsa, bitcoinjs-lib), plus cross-checks against node:crypto (SHA-256, ECDH, ECDSA both ways).
- 2026-12-05: Not verified at the source: the r,s values for "Satoshi Nakamoto" with key 1 and the FIPS 180-2 "abc" round values were written from memory (both are consistent with independently published nonce/digest). WIF for key 1 is round-trip-tested only.
- 2026-12-05: Fixed `npm test` to `node --test "tests/**/*.test.js"` (Node 24 treats a bare directory as a module path).
