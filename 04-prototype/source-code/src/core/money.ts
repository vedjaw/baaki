/** All money is held as whole paise. Decimals are never used for arithmetic. */
export type Paise = number;

export const rupees = (r: number): Paise => Math.round(r * 100);

export function assertPaise(p: number, label = 'amount'): Paise {
  if (!Number.isSafeInteger(p)) throw new Error(`${label} must be whole paise, got ${p}`);
  return p;
}

/** Indian digit grouping: 23600000 paise -> ₹2,36,000 */
export function inr(p: Paise): string {
  assertPaise(p);
  const neg = p < 0;
  const abs = Math.abs(p);
  const whole = Math.floor(abs / 100);
  const paise = abs % 100;
  return `${neg ? '−' : ''}₹${groupIndian(whole)}${paise ? '.' + String(paise).padStart(2, '0') : ''}`;
}

export function groupIndian(n: number): string {
  const s = String(n);
  if (s.length <= 3) return s;
  const tail = s.slice(-3);
  const head = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${head},${tail}`;
}

/** Percentage of an amount, rounded to the nearest rupee as deductors do. */
export function percentOf(base: Paise, percent: number): Paise {
  return Math.round((base * percent) / 100 / 100) * 100;
}

export const sum = (xs: Iterable<Paise>): Paise => {
  let t = 0;
  for (const x of xs) t += x;
  return t;
};

/**
 * Finds every money-like figure in a text. Handles ₹36,000 · Rs. 36000 · INR 36,000.00 · 36,000/- · 36k · 1.5 lakh.
 * Bare numbers are returned only when they are grouped with commas or have a money marker, so that
 * invoice numbers, years and phone numbers are not mistaken for amounts.
 */
export function moneyIn(text: string): Paise[] {
  const out: Paise[] = [];
  const re =
    /(₹|\brs\.?|\binr)?\s*((?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?)\s*(\/-|k\b|lakhs?\b|lacs?\b|crores?\b|cr\b|rupees\b)?/gi;
  for (const m of text.matchAll(re)) {
    const [, marker, digits = '', unit] = m;
    const grouped = digits.includes(',');
    if (!marker && !unit && !grouped) continue;
    let n = Number(digits.replace(/,/g, ''));
    const u = unit?.toLowerCase() ?? '';
    if (u === 'k') n *= 1_000;
    else if (/^(lakh|lac)/.test(u)) n *= 100_000;
    else if (/^(crore|cr)/.test(u)) n *= 10_000_000;
    if (Number.isFinite(n)) out.push(rupees(n));
  }
  return out;
}
