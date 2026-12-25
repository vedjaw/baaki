/** Calendar dates are 'YYYY-MM-DD' in India time. Instants are ISO strings with a +05:30 offset. */
export type Day = string;
export type Instant = string;

const IST = 'Asia/Kolkata';
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function instant(day: Day, time = '10:30'): Instant {
  return `${day}T${time.length === 5 ? time + ':00' : time}+05:30`;
}

export function istParts(at: Instant): { day: Day; hour: number; minute: number; weekday: number } {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  return { day, hour: Number(p.hour), minute: Number(p.minute), weekday: weekday(day) };
}

export const dayOf = (at: Instant): Day => istParts(at).day;
export const weekday = (d: Day): number => new Date(`${d}T00:00:00Z`).getUTCDay();

export function addDays(d: Day, n: number): Day {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export const daysBetween = (a: Day, b: Day): number =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** 2026-12-14 -> 14 Dec 2026 */
export function longDay(d: Day): string {
  const [y, m, dd] = d.split('-').map(Number);
  return `${dd} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}
/** 2026-12-14 -> 14 Dec */
export const shortDay = (d: Day): string => longDay(d).replace(/ \d{4}$/, '');
/** 2026-12-14 -> Mon 14 Dec */
export const dayName = (d: Day): string => `${WEEKDAYS[weekday(d)]} ${shortDay(d)}`;
export function clockTime(at: Instant): string {
  const p = istParts(at);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** Hours between two instants. */
export const hoursBetween = (a: Instant, b: Instant): number => (Date.parse(b) - Date.parse(a)) / 3_600_000;

/**
 * GSTR-2B is generated on the 14th. For monthly filers it includes invoices reported up to the 11th.
 * Later filings show up in the next month's statement. Source: GST portal FAQ (reference 16).
 */
export function visibleIn2bOn(filedOn: Day): Day {
  const [y, m, d] = filedOn.split('-').map(Number) as [number, number, number];
  if (d <= 11) return `${filedOn.slice(0, 8)}14`;
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  return `${nextY}-${String(nextM).padStart(2, '0')}-14`;
}

/**
 * The next GSTR-1 a monthly filer can still change. A wrong client GSTIN cannot be corrected in GSTR-1A,
 * only in a later month's GSTR-1. Source: GST portal FAQ on GSTR-1A, question 11 (reference 70).
 */
export function nextReturn(today: Day): { period: string; dueOn: Day; visibleOn: Day } {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  // Until the 10th, last month's return is usually still open. After that, it is this month's return.
  const at = (offset: number) => { const t = new Date(Date.UTC(y, m - 1 + offset, 1)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 }; };
  const period = at(d <= 10 ? -1 : 0);
  const due = at(d <= 10 ? 0 : 1);
  const dueOn = `${due.y}-${String(due.m).padStart(2, '0')}-11`;
  return { period: `${LONG_MONTHS[period.m - 1]} ${period.y}`, dueOn, visibleOn: visibleIn2bOn(dueOn) };
}

/** Finds dates written as 10 Dec, 10th December 2026, Dec 18, 18/12/2026 or 2026-12-18. The year defaults to that of `near`. */
export function datesIn(text: string, near: Day): Day[] {
  const out: Day[] = [];
  const mon = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';
  const year = Number(near.slice(0, 4));
  const push = (y: number, m: number, d: number) => {
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  };
  const idx = (s: string) => MONTHS.findIndex((x) => x.toLowerCase() === s.slice(0, 3).toLowerCase()) + 1;
  const guess = (m: number) => (m < Number(near.slice(5, 7)) - 6 ? year + 1 : year);
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${mon}\\b\\.?,?(?:\\s+(\\d{4}))?`, 'gi')))
    push(m[3] ? Number(m[3]) : guess(idx(m[2]!)), idx(m[2]!), Number(m[1]));
  for (const m of text.matchAll(new RegExp(`\\b${mon}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\d)(?:,?\\s+(\\d{4}))?`, 'gi')))
    if (!(m.index > 3 && /\d(?:st|nd|rd|th)?\s+(?:of\s+)?$/i.test(text.slice(Math.max(0, m.index - 8), m.index))))
      push(m[3] ? Number(m[3]) : guess(idx(m[1]!)), idx(m[1]!), Number(m[2]));
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) push(Number(m[1]), Number(m[2]), Number(m[3]));
  for (const m of text.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g)) push(Number(m[3]), Number(m[2]), Number(m[1]));
  return out;
}

/** Working hours: 9:00 to 19:00, Monday to Saturday. Returns the same instant when already open. */
export function nextOpening(at: Instant, opens = 9, closes = 19): Instant {
  let { day, hour, weekday: wd } = istParts(at);
  if (wd !== 0 && hour >= opens && hour < closes) return at;
  if (wd !== 0 && hour < opens) return instant(day, `${String(opens).padStart(2, '0')}:00`);
  do {
    day = addDays(day, 1);
    wd = weekday(day);
  } while (wd === 0);
  return instant(day, `${String(opens).padStart(2, '0')}:00`);
}
