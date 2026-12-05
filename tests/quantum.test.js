import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../assets/js/lib/quantum.js';

const close = (actual, expected, tol = 1e-9, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, msg ?? `expected ${expected}, got ${actual}`);

test('createState starts in |0…0⟩ and basisState sets one amplitude', () => {
  const s = Q.createState(3);
  assert.equal(s.re.length, 8);
  assert.equal(s.re[0], 1);
  const b = Q.basisState(3, 5);
  assert.deepEqual(Array.from(Q.probabilities(b)), [0, 0, 0, 0, 0, 1, 0, 0]);
  assert.equal(Q.ketLabel(5, 3), '|101⟩');
  assert.throws(() => Q.createState(Q.MAX_QUBITS + 1), RangeError);
});

test('little-endian: X on qubit 0 gives index 1, X on qubit 2 gives index 4', () => {
  assert.equal(Q.probabilities(Q.x(Q.createState(3), 0))[1], 1);
  assert.equal(Q.probabilities(Q.x(Q.createState(3), 2))[4], 1);
  assert.equal(Q.registerValue(0b110, [1, 2]), 0b11);
  assert.equal(Q.setRegisterValue(0, [1, 2], 0b10), 0b100);
});

test('H|0⟩ gives a 50/50 superposition, and HH = I', () => {
  const s = Q.h(Q.createState(1), 0);
  close(Q.probabilities(s)[0], 0.5);
  close(Q.probabilities(s)[1], 0.5);
  Q.h(s, 0);
  close(s.re[0], 1);
  close(s.re[1], 0);
});

test('Pauli and phase gates act as expected on |1⟩', () => {
  const one = () => Q.basisState(1, 1);
  assert.deepEqual(Q.amplitude(Q.z(one(), 0), 1), { re: -1, im: 0 });
  const sy = Q.y(one(), 0); // Y|1⟩ = −i|0⟩
  close(sy.im[0], -1);
  const ss = Q.s(one(), 0); // S|1⟩ = i|1⟩
  close(ss.im[1], 1);
  const st = Q.t(one(), 0);
  close(st.re[1], Math.SQRT1_2);
  close(st.im[1], Math.SQRT1_2);
  const sp = Q.phase(one(), 0, Math.PI); // = Z
  close(sp.re[1], -1);
  // RX(π)|0⟩ = −i|1⟩, RY(π)|0⟩ = |1⟩
  close(Q.rx(Q.createState(1), 0, Math.PI).im[1], -1);
  close(Q.ry(Q.createState(1), 0, Math.PI).re[1], 1);
  // RZ only changes phases
  const rzs = Q.rz(Q.h(Q.createState(1), 0), 0, 1.234);
  close(Q.probabilities(rzs)[0], 0.5);
});

test('unitary() accepts unitary matrices and rejects others', () => {
  const s = Q.unitary(Q.createState(1), 0, Q.GATES.H);
  close(Q.probabilities(s)[1], 0.5);
  const bad = [[Q.complex(1), Q.complex(1)], [Q.complex(0), Q.complex(1)]];
  assert.throws(() => Q.unitary(Q.createState(1), 0, bad), /not unitary/);
});

test('normalisation is preserved after random circuits', () => {
  const rng = Q.seededRandom(42);
  for (let trial = 0; trial < 20; trial++) {
    const n = 2 + Math.floor(rng() * 5);
    const s = Q.createState(n);
    for (let step = 0; step < 60; step++) {
      const a = Math.floor(rng() * n);
      let b = Math.floor(rng() * n);
      if (b === a) b = (a + 1) % n;
      const angle = rng() * 2 * Math.PI;
      const ops = [
        () => Q.h(s, a), () => Q.x(s, a), () => Q.y(s, a), () => Q.z(s, a), () => Q.s(s, a),
        () => Q.t(s, a), () => Q.phase(s, a, angle), () => Q.rx(s, a, angle),
        () => Q.ry(s, a, angle), () => Q.rz(s, a, angle), () => Q.cnot(s, a, b),
        () => Q.cz(s, a, b), () => Q.cphase(s, a, b, angle), () => Q.swap(s, a, b),
        () => Q.mcx(s, [b], a), () => Q.qft(s), () => Q.inverseQft(s),
      ];
      ops[Math.floor(rng() * ops.length)]();
    }
    close(Q.norm(s), 1, 1e-9, `norm drifted in trial ${trial}`);
  }
});

test('Bell state gives perfectly correlated measurements', () => {
  const rng = Q.seededRandom(7);
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 400; i++) {
    const s = Q.cnot(Q.h(Q.createState(2), 0), 0, 1);
    const first = Q.measure(s, [0], rng);
    close(first.probability, 0.5);
    // After measuring qubit 0, qubit 1 is certain to agree.
    const second = Q.measure(s, [1], rng);
    assert.equal(second.probability, 1);
    assert.equal(first.outcome, second.outcome);
    counts[first.outcome | (second.outcome << 1)]++;
  }
  assert.equal(counts[1] + counts[2], 0);
  assert.ok(counts[0] > 150 && counts[3] > 150, `counts ${counts}`);
});

test('measure with a seeded RNG is deterministic and collapses the state', () => {
  const run = () => {
    const s = Q.hAll(Q.createState(4));
    return [Q.measure(s, undefined, Q.seededRandom(99)).outcome, s];
  };
  const [o1, s1] = run();
  const [o2] = run();
  assert.equal(o1, o2);
  assert.equal(Q.probabilities(s1)[o1], 1);
});

test('controlled gates only act when all controls are |1⟩', () => {
  assert.equal(Q.probabilities(Q.mcx(Q.basisState(3, 0b011), [0, 1], 2))[0b111], 1);
  assert.equal(Q.probabilities(Q.mcx(Q.basisState(3, 0b001), [0, 1], 2))[0b001], 1);
  assert.equal(Q.cz(Q.basisState(2, 3), 0, 1).re[3], -1);
  assert.equal(Q.probabilities(Q.swap(Q.basisState(3, 0b001), 0, 2))[0b100], 1);
});

test('applyPermutation and applyUnitary act on a register', () => {
  // Add 1 mod 4 on qubits [1, 2] of |010⟩ (register value 1) → register value 2 → |100⟩.
  const s = Q.applyPermutation(Q.basisState(3, 0b010), [1, 2], (v) => (v + 1) % 4);
  assert.equal(Q.probabilities(s)[0b100], 1);
  assert.throws(() => Q.applyPermutation(Q.createState(2), [0, 1], () => 0), /permutation/);
  // A 2-qubit CNOT matrix (control = register bit 0, target = bit 1) on qubits [2, 0].
  const c = Q.complex;
  const cnotMatrix = [
    [c(1), c(0), c(0), c(0)],
    [c(0), c(0), c(0), c(1)],
    [c(0), c(0), c(1), c(0)],
    [c(0), c(1), c(0), c(0)],
  ];
  const u = Q.applyUnitary(Q.basisState(3, 0b100), [2, 0], cnotMatrix);
  assert.equal(Q.probabilities(u)[0b101], 1);
});

test('QFT of a basis state has uniform magnitudes and phases e^{2πi·x·y/K}', () => {
  const n = 4;
  const K = 2 ** n;
  for (const xVal of [0, 1, 3, 6, 11]) {
    const s = Q.qft(Q.basisState(n, xVal));
    for (let yVal = 0; yVal < K; yVal++) {
      const angle = (2 * Math.PI * xVal * yVal) / K;
      close(s.re[yVal], Math.cos(angle) / Math.sqrt(K), 1e-12);
      close(s.im[yVal], Math.sin(angle) / Math.sqrt(K), 1e-12);
    }
  }
});

test('QFT on a sub-range leaves other qubits alone', () => {
  // qubit 0 = 1, QFT on qubits 1..3 of register value 0 → uniform over those, qubit 0 still 1.
  const s = Q.qft(Q.basisState(4, 1), 1, 3);
  const p = Q.marginalProbabilities(s, [0]);
  close(p[1], 1);
});

test('QFT followed by inverse QFT is the identity', () => {
  const rng = Q.seededRandom(3);
  const s = Q.createState(5);
  for (let q = 0; q < 5; q++) Q.ry(s, q, rng() * 3);
  Q.cnot(s, 0, 3);
  Q.t(s, 2);
  const before = Q.cloneState(s);
  Q.inverseQft(Q.qft(s, 1, 4), 1, 4);
  for (let i = 0; i < s.re.length; i++) {
    close(s.re[i], before.re[i], 1e-12);
    close(s.im[i], before.im[i], 1e-12);
  }
});

test('interference: P(0) = cos²(φ/2)', () => {
  close(Q.interference(0).p0, 1);
  close(Q.interference(Math.PI).p0, 0);
  close(Q.interference(Math.PI / 2).p0, 0.5);
  for (const pt of Q.interferenceCurve(17)) close(pt.p0, Math.cos(pt.phi / 2) ** 2);
});

test('optimalGroverIterations', () => {
  assert.equal(Q.optimalGroverIterations(8, 1), 2);
  assert.equal(Q.optimalGroverIterations(1024, 1), 25);
  assert.equal(Q.optimalGroverIterations(4, 1), 1);
  assert.equal(Q.optimalGroverIterations(8, 0), 0);
});

test('Grover on 3 qubits: >94% after optimal iterations, over-rotation lowers it', () => {
  const marked = 5;
  const history = Q.groverSearch(3, [marked], 4);
  assert.equal(history.length, 5);
  close(history[0][marked], 1 / 8);
  const best = Q.optimalGroverIterations(8, 1);
  assert.ok(history[best][marked] > 0.94, `P = ${history[best][marked]}`);
  assert.ok(history[best + 1][marked] < history[best][marked]);
  assert.ok(history[best + 1][marked] < 0.5);
  for (const p of history) close(p.reduce((s, v) => s + v, 0), 1);
  // 2 qubits, 1 marked: exactly one iteration finds it with certainty.
  close(Q.groverSearch(2, [2])[1][2], 1);
});

test('continued fraction convergents', () => {
  assert.deepEqual(
    Q.continuedFractionConvergents([192, 256]).map((c) => [c.numerator, c.denominator]),
    [[0, 1], [1, 1], [3, 4]],
  );
  const piApprox = Q.continuedFractionConvergents(Math.PI, 1000);
  assert.deepEqual(piApprox.map((c) => c.denominator), [1, 7, 106, 113]);
  assert.equal(piApprox[3].numerator, 355);
});

test('Shor period finding for a = 7, N = 15 peaks at multiples of 2^t / 4', () => {
  const pf = Q.shorPeriodFinding(7, 15);
  assert.equal(pf.countingQubits, 8);
  assert.equal(pf.workQubits, 4);
  const Qsize = 2 ** pf.countingQubits;
  for (let k = 0; k < 4; k++) close(pf.distribution[(k * Qsize) / 4], 0.25, 1e-9);
  close(pf.distribution.reduce((s, v) => s + v, 0), 1);
});

test('shorFactor(15) → {3, 5}', () => {
  const result = Q.shorFactor(15, { rng: Q.seededRandom(1) });
  assert.equal(result.success, true);
  assert.deepEqual(result.factors, [3, 5]);
  const fixed = Q.shorFactor(15, { a: 7, rng: Q.seededRandom(5) });
  assert.deepEqual(fixed.factors, [3, 5]);
  const last = fixed.attempts.at(-1);
  assert.equal(last.r, 4);
  assert.equal(last.outcome, 'success');
  assert.ok(fixed.log.length > 3);
});

test('shorFactor(21) → {3, 7} in well under 2 s', () => {
  for (const seed of [1, 2, 3]) {
    const result = Q.shorFactor(21, { rng: Q.seededRandom(seed) });
    assert.deepEqual(result.factors, [3, 7]);
    assert.ok(result.elapsedMs < 2000, `took ${result.elapsedMs} ms`);
  }
  const quantum = Q.shorFactor(21, { a: 2, rng: Q.seededRandom(11) });
  assert.deepEqual(quantum.factors, [3, 7]);
  const last = quantum.attempts.at(-1);
  assert.equal(last.r, 6);
  assert.equal(last.totalQubits, 15); // 10 counting + 5 work qubits = 32,768 amplitudes
});

test('shorFactor handles classical shortcuts', () => {
  assert.deepEqual(Q.shorFactor(22).factors, [2, 11]);
  assert.deepEqual(Q.shorFactor(27).factors, [3, 9]);
  const lucky = Q.shorFactor(15, { a: 6 });
  assert.equal(lucky.attempts[0].outcome, 'lucky-gcd');
  assert.deepEqual(lucky.factors, [3, 5]);
});
