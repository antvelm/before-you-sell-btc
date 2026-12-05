/**
 * quantum.js: a small, readable state-vector quantum simulator.
 *
 * This file is part of the lesson. It favours clarity over speed, but it is still fast enough
 * for teaching widgets: about 12 qubits is comfortable in a browser, and the hard limit is
 * MAX_QUBITS (2^20 amplitudes, 16 MiB).
 *
 * ## What a "state" is
 *
 * An n-qubit state is a list of 2^n complex amplitudes, one per basis state |0…0⟩ … |1…1⟩.
 * We store the real and imaginary parts in two Float64Arrays: `re[i] + i·im[i]` is the amplitude
 * of basis state number i. The probability of seeing i when measuring is |amplitude|².
 *
 * ## Qubit ordering convention (little-endian)
 *
 * Qubit 0 is the LEAST significant bit of the basis-state index. So in a 3-qubit state the
 * index 6 = 0b110 means qubit 0 = 0, qubit 1 = 1, qubit 2 = 1, and we write it as the ket
 * |110⟩ with qubit 2 on the left (like a binary number). The same rule applies to registers:
 * when a function takes a list of qubits, `qubits[0]` is the least significant bit of the
 * register's value. Qiskit uses the same convention.
 *
 * Gates mutate the state in place and return it, so calls can be chained.
 *
 * Background reading:
 * - Nielsen & Chuang, "Quantum Computation and Quantum Information", ch. 4–5.
 * - Qiskit textbook on qubit ordering: https://docs.quantum.ibm.com/build/bit-ordering
 * - Shor, "Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a
 *   Quantum Computer" (1995): https://arxiv.org/abs/quant-ph/9508027
 * - Grover, "A fast quantum mechanical algorithm for database search" (1996):
 *   https://arxiv.org/abs/quant-ph/9605043
 */

/** Largest number of qubits we agree to simulate (2^20 amplitudes). */
export const MAX_QUBITS = 20;

/** Amplitudes smaller than this are treated as zero when checking things. */
const EPSILON = 1e-12;

// ---------------------------------------------------------------------------------------------
// Complex numbers and 2×2 gate matrices
// ---------------------------------------------------------------------------------------------

/**
 * Make a complex number {re, im}.
 * @param {number} re real part
 * @param {number} [im=0] imaginary part
 * @returns {{re: number, im: number}}
 */
export function complex(re, im = 0) {
  return { re, im };
}

/**
 * e^{iθ} = cos θ + i sin θ (Euler's formula).
 * @param {number} theta angle in radians
 */
export function expi(theta) {
  return complex(Math.cos(theta), Math.sin(theta));
}

const SQRT1_2 = Math.SQRT1_2;

/**
 * The standard single-qubit gates as 2×2 complex matrices, written row by row:
 * `[[m00, m01], [m10, m11]]`, where m_rc maps input |c⟩ to output |r⟩.
 * See https://en.wikipedia.org/wiki/Quantum_logic_gate
 */
export const GATES = Object.freeze({
  /** Identity. */
  I: [[complex(1), complex(0)], [complex(0), complex(1)]],
  /** Hadamard: |0⟩ → (|0⟩+|1⟩)/√2, |1⟩ → (|0⟩−|1⟩)/√2. */
  H: [[complex(SQRT1_2), complex(SQRT1_2)], [complex(SQRT1_2), complex(-SQRT1_2)]],
  /** Pauli-X (NOT): swaps |0⟩ and |1⟩. */
  X: [[complex(0), complex(1)], [complex(1), complex(0)]],
  /** Pauli-Y. */
  Y: [[complex(0), complex(0, -1)], [complex(0, 1), complex(0)]],
  /** Pauli-Z: flips the sign of |1⟩. */
  Z: [[complex(1), complex(0)], [complex(0), complex(-1)]],
  /** S = phase(π/2): multiplies |1⟩ by i. */
  S: [[complex(1), complex(0)], [complex(0), complex(0, 1)]],
  /** T = phase(π/4): multiplies |1⟩ by e^{iπ/4}. */
  T: [[complex(1), complex(0)], [complex(0), expi(Math.PI / 4)]],
});

/**
 * Phase gate P(θ) = diag(1, e^{iθ}). Leaves |0⟩ alone, rotates the phase of |1⟩.
 * @param {number} theta radians
 */
export function phaseMatrix(theta) {
  return [[complex(1), complex(0)], [complex(0), expi(theta)]];
}

/**
 * RX(θ) = exp(−iθX/2): rotation about the X axis of the Bloch sphere.
 * @param {number} theta radians
 */
export function rxMatrix(theta) {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  return [[complex(c), complex(0, -s)], [complex(0, -s), complex(c)]];
}

/**
 * RY(θ) = exp(−iθY/2): rotation about the Y axis. Real-valued, so handy for pictures.
 * @param {number} theta radians
 */
export function ryMatrix(theta) {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  return [[complex(c), complex(-s)], [complex(s), complex(c)]];
}

/**
 * RZ(θ) = exp(−iθZ/2) = diag(e^{−iθ/2}, e^{iθ/2}). Same as phase(θ) up to a global phase.
 * @param {number} theta radians
 */
export function rzMatrix(theta) {
  return [[expi(-theta / 2), complex(0)], [complex(0), expi(theta / 2)]];
}

/**
 * Check that a 2×2 matrix is unitary (U†U = I), the condition for it to be a valid gate.
 * @param {Array<Array<{re:number,im:number}>>} m
 * @param {number} [tolerance=1e-9]
 */
export function isUnitary2x2(m, tolerance = 1e-9) {
  return isUnitary(m, tolerance);
}

/**
 * Check that a square complex matrix is unitary: its columns are orthonormal.
 * @param {Array<Array<{re:number,im:number}>>} m
 * @param {number} [tolerance=1e-9]
 */
export function isUnitary(m, tolerance = 1e-9) {
  const size = m.length;
  for (let a = 0; a < size; a++) {
    for (let b = 0; b < size; b++) {
      // (U†U)_ab = Σ_r conj(U_ra) · U_rb
      let re = 0;
      let im = 0;
      for (let r = 0; r < size; r++) {
        const x = m[r][a];
        const y = m[r][b];
        re += x.re * y.re + x.im * y.im;
        im += x.re * y.im - x.im * y.re;
      }
      const expected = a === b ? 1 : 0;
      if (Math.abs(re - expected) > tolerance || Math.abs(im) > tolerance) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} QuantumState
 * @property {number} n number of qubits
 * @property {Float64Array} re real parts of the 2^n amplitudes
 * @property {Float64Array} im imaginary parts of the 2^n amplitudes
 */

/**
 * Create an n-qubit register initialised to |0…0⟩.
 * @param {number} n number of qubits (1 … MAX_QUBITS)
 * @returns {QuantumState}
 */
export function createState(n) {
  if (!Number.isInteger(n) || n < 1 || n > MAX_QUBITS) {
    throw new RangeError(`qubit count must be an integer from 1 to ${MAX_QUBITS}, got ${n}`);
  }
  const size = 2 ** n;
  const state = { n, re: new Float64Array(size), im: new Float64Array(size) };
  state.re[0] = 1;
  return state;
}

/**
 * Create the basis state |index⟩ (e.g. basisState(3, 5) is |101⟩).
 * @param {number} n number of qubits
 * @param {number} index which basis state, 0 … 2^n − 1
 * @returns {QuantumState}
 */
export function basisState(n, index) {
  const state = createState(n);
  if (!Number.isInteger(index) || index < 0 || index >= state.re.length) {
    throw new RangeError(`basis index ${index} out of range for ${n} qubits`);
  }
  state.re[0] = 0;
  state.re[index] = 1;
  return state;
}

/**
 * Deep copy of a state.
 * @param {QuantumState} state
 * @returns {QuantumState}
 */
export function cloneState(state) {
  return { n: state.n, re: Float64Array.from(state.re), im: Float64Array.from(state.im) };
}

/**
 * The amplitude of basis state `index` as a complex number.
 * @param {QuantumState} state
 * @param {number} index
 */
export function amplitude(state, index) {
  return complex(state.re[index], state.im[index]);
}

/**
 * All amplitudes as an array of {re, im}.
 * @param {QuantumState} state
 */
export function amplitudes(state) {
  return Array.from(state.re, (re, i) => complex(re, state.im[i]));
}

/**
 * Born rule: the probability of each basis state is |amplitude|².
 * @param {QuantumState} state
 * @returns {Float64Array} 2^n probabilities that add up to 1
 */
export function probabilities(state) {
  const p = new Float64Array(state.re.length);
  for (let i = 0; i < p.length; i++) p[i] = state.re[i] ** 2 + state.im[i] ** 2;
  return p;
}

/**
 * Σ |amplitude|². Every valid state has norm 1; gates are unitary, so they keep it that way.
 * @param {QuantumState} state
 */
export function norm(state) {
  let total = 0;
  for (let i = 0; i < state.re.length; i++) total += state.re[i] ** 2 + state.im[i] ** 2;
  return total;
}

/**
 * Value of a register: read the bits of `qubits` out of a basis index.
 * `qubits[0]` becomes the least significant bit.
 * @param {number} index basis-state index of the whole system
 * @param {number[]} qubits
 */
export function registerValue(index, qubits) {
  let value = 0;
  for (let k = 0; k < qubits.length; k++) value |= ((index >> qubits[k]) & 1) << k;
  return value;
}

/**
 * The inverse of registerValue: write `value` into the bits of `qubits` of a basis index.
 * @param {number} index basis index to modify
 * @param {number[]} qubits
 * @param {number} value register value, qubits[0] = least significant bit
 */
export function setRegisterValue(index, qubits, value) {
  let result = index;
  for (let k = 0; k < qubits.length; k++) {
    const bit = (value >> k) & 1;
    result = (result & ~(1 << qubits[k])) | (bit << qubits[k]);
  }
  return result;
}

/**
 * Write a basis index as a ket, most significant qubit on the left: ketLabel(6, 3) → "|110⟩".
 * @param {number} index
 * @param {number} n number of qubits
 */
export function ketLabel(index, n) {
  return `|${index.toString(2).padStart(n, '0')}⟩`;
}

/** Throw if `q` is not a valid qubit number for `state`. */
function checkQubit(state, q) {
  if (!Number.isInteger(q) || q < 0 || q >= state.n) {
    throw new RangeError(`qubit ${q} does not exist in a ${state.n}-qubit state`);
  }
}

/** Throw if the qubit list has invalid or repeated entries. */
function checkQubits(state, qubits) {
  qubits.forEach((q) => checkQubit(state, q));
  if (new Set(qubits).size !== qubits.length) throw new Error('qubits must be distinct');
}

/** Default list of qubits: [0, 1, …, n−1]. */
function allQubits(state) {
  return Array.from({ length: state.n }, (_, i) => i);
}

// ---------------------------------------------------------------------------------------------
// Applying gates
// ---------------------------------------------------------------------------------------------

/**
 * Apply a 2×2 unitary to `target`, but only on basis states where every control qubit is 1.
 * With no controls it is a plain single-qubit gate. This one function implements every gate
 * below: CNOT is "X with one control", Toffoli is "X with two controls", and so on.
 *
 * How it works: basis states come in pairs (i, j) that differ only in the target bit
 * (i has target = 0, j has target = 1). The gate mixes the two amplitudes of each pair:
 *   new a_i = m00·a_i + m01·a_j
 *   new a_j = m10·a_i + m11·a_j
 *
 * @param {QuantumState} state
 * @param {number[]} controls qubits that must all be |1⟩ (may be empty)
 * @param {number} target
 * @param {Array<Array<{re:number,im:number}>>} m 2×2 unitary
 * @returns {QuantumState} the same state, mutated
 */
export function applyControlledGate(state, controls, target, m) {
  checkQubits(state, [...controls, target]);
  const { re, im } = state;
  const targetBit = 1 << target;
  let controlMask = 0;
  for (const c of controls) controlMask |= 1 << c;
  const [[m00, m01], [m10, m11]] = m;

  for (let i = 0; i < re.length; i++) {
    // Visit each pair once, from its "target = 0" member, and only if the controls are all 1.
    if ((i & targetBit) !== 0 || (i & controlMask) !== controlMask) continue;
    const j = i | targetBit;
    const ar = re[i], ai = im[i], br = re[j], bi = im[j];
    re[i] = m00.re * ar - m00.im * ai + m01.re * br - m01.im * bi;
    im[i] = m00.re * ai + m00.im * ar + m01.re * bi + m01.im * br;
    re[j] = m10.re * ar - m10.im * ai + m11.re * br - m11.im * bi;
    im[j] = m10.re * ai + m10.im * ar + m11.re * bi + m11.im * br;
  }
  return state;
}

/**
 * Apply any single-qubit gate given as a 2×2 complex matrix.
 * @param {QuantumState} state
 * @param {number} target
 * @param {Array<Array<{re:number,im:number}>>} m 2×2 matrix
 */
export function applyGate(state, target, m) {
  return applyControlledGate(state, [], target, m);
}

/**
 * Apply an arbitrary 2×2 matrix after checking that it really is unitary
 * (a non-unitary "gate" would break normalisation, which physics does not allow).
 * @param {QuantumState} state
 * @param {number} target
 * @param {Array<Array<{re:number,im:number}>>} m
 */
export function unitary(state, target, m) {
  if (!isUnitary(m)) throw new Error('matrix is not unitary');
  return applyGate(state, target, m);
}

/** Hadamard on qubit q. */
export const h = (state, q) => applyGate(state, q, GATES.H);
/** Pauli-X (NOT) on qubit q. */
export const x = (state, q) => applyGate(state, q, GATES.X);
/** Pauli-Y on qubit q. */
export const y = (state, q) => applyGate(state, q, GATES.Y);
/** Pauli-Z on qubit q. */
export const z = (state, q) => applyGate(state, q, GATES.Z);
/** S gate (phase π/2) on qubit q. */
export const s = (state, q) => applyGate(state, q, GATES.S);
/** T gate (phase π/4) on qubit q. */
export const t = (state, q) => applyGate(state, q, GATES.T);
/** Phase gate P(θ) on qubit q. */
export const phase = (state, q, theta) => applyGate(state, q, phaseMatrix(theta));
/** RX(θ) on qubit q. */
export const rx = (state, q, theta) => applyGate(state, q, rxMatrix(theta));
/** RY(θ) on qubit q. */
export const ry = (state, q, theta) => applyGate(state, q, ryMatrix(theta));
/** RZ(θ) on qubit q. */
export const rz = (state, q, theta) => applyGate(state, q, rzMatrix(theta));

/** Apply Hadamard to every listed qubit (default: all of them). */
export function hAll(state, qubits = allQubits(state)) {
  for (const q of qubits) h(state, q);
  return state;
}

/** CNOT: flip `target` when `control` is |1⟩. Entangles qubits. */
export const cnot = (state, control, target) =>
  applyControlledGate(state, [control], target, GATES.X);

/** Controlled-Z: multiply by −1 when both qubits are |1⟩ (symmetric in its two qubits). */
export const cz = (state, control, target) =>
  applyControlledGate(state, [control], target, GATES.Z);

/** Controlled phase: multiply by e^{iθ} when both qubits are |1⟩. The QFT is built from these. */
export const cphase = (state, control, target, theta) =>
  applyControlledGate(state, [control], target, phaseMatrix(theta));

/** Multi-controlled X (Toffoli for two controls): flip `target` when all `controls` are |1⟩. */
export const mcx = (state, controls, target) =>
  applyControlledGate(state, controls, target, GATES.X);

/** Multi-controlled Z: multiply by −1 when all `controls` and `target` are |1⟩. */
export const mcz = (state, controls, target) =>
  applyControlledGate(state, controls, target, GATES.Z);

/**
 * SWAP two qubits: exchange the amplitudes of basis states that differ by swapping the bits.
 * @param {QuantumState} state
 * @param {number} a
 * @param {number} b
 */
export function swap(state, a, b) {
  checkQubits(state, [a, b]);
  const { re, im } = state;
  const bitA = 1 << a;
  const bitB = 1 << b;
  for (let i = 0; i < re.length; i++) {
    // Swap the pair (…a=1,b=0…) ↔ (…a=0,b=1…), visiting each pair once.
    if ((i & bitA) !== 0 && (i & bitB) === 0) {
      const j = (i & ~bitA) | bitB;
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  return state;
}

// ---------------------------------------------------------------------------------------------
// Oracles: permutations and arbitrary unitaries on a register
// ---------------------------------------------------------------------------------------------

/**
 * Apply a reversible classical function to a register: |v⟩ → |f(v)⟩.
 * Every reversible circuit (like "multiply by 7 mod 15") is a permutation of basis states, so
 * this is how we plug classical arithmetic into a quantum computer. `f` must be a bijection on
 * 0 … 2^k − 1 (k = qubits.length); we check that and throw otherwise.
 *
 * Tip: pass all qubits to let `f` see and change the full basis index.
 *
 * @param {QuantumState} state
 * @param {number[]} qubits the register, qubits[0] = least significant bit
 * @param {(value: number) => number} f permutation of register values
 */
export function applyPermutation(state, qubits, f) {
  checkQubits(state, qubits);
  const registerSize = 2 ** qubits.length;
  const table = new Int32Array(registerSize);
  const seen = new Uint8Array(registerSize);
  for (let v = 0; v < registerSize; v++) {
    const w = f(v);
    if (!Number.isInteger(w) || w < 0 || w >= registerSize || seen[w]) {
      throw new Error(`f is not a permutation of the register (f(${v}) = ${w})`);
    }
    seen[w] = 1;
    table[v] = w;
  }
  const newRe = new Float64Array(state.re.length);
  const newIm = new Float64Array(state.im.length);
  for (let i = 0; i < state.re.length; i++) {
    const j = setRegisterValue(i, qubits, table[registerValue(i, qubits)]);
    newRe[j] = state.re[i];
    newIm[j] = state.im[i];
  }
  state.re.set(newRe);
  state.im.set(newIm);
  return state;
}

/**
 * Apply a 2^k × 2^k unitary matrix to a k-qubit register (any qubits, in any order).
 * Row/column numbers of the matrix are register values, qubits[0] = least significant bit.
 *
 * @param {QuantumState} state
 * @param {number[]} qubits
 * @param {Array<Array<{re:number,im:number}>>} matrix
 */
export function applyUnitary(state, qubits, matrix) {
  checkQubits(state, qubits);
  const k = qubits.length;
  const size = 2 ** k;
  if (matrix.length !== size || matrix.some((row) => row.length !== size)) {
    throw new Error(`a ${k}-qubit register needs a ${size}×${size} matrix`);
  }
  if (!isUnitary(matrix)) throw new Error('matrix is not unitary');

  let registerMask = 0;
  for (const q of qubits) registerMask |= 1 << q;
  const inRe = new Float64Array(size);
  const inIm = new Float64Array(size);
  const indices = new Int32Array(size);

  // For each setting of the *other* qubits, gather the 2^k amplitudes of the register,
  // multiply by the matrix, and scatter them back.
  for (let base = 0; base < state.re.length; base++) {
    if ((base & registerMask) !== 0) continue;
    for (let v = 0; v < size; v++) {
      indices[v] = setRegisterValue(base, qubits, v);
      inRe[v] = state.re[indices[v]];
      inIm[v] = state.im[indices[v]];
    }
    for (let r = 0; r < size; r++) {
      let sumRe = 0;
      let sumIm = 0;
      for (let c = 0; c < size; c++) {
        const m = matrix[r][c];
        sumRe += m.re * inRe[c] - m.im * inIm[c];
        sumIm += m.re * inIm[c] + m.im * inRe[c];
      }
      state.re[indices[r]] = sumRe;
      state.im[indices[r]] = sumIm;
    }
  }
  return state;
}

/**
 * Phase oracle: multiply the amplitude of every basis state where `isMarked(index)` is true
 * by −1. This is the "oracle" in Grover's algorithm: it marks answers without revealing them.
 * @param {QuantumState} state
 * @param {(index: number) => boolean} isMarked
 */
export function phaseOracle(state, isMarked) {
  for (let i = 0; i < state.re.length; i++) {
    if (isMarked(i)) {
      state.re[i] = -state.re[i];
      state.im[i] = -state.im[i];
    }
  }
  return state;
}

// ---------------------------------------------------------------------------------------------
// Measurement
// ---------------------------------------------------------------------------------------------

/**
 * A small seeded pseudo-random generator (mulberry32), so tests and demos are repeatable.
 * NOT cryptographically secure. https://gist.github.com/tommyettinger/46a874533244883189143505d203312c
 * @param {number} seed any 32-bit integer
 * @returns {() => number} function returning floats in [0, 1)
 */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Probability of each value of a register, summing over all other qubits.
 * @param {QuantumState} state
 * @param {number[]} [qubits] default: all qubits
 * @returns {Float64Array} 2^k probabilities indexed by register value
 */
export function marginalProbabilities(state, qubits = allQubits(state)) {
  checkQubits(state, qubits);
  const p = new Float64Array(2 ** qubits.length);
  for (let i = 0; i < state.re.length; i++) {
    p[registerValue(i, qubits)] += state.re[i] ** 2 + state.im[i] ** 2;
  }
  return p;
}

/**
 * Pick an index from a probability list using one random number.
 * @param {ArrayLike<number>} probs
 * @param {() => number} rng returns floats in [0, 1)
 */
export function sampleIndex(probs, rng = Math.random) {
  let r = rng();
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i];
    if (r < 0) return i;
  }
  // Rounding left a tiny remainder: return the last outcome that can actually happen.
  for (let i = probs.length - 1; i >= 0; i--) if (probs[i] > 0) return i;
  return probs.length - 1;
}

/**
 * Collapse: keep only the basis states where the register reads `outcome`, then rescale so the
 * probabilities add up to 1 again. This is what a measurement does to the state.
 * @param {QuantumState} state
 * @param {number[]} qubits
 * @param {number} outcome register value that was observed
 * @returns {number} the probability that outcome had before collapsing
 */
export function collapse(state, qubits, outcome) {
  checkQubits(state, qubits);
  let kept = 0;
  for (let i = 0; i < state.re.length; i++) {
    if (registerValue(i, qubits) === outcome) {
      kept += state.re[i] ** 2 + state.im[i] ** 2;
    } else {
      state.re[i] = 0;
      state.im[i] = 0;
    }
  }
  if (kept < EPSILON) throw new Error(`outcome ${outcome} has probability 0`);
  const scale = 1 / Math.sqrt(kept);
  for (let i = 0; i < state.re.length; i++) {
    state.re[i] *= scale;
    state.im[i] *= scale;
  }
  return kept;
}

/**
 * Measure some qubits: pick an outcome at random (Born rule) and collapse the state.
 * @param {QuantumState} state mutated: it collapses
 * @param {number[]} [qubits] default: all qubits
 * @param {() => number} [rng=Math.random] use seededRandom(…) for repeatable results
 * @returns {{outcome: number, bits: number[], probability: number}}
 *   `bits[k]` is the result for `qubits[k]`
 */
export function measure(state, qubits = allQubits(state), rng = Math.random) {
  const probs = marginalProbabilities(state, qubits);
  const outcome = sampleIndex(probs, rng);
  const probability = collapse(state, qubits, outcome);
  const bits = qubits.map((_, k) => (outcome >> k) & 1);
  return { outcome, bits, probability };
}

// ---------------------------------------------------------------------------------------------
// Quantum Fourier transform
// ---------------------------------------------------------------------------------------------

/** Qubits lo, lo+1, …, lo+count−1. */
function qubitRange(lo, count) {
  return Array.from({ length: count }, (_, k) => lo + k);
}

/**
 * Quantum Fourier transform on the register made of qubits lo … lo+count−1
 * (qubit lo = least significant bit). For a register value x and K = 2^count:
 *
 *   QFT |x⟩ = (1/√K) Σ_y e^{2πi·x·y/K} |y⟩
 *
 * Built from count Hadamards and count·(count−1)/2 controlled-phase gates, then a reversal of
 * the qubit order with SWAPs: Nielsen & Chuang §5.1, or
 * https://en.wikipedia.org/wiki/Quantum_Fourier_transform#Circuit_implementation
 *
 * @param {QuantumState} state
 * @param {number} [lo=0] first (least significant) qubit of the register
 * @param {number} [count=state.n-lo] number of qubits in the register
 */
export function qft(state, lo = 0, count = state.n - lo) {
  const q = qubitRange(lo, count);
  // Start from the most significant qubit.
  for (let j = count - 1; j >= 0; j--) {
    h(state, q[j]);
    for (let m = j - 1; m >= 0; m--) cphase(state, q[m], q[j], Math.PI / 2 ** (j - m));
  }
  for (let i = 0; i < Math.floor(count / 2); i++) swap(state, q[i], q[count - 1 - i]);
  return state;
}

/**
 * Inverse QFT: the gates of qft() in reverse order with negated angles, so
 * inverseQft(qft(ψ)) = ψ. Shor's algorithm ends with this.
 *
 *   QFT⁻¹ |y⟩ = (1/√K) Σ_x e^{−2πi·x·y/K} |x⟩
 *
 * @param {QuantumState} state
 * @param {number} [lo=0]
 * @param {number} [count=state.n-lo]
 */
export function inverseQft(state, lo = 0, count = state.n - lo) {
  const q = qubitRange(lo, count);
  for (let i = 0; i < Math.floor(count / 2); i++) swap(state, q[i], q[count - 1 - i]);
  for (let j = 0; j < count; j++) {
    for (let m = 0; m < j; m++) cphase(state, q[m], q[j], -Math.PI / 2 ** (j - m));
    h(state, q[j]);
  }
  return state;
}

// ---------------------------------------------------------------------------------------------
// Teaching helper: interference (Mach–Zehnder analogue)
// ---------------------------------------------------------------------------------------------

/**
 * The single-qubit version of a Mach–Zehnder interferometer: H (beam splitter), a phase shift
 * φ on one arm, H again. The two paths interfere, giving P(0) = cos²(φ/2): at φ = 0 the photon
 * always exits at 0, at φ = π it always exits at 1. Simulated, not just the formula.
 * https://en.wikipedia.org/wiki/Mach%E2%80%93Zehnder_interferometer
 *
 * @param {number} phi phase shift in radians
 * @returns {{phi: number, p0: number, p1: number, formula: number}} formula = cos²(φ/2)
 */
export function interference(phi) {
  const state = createState(1);
  h(state, 0);
  phase(state, 0, phi);
  h(state, 0);
  const [p0, p1] = probabilities(state);
  return { phi, p0, p1, formula: Math.cos(phi / 2) ** 2 };
}

/**
 * P(0) of the interferometer sampled at `samples` evenly spaced phases from 0 to 2π, for a plot.
 * @param {number} [samples=65]
 * @returns {Array<{phi: number, p0: number, p1: number}>}
 */
export function interferenceCurve(samples = 65) {
  return Array.from({ length: samples }, (_, k) => {
    const { phi, p0, p1 } = interference((2 * Math.PI * k) / (samples - 1));
    return { phi, p0, p1 };
  });
}

// ---------------------------------------------------------------------------------------------
// Teaching helper: Grover search
// ---------------------------------------------------------------------------------------------

/**
 * Number of Grover iterations that maximises the chance of finding one of M marked items among
 * N: ⌊π / (4θ)⌋ with sin θ = √(M/N), roughly (π/4)·√(N/M). That square root is the whole
 * "quadratic speedup": searching 2^256 keys still takes about 2^128 steps.
 * https://en.wikipedia.org/wiki/Grover%27s_algorithm
 * @param {number} N size of the search space
 * @param {number} [M=1] number of marked items
 */
export function optimalGroverIterations(N, M = 1) {
  if (M <= 0 || M >= N) return 0;
  const theta = Math.asin(Math.sqrt(M / N));
  return Math.floor(Math.PI / (4 * theta));
}

/**
 * Run Grover's algorithm on n qubits and record the probabilities after every iteration.
 * One iteration = phase oracle (flip the sign of marked items) followed by the diffusion
 * operator ("inversion about the mean"), built from gates as H^n · X^n · (multi-controlled Z) ·
 * X^n · H^n.
 *
 * @param {number} nQubits
 * @param {number[]} markedIndices the "needles"
 * @param {number} [iterations] default: optimalGroverIterations
 * @returns {Float64Array[]} probability vectors; element 0 is the uniform start, element k is
 *   after k iterations
 */
export function groverSearch(nQubits, markedIndices, iterations) {
  const N = 2 ** nQubits;
  const marked = new Set(markedIndices);
  const rounds = iterations ?? optimalGroverIterations(N, marked.size);
  const state = createState(nQubits);
  const qubits = allQubits(state);
  hAll(state);
  const history = [probabilities(state)];

  for (let k = 0; k < rounds; k++) {
    phaseOracle(state, (i) => marked.has(i));
    // Diffusion: reflect about the uniform superposition.
    hAll(state);
    for (const q of qubits) x(state, q);
    if (nQubits === 1) z(state, 0);
    else mcz(state, qubits.slice(1), 0);
    for (const q of qubits) x(state, q);
    hAll(state);
    history.push(probabilities(state));
  }
  return history;
}

// ---------------------------------------------------------------------------------------------
// Teaching helper: Shor's algorithm
// ---------------------------------------------------------------------------------------------

/** Greatest common divisor (Euclid). */
export function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

/** base^exp mod m by square-and-multiply, safe while m² < 2^53. */
export function modPow(base, exp, m) {
  let result = 1 % m;
  let b = base % m;
  let e = exp;
  while (e > 0) {
    if (e & 1) result = (result * b) % m;
    b = (b * b) % m;
    e = Math.floor(e / 2);
  }
  return result;
}

/** Number of bits needed to write 0 … N−1. */
function bitsFor(N) {
  return Math.max(1, (N - 1).toString(2).length);
}

/**
 * The quantum heart of Shor's algorithm: find the period r of f(x) = a^x mod N.
 *
 * 1. Counting register (t qubits, qubits 0 … t−1) in uniform superposition with Hadamards.
 * 2. Work register (w = ⌈log₂ N⌉ qubits, qubits t … t+w−1) set to |1⟩.
 * 3. Modular exponentiation as one reversible permutation: |x⟩|y⟩ → |x⟩|y · a^x mod N⟩.
 * 4. Inverse QFT on the counting register.
 *
 * The result peaks near multiples of 2^t / r. Simulation cost: 2^(t+w) amplitudes; for N = 21
 * with t = 10 that is 2^15 = 32,768 amplitudes, which takes a few milliseconds.
 *
 * @param {number} a base, with gcd(a, N) = 1
 * @param {number} N number to factor (small! at most 2^(MAX_QUBITS/3) or so)
 * @param {{countingQubits?: number}} [options] default t = 2·⌈log₂ N⌉
 * @returns {{a: number, N: number, countingQubits: number, workQubits: number,
 *   totalQubits: number, distribution: Float64Array}} distribution[v] = P(counting register = v)
 */
export function shorPeriodFinding(a, N, { countingQubits } = {}) {
  if (gcd(a, N) !== 1) throw new Error(`a = ${a} shares a factor with N = ${N}`);
  const w = bitsFor(N);
  const t = countingQubits ?? 2 * w;
  if (t + w > MAX_QUBITS) {
    throw new RangeError(`needs ${t + w} qubits, the simulator stops at ${MAX_QUBITS}`);
  }
  const state = createState(t + w);
  const counting = qubitRange(0, t);
  const all = qubitRange(0, t + w);

  hAll(state, counting);
  x(state, t); // work register = |1⟩

  // |x⟩|y⟩ → |x⟩|y·a^x mod N⟩. Multiplying by a^x mod N is a permutation of 0 … N−1 because
  // a is invertible mod N; work values ≥ N never occur and are left alone.
  const powers = Array.from({ length: 2 ** t }, (_, xValue) => modPow(a, xValue, N));
  applyPermutation(state, all, (index) => {
    const xValue = index & (2 ** t - 1);
    const yValue = index >> t;
    if (yValue >= N) return index;
    return xValue | (((yValue * powers[xValue]) % N) << t);
  });

  inverseQft(state, 0, t);
  return {
    a,
    N,
    countingQubits: t,
    workQubits: w,
    totalQubits: t + w,
    distribution: marginalProbabilities(state, counting),
  };
}

/**
 * Continued-fraction convergents of x: the best rational approximations p/q with small q.
 * Shor uses them to turn a measured phase like 192/256 = 0.75 into s/r = 3/4.
 * https://en.wikipedia.org/wiki/Continued_fraction#Infinite_continued_fractions_and_convergents
 *
 * @param {number | [number, number]} x a number, or an exact fraction [numerator, denominator]
 * @param {number} [denomLimit=Infinity] stop before denominators exceed this
 * @returns {Array<{numerator: number, denominator: number}>}
 */
export function continuedFractionConvergents(x, denomLimit = Infinity) {
  const result = [];
  // Previous two convergents, seeded as in the standard recurrence p_k = a_k p_{k-1} + p_{k-2}.
  let [pPrev, pCur] = [0, 1];
  let [qPrev, qCur] = [1, 0];
  const push = (aK) => {
    [pPrev, pCur] = [pCur, aK * pCur + pPrev];
    [qPrev, qCur] = [qCur, aK * qCur + qPrev];
    if (qCur > denomLimit) return false;
    result.push({ numerator: pCur, denominator: qCur });
    return true;
  };

  if (Array.isArray(x)) {
    // Exact arithmetic on a fraction: the Euclidean algorithm gives the partial quotients.
    let [num, den] = x;
    while (den !== 0) {
      const aK = Math.floor(num / den);
      if (!push(aK)) break;
      [num, den] = [den, num - aK * den];
    }
  } else {
    let rest = x;
    for (let k = 0; k < 64; k++) {
      const aK = Math.floor(rest);
      if (!push(aK)) break;
      const frac = rest - aK;
      if (Math.abs(pCur / qCur - x) < 1e-12 || frac < 1e-12) break;
      rest = 1 / frac;
    }
  }
  return result;
}

/** If N = b^k for some k ≥ 2, return b; otherwise null. Shor needs N not to be a prime power. */
function perfectPowerBase(N) {
  for (let k = 2; 2 ** k <= N; k++) {
    const b = Math.round(N ** (1 / k));
    for (const c of [b - 1, b, b + 1]) if (c > 1 && c ** k === N) return c;
  }
  return null;
}

/**
 * Factor N with Shor's algorithm: classical pre-checks, simulated quantum period finding, and
 * classical post-processing. Returns a step-by-step trace for widgets.
 *
 * Classical steps (https://en.wikipedia.org/wiki/Shor%27s_algorithm#Classical_part):
 * 1. N even, or a perfect power? Then we are done without a quantum computer.
 * 2. Pick a random a in 2 … N−1. If gcd(a, N) > 1 we got lucky and found a factor.
 * 3. Quantum: measure the counting register after period finding, giving v ≈ s·2^t / r.
 * 4. Convergents of v / 2^t give candidate denominators r; keep the smallest with a^r ≡ 1 mod N.
 * 5. If r is even and a^(r/2) ≢ −1 (mod N), then gcd(a^(r/2) ± 1, N) are factors.
 *    Otherwise try again (new measurement, and a new a if none was given).
 *
 * @param {number} N odd composite, small enough to simulate (15, 21, 33, 35, …)
 * @param {{a?: number, rng?: () => number, countingQubits?: number, maxAttempts?: number}} [options]
 * @returns {{N: number, success: boolean, factors: number[] | null, attempts: object[],
 *   log: string[], elapsedMs: number}}
 */
export function shorFactor(N, { a, rng = Math.random, countingQubits, maxAttempts = 20 } = {}) {
  const started = Date.now();
  const log = [];
  const attempts = [];
  const finish = (factors) => ({
    N,
    success: factors !== null,
    factors: factors && [...factors].sort((p, q) => p - q),
    attempts,
    log,
    elapsedMs: Date.now() - started,
  });

  if (!Number.isInteger(N) || N < 4) throw new RangeError('N must be an integer ≥ 4');
  if (N % 2 === 0) {
    log.push(`${N} is even: 2 is a factor, no quantum computer needed.`);
    return finish([2, N / 2]);
  }
  const base = perfectPowerBase(N);
  if (base !== null) {
    log.push(`${N} is a perfect power of ${base}: classical shortcut.`);
    return finish([base, N / base]);
  }

  const distributionCache = new Map();
  for (let attemptNo = 1; attemptNo <= maxAttempts; attemptNo++) {
    const chosenA = a ?? 2 + Math.floor(rng() * (N - 3));
    const attempt = { attempt: attemptNo, a: chosenA };
    attempts.push(attempt);
    log.push(`Attempt ${attemptNo}: chose a = ${chosenA}.`);

    // Step 2: lucky gcd.
    attempt.gcd = gcd(chosenA, N);
    if (attempt.gcd !== 1) {
      attempt.outcome = 'lucky-gcd';
      log.push(`gcd(${chosenA}, ${N}) = ${attempt.gcd}: a shares a factor with N. Lucky!`);
      return finish([attempt.gcd, N / attempt.gcd]);
    }
    log.push(`gcd(${chosenA}, ${N}) = 1, so we need the period of ${chosenA}^x mod ${N}.`);

    // Step 3: quantum period finding, then one measurement of the counting register.
    if (!distributionCache.has(chosenA)) {
      distributionCache.set(chosenA, shorPeriodFinding(chosenA, N, { countingQubits }));
    }
    const pf = distributionCache.get(chosenA);
    const Q = 2 ** pf.countingQubits;
    attempt.countingQubits = pf.countingQubits;
    attempt.totalQubits = pf.totalQubits;
    attempt.distribution = pf.distribution;
    attempt.measured = sampleIndex(pf.distribution, rng);
    attempt.phase = attempt.measured / Q;
    log.push(
      `Simulated ${pf.totalQubits} qubits; measured ${attempt.measured} out of ${Q} ` +
        `(phase ≈ ${attempt.phase.toFixed(4)}).`,
    );

    // Step 4: continued fractions → candidate period.
    attempt.convergents = continuedFractionConvergents([attempt.measured, Q], N - 1);
    attempt.r = null;
    search: for (const { denominator } of attempt.convergents) {
      // The convergent may be s/r in lowest terms with gcd(s, r) > 1, giving a divisor of r;
      // trying small multiples of the denominator repairs that cheaply.
      for (let r = denominator; r < N; r += denominator) {
        if (r > 0 && modPow(chosenA, r, N) === 1) {
          attempt.r = r;
          break search;
        }
      }
    }
    if (attempt.r === null) {
      attempt.outcome = 'no-period';
      log.push('No convergent gives a period. Run the quantum part again.');
      continue;
    }
    log.push(`Period r = ${attempt.r}: ${chosenA}^${attempt.r} ≡ 1 (mod ${N}).`);

    // Step 5: factors from the period.
    if (attempt.r % 2 !== 0) {
      attempt.outcome = 'odd-period';
      log.push('r is odd, so this a does not help. Try another.');
      if (a !== undefined) break; // the caller fixed a, so another try cannot help
      continue;
    }
    const half = modPow(chosenA, attempt.r / 2, N);
    attempt.halfPower = half;
    if (half === N - 1) {
      attempt.outcome = 'trivial-root';
      log.push(`${chosenA}^(r/2) ≡ −1 (mod ${N}): only trivial factors. Try another a.`);
      if (a !== undefined) break;
      continue;
    }
    const p = gcd(half - 1, N);
    const q = gcd(half + 1, N);
    attempt.factors = [p, q];
    log.push(`gcd(${half} − 1, ${N}) = ${p} and gcd(${half} + 1, ${N}) = ${q}.`);
    const factor = [p, q].find((f) => f > 1 && f < N);
    if (factor === undefined) {
      attempt.outcome = 'trivial-factors';
      continue;
    }
    attempt.outcome = 'success';
    log.push(`${N} = ${factor} × ${N / factor}.`);
    return finish([factor, N / factor]);
  }
  log.push(`Gave up after ${maxAttempts} attempts.`);
  return finish(null);
}
