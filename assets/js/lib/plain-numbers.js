/**
 * Plain-English numbers for the no-math version of the site.
 *
 * Big numbers are the whole story of cryptography ("too many keys to guess"), but "1.16e77" means
 * nothing to most readers. These helpers turn numbers and durations into words a person can feel:
 * "about 3.4 trillion", "a 78-digit number", "about 800 billion times the age of the universe".
 *
 * Pure functions, no DOM, so Node tests can import them too.
 */

/** Short-scale names: 10^3 = thousand, 10^6 = million, … 10^33 = decillion. */
const NAMES = ['thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion',
  'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];

/** Seconds in a (Julian) year, and the age of the universe in years (Planck 2018: 13.8 billion). */
export const SECONDS_PER_YEAR = 365.25 * 24 * 3600;
export const UNIVERSE_AGE_YEARS = 13.8e9;

/**
 * Number of decimal digits in a non-negative integer.
 * digitCount(0n) = 1, digitCount(999n) = 3, digitCount(2n ** 256n) = 78.
 * @param {bigint|number} n
 * @returns {number}
 */
export function digitCount(n) {
  const b = BigInt(n);
  if (b < 0n) throw new RangeError('digitCount needs a non-negative number');
  return b.toString().length;
}

/**
 * An integer with thousands separators: 1234567 → "1,234,567".
 * @param {bigint|number} n
 * @returns {string}
 */
export function withCommas(n) {
  const s = BigInt(n).toString();
  const neg = s.startsWith('-');
  const digits = neg ? s.slice(1) : s;
  return (neg ? '-' : '') + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Say a non-negative integer in words a non-mathematician can picture.
 *   below a million       → exact, with commas: "999,999"
 *   up to the decillions  → "about 3.4 trillion" (no "about" when it is exact: "2 million")
 *   anything bigger       → "a 78-digit number"
 * @param {bigint|number} n
 * @returns {string}
 */
export function sayNumber(n) {
  const b = BigInt(typeof n === 'number' ? Math.round(n) : n);
  if (b < 0n) throw new RangeError('sayNumber needs a non-negative number');
  if (b < 1_000_000n) return withCommas(b);
  const digits = digitCount(b);
  let g = Math.floor((digits - 1) / 3);                // 2 = million, 3 = billion, …
  if (g > NAMES.length) return `a ${digits}-digit number`;
  // Count in tenths of the unit, rounded half up, using integers so huge values stay exact.
  let unit = 10n ** BigInt(3 * g);
  let tenths = (b * 10n + unit / 2n) / unit;
  if (tenths >= 10_000n && g < NAMES.length) {        // 999.96 million rounds to "1 billion"
    g += 1; unit *= 1000n; tenths = (b * 10n + unit / 2n) / unit;
  }
  const whole = withCommas(tenths / 10n);
  const shown = tenths % 10n === 0n ? whole : `${whole}.${tenths % 10n}`;
  const exact = tenths * unit === b * 10n;
  return `${exact ? '' : 'about '}${shown} ${NAMES[g - 1]}`;
}

/**
 * Say a duration given in seconds, in the biggest unit that reads naturally.
 *   0.0004 → "less than a millisecond", 42 → "42 seconds", 5400 → "1.5 hours",
 *   3e9 → "about 95 years", 1e30 → "about 2.3 quadrillion times the age of the universe".
 * Plain JS numbers are fine here: durations are estimates, so floating point is good enough.
 * @param {number} seconds
 * @returns {string}
 */
export function sayDuration(seconds) {
  if (!(seconds >= 0)) throw new RangeError('sayDuration needs a non-negative number of seconds');
  if (seconds < 0.001) return 'less than a millisecond';
  const fmt = (x) => (x < 10 ? String(Math.round(x * 10) / 10) : withCommas(Math.round(x)));
  const plural = (x, unit) => `${fmt(x)} ${unit}${fmt(x) === '1' ? '' : 's'}`;
  if (seconds < 1) return plural(seconds * 1000, 'millisecond');
  if (seconds < 60) return plural(seconds, 'second');
  if (seconds < 3600) return plural(seconds / 60, 'minute');
  if (seconds < 86400) return plural(seconds / 3600, 'hour');
  const years = seconds / SECONDS_PER_YEAR;
  if (years < 1) return plural(seconds / 86400, 'day');
  if (years < 10_000) return `about ${plural(years, 'year')}`;
  const approx = (x) => sayNumber(bigFromFloat(x)).replace(/^about /, '');
  if (years < UNIVERSE_AGE_YEARS) return `about ${approx(years)} years`;
  const times = years / UNIVERSE_AGE_YEARS;
  if (times < 1.5) return 'about the age of the universe';
  const said = approx(times);
  return `${said.startsWith('a ') ? '' : 'about '}${said} times the age of the universe`;
}

/** Round a (possibly huge) positive float to a BigInt without going through exponent strings. */
function bigFromFloat(x) {
  if (x < Number.MAX_SAFE_INTEGER) return BigInt(Math.round(x));
  const [mant, exp] = x.toExponential(15).split('e');
  const [i, f = ''] = mant.split('.');
  const e = Number(exp) - f.length;
  return BigInt(i + f) * 10n ** BigInt(e);
}
