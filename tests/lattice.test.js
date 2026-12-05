import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Lat from '../assets/js/lib/lattice.js';

const close = (actual, expected, tol = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tol, `expected ${expected}, got ${actual}`);

/** Does every vector of `basisB` have integer coordinates in `basisA`? */
const insideLattice = (basisA, basisB) =>
  basisB.every((v) => Lat.toCoefficients(basisA, v).every((c) => Math.abs(c - Math.round(c)) < 1e-9));

const GOOD = [[5, 1], [-2, 6]]; // determinant 32, nearly orthogonal

test('determinant, toCoefficients and combine', () => {
  assert.equal(Lat.determinant(GOOD), 32);
  assert.deepEqual(Lat.combine(GOOD, [2, -1]), [12, -4]);
  const [i, j] = Lat.toCoefficients(GOOD, [12, -4]);
  close(i, 2);
  close(j, -1);
  assert.throws(() => Lat.toCoefficients([[1, 2], [2, 4]], [0, 0]), /parallel/);
});

test('latticePoints lists every point in the window', () => {
  const square = Lat.latticePoints([[1, 0], [0, 1]], { xMin: -2, xMax: 2, yMin: -2, yMax: 2 });
  assert.equal(square.length, 25);
  const skew = Lat.latticePoints([[2, 1], [1, 3]], { xMin: -10, xMax: 10, yMin: -10, yMax: 10 });
  // Area 400 / cell area 5 ≈ 80 points, give or take the boundary.
  assert.ok(skew.length > 65 && skew.length < 100, `${skew.length} points`);
  for (const p of skew) assert.deepEqual(Lat.combine([[2, 1], [1, 3]], [p.i, p.j]), [p.x, p.y]);
  assert.ok(skew.some((p) => p.x === 0 && p.y === 0));
});

test('babaiRound is exact for an orthogonal basis', () => {
  const basis = [[3, 0], [0, 2]];
  const res = Lat.babaiRound(basis, [4.4, -2.9]);
  assert.deepEqual(res.point, [3, -2]);
  assert.deepEqual(res.coefficients, [1, -1]);
  close(res.distance, Math.hypot(1.4, 0.9));
});

test('babaiRound does much better with a good basis than a bad basis of the same lattice', () => {
  const rng = Lat.seededRng(11);
  const { basis: bad } = Lat.randomBadBasis(GOOD, { rng, steps: 8 });
  let goodTotal = 0;
  let badTotal = 0;
  for (let k = 0; k < 200; k++) {
    const target = [rng() * 60 - 30, rng() * 60 - 30];
    const g = Lat.babaiRound(GOOD, target);
    const b = Lat.babaiRound(bad, target);
    assert.ok(insideLattice(GOOD, [b.point]), 'Babai with the bad basis still lands on the lattice');
    goodTotal += g.distance;
    badTotal += b.distance;
  }
  assert.ok(badTotal > 3 * goodTotal, `good ${goodTotal}, bad ${badTotal}`);
});

test('randomBadBasis keeps the lattice and worsens the basis', () => {
  const { basis, unimodular } = Lat.randomBadBasis(GOOD, { rng: Lat.seededRng(5), steps: 6 });
  assert.equal(Math.abs(Lat.determinant(unimodular)), 1);
  assert.equal(Math.abs(Lat.determinant(basis)), Math.abs(Lat.determinant(GOOD)));
  assert.ok(insideLattice(GOOD, basis) && insideLattice(basis, GOOD));
  const goodQ = Lat.basisQuality(GOOD);
  const badQ = Lat.basisQuality(basis);
  assert.ok(badQ.hadamardRatio < goodQ.hadamardRatio);
  assert.ok(Math.max(...badQ.lengths) > Math.max(...goodQ.lengths));
});

test('basisQuality: orthogonal basis has Hadamard ratio 1', () => {
  const q = Lat.basisQuality([[3, 0], [0, 7]]);
  close(q.hadamardRatio, 1);
  close(q.orthogonalityDefect, 1);
  close(q.angleDegrees, 90);
  assert.equal(q.determinant, 21);
  assert.ok(Lat.basisQuality([[1, 0], [10, 1]]).hadamardRatio < 0.4);
});

test('gaussReduce gives a reduced basis of the same lattice (det preserved up to sign)', () => {
  const rng = Lat.seededRng(2024);
  for (let trial = 0; trial < 50; trial++) {
    const good = [
      [Math.floor(rng() * 11) - 5, Math.floor(rng() * 11) - 5],
      [Math.floor(rng() * 11) - 5, Math.floor(rng() * 11) - 5],
    ];
    if (Lat.determinant(good) === 0) continue;
    const { basis: bad } = Lat.randomBadBasis(good, { rng, steps: 8 });
    const { basis: reduced, steps } = Lat.gaussReduce(bad);
    assert.equal(Math.abs(Lat.determinant(reduced)), Math.abs(Lat.determinant(bad)));
    assert.ok(Lat.isGaussReduced(reduced), `not reduced: ${JSON.stringify(reduced)}`);
    assert.ok(insideLattice(bad, reduced) && insideLattice(reduced, bad));
    assert.ok(steps.length >= 1 && steps[0].action === 'start');
    // b1 is a shortest nonzero vector: no lattice point near the origin is shorter.
    const r = Lat.basisQuality(reduced).lengths[0];
    const nearby = Lat.latticePoints(reduced, { xMin: -r, xMax: r, yMin: -r, yMax: r });
    for (const p of nearby) {
      if (p.x !== 0 || p.y !== 0) assert.ok(Math.hypot(p.x, p.y) >= r - 1e-9);
    }
  }
  assert.equal(Lat.isGaussReduced([[1, 0], [10, 1]]), false);
});

test('mod, centered and modInverse', () => {
  assert.equal(Lat.mod(-3, 97), 94);
  assert.equal(Lat.centered(94, 97), -3);
  assert.equal(Lat.centered(48, 97), 48);
  assert.equal(Lat.centered(49, 97), -48);
  for (let a = 1; a < 97; a++) assert.equal((a * Lat.modInverse(a, 97)) % 97, 1);
  assert.throws(() => Lat.modInverse(0, 97));
});

test('LWE round trip for many random bits at the default (toy) parameters', () => {
  const rng = Lat.seededRng(42);
  const keys = Lat.lweKeygen({ rng });
  assert.deepEqual(keys.params, Lat.DEFAULT_LWE_PARAMS);
  assert.equal(keys.publicKey.A.length, 16);
  assert.equal(keys.secretKey.s.length, 8);
  const q = keys.params.q;
  for (let k = 0; k < 500; k++) {
    const bit = rng() < 0.5 ? 0 : 1;
    const ct = Lat.lweEncrypt(keys.publicKey, bit, { rng });
    const dec = Lat.lweDecrypt(keys.secretKey, ct);
    assert.equal(dec.bit, bit);
    // v − ⟨u, s⟩ is exactly noise + bit·⌊q/2⌋ (mod q), and the noise is within budget.
    const noise = Lat.lweNoise(keys, ct);
    assert.equal(Lat.mod(dec.value - noise - bit * Math.floor(q / 2), q), 0);
    assert.ok(Math.abs(noise) < Lat.noiseBudget(q));
  }
  // The default CSPRNG path works too.
  const fresh = Lat.lweKeygen();
  assert.equal(Lat.lweDecrypt(fresh.secretKey, Lat.lweEncrypt(fresh.publicKey, 1)).bit, 1);
  assert.throws(() => Lat.lweEncrypt(fresh.publicKey, 2));
});

test('LWE decryption fails once the noise exceeds q/4', () => {
  const rng = Lat.seededRng(7);
  const keys = Lat.lweKeygen({ rng, errorBound: 0 }); // no built-in noise: extraNoise is all of it
  const q = keys.params.q; // q/4 = 24.25
  const dec = (bit, extraNoise) =>
    Lat.lweDecrypt(keys.secretKey, Lat.lweEncrypt(keys.publicKey, bit, { rng, extraNoise })).bit;
  assert.equal(dec(0, 24), 0);
  assert.equal(dec(0, -24), 0);
  assert.equal(dec(0, 25), 1);
  assert.equal(dec(0, -25), 1);
  // A 1 sits at ⌊q/2⌋ = 48, half a step below q/2, so its margin is 23 on one side and 24 on the other.
  assert.equal(dec(1, 24), 1);
  assert.equal(dec(1, -23), 1);
  assert.equal(dec(1, 25), 0);
  assert.equal(dec(1, -25), 0);
  assert.ok(25 > Lat.noiseBudget(q));

  // Large key errors make failures common.
  const noisy = Lat.lweKeygen({ rng, errorBound: 20 });
  let failures = 0;
  for (let k = 0; k < 200; k++) {
    const ct = Lat.lweEncrypt(noisy.publicKey, 0, { rng });
    if (Lat.lweDecrypt(noisy.secretKey, ct).bit !== 0) failures++;
  }
  assert.ok(failures > 20, `${failures} failures`);
});

test('LWE without errors is easy: Gaussian elimination recovers the secret', () => {
  const rng = Lat.seededRng(99);
  const clean = Lat.lweKeygen({ rng, errorBound: 0 });
  const solved = Lat.lweSolveNoiseless(clean.publicKey.A, clean.publicKey.b, clean.params.q);
  assert.equal(solved.rank, 8);
  assert.equal(solved.consistent, true);
  assert.deepEqual(solved.s, clean.secretKey.s);

  const noisy = Lat.lweKeygen({ rng, errorBound: 1 });
  const attempt = Lat.lweSolveNoiseless(noisy.publicKey.A, noisy.publicKey.b, noisy.params.q);
  assert.equal(attempt.consistent, false);
  assert.notDeepEqual(attempt.s, noisy.secretKey.s);

  // Too few independent equations: no unique solution.
  assert.equal(Lat.lweSolveNoiseless([[1, 2], [2, 4]], [3, 6], 97).s, null);
});
