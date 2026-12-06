import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  digitCount, withCommas, sayNumber, sayDuration, SECONDS_PER_YEAR, UNIVERSE_AGE_YEARS,
} from '../assets/js/lib/plain-numbers.js';

test('digitCount', () => {
  assert.equal(digitCount(0n), 1);
  assert.equal(digitCount(999), 3);
  assert.equal(digitCount(1000n), 4);
  // Bitcoin's key space: 2^256 has 78 decimal digits.
  assert.equal(digitCount(2n ** 256n), 78);
  assert.throws(() => digitCount(-1n));
});

test('withCommas', () => {
  assert.equal(withCommas(0), '0');
  assert.equal(withCommas(999), '999');
  assert.equal(withCommas(1000), '1,000');
  assert.equal(withCommas(1234567n), '1,234,567');
  assert.equal(withCommas(-1234567n), '-1,234,567');
});

test('sayNumber: small numbers are exact', () => {
  assert.equal(sayNumber(7), '7');
  assert.equal(sayNumber(65_536), '65,536');
  assert.equal(sayNumber(999_999n), '999,999');
});

test('sayNumber: big numbers get a name', () => {
  assert.equal(sayNumber(1_000_000), '1 million');
  assert.equal(sayNumber(2_000_000_000n), '2 billion');
  assert.equal(sayNumber(3_456_000_000_000n), 'about 3.5 trillion');
  assert.equal(sayNumber(1_250_000n), 'about 1.3 million');          // half rounds up
  assert.equal(sayNumber(999_960_000n), 'about 1 billion');           // rolls over to the next name
  assert.equal(sayNumber(10n ** 33n), '1 decillion');
  assert.equal(sayNumber(12_345n * 10n ** 30n), 'about 12.3 decillion');
});

test('sayNumber: beyond the decillions it counts digits', () => {
  assert.equal(sayNumber(10n ** 36n), 'a 37-digit number');
  assert.equal(sayNumber(2n ** 256n), 'a 78-digit number');
  assert.throws(() => sayNumber(-5));
});

test('sayDuration: everyday units', () => {
  assert.equal(sayDuration(0), 'less than a millisecond');
  assert.equal(sayDuration(0.0004), 'less than a millisecond');
  assert.equal(sayDuration(0.25), '250 milliseconds');
  assert.equal(sayDuration(1), '1 second');
  assert.equal(sayDuration(42), '42 seconds');
  assert.equal(sayDuration(90), '1.5 minutes');
  assert.equal(sayDuration(5400), '1.5 hours');
  assert.equal(sayDuration(3 * 86400), '3 days');
  assert.equal(sayDuration(95 * SECONDS_PER_YEAR), 'about 95 years');
  assert.equal(sayDuration(2.5e6 * SECONDS_PER_YEAR), 'about 2.5 million years');
  assert.throws(() => sayDuration(-1));
  assert.throws(() => sayDuration(NaN));
});

test('sayDuration: cosmic timescales', () => {
  const universe = UNIVERSE_AGE_YEARS * SECONDS_PER_YEAR;
  assert.equal(sayDuration(universe), 'about the age of the universe');
  assert.equal(sayDuration(800e9 * universe), 'about 800 billion times the age of the universe');
  // 1e60 s is about 2.3e42 universe ages: a 43-digit count, said without a fake "about".
  assert.equal(sayDuration(1e60), 'a 43-digit number times the age of the universe');
});
