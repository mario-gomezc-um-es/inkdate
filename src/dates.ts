/** Date strings in English, in the order the user picked. */
import type { Settings } from './settings';

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

/**
 * numMonth: the month is written as a number everywhere. Then long and short are the numeric
 * date, mm is the month (01), dm the day and month in the chosen order (04/01), nyear the year as
 * numbers are written (2005 or 05), and sep the separator.
 */
export type DateText = {
  weekday: string; wd3: string; day: string; month: string; mon: string; year: string;
  long: string; short: string; numeric: string; monthFirst: boolean;
  monthNum: number; yearFirst: boolean;
  numMonth: boolean; mm: string; dm: string; nyear: string; sep: string;
};

/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

const pad2 = (n: number) => (n < 10 ? '0' : '') + n;

export function iso(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseIso(s: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) {return null;}
  const y = +m[1]; const mo = +m[2]; const d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) {return null;}
  return { y, m: mo, d };
}

export function numericDate(d: Date, s: Pick<Settings, 'order' | 'sep' | 'shortYear' | 'zero'>): string {
  const day = s.zero ? pad2(d.getDate()) : String(d.getDate());
  const mon = s.zero ? pad2(d.getMonth() + 1) : String(d.getMonth() + 1);
  const year = s.shortYear ? pad2(d.getFullYear() % 100) : String(d.getFullYear());
  const parts = s.order === 'mdy' ? [mon, day, year] : s.order === 'ymd' ? [year, mon, day] : [day, mon, year];
  return parts.join(s.sep);
}

export function dateText(d: Date, s: Settings): DateText {
  const weekday = WEEKDAYS[weekdayIndex(d)];
  const month = MONTHS[d.getMonth()];
  const mon = month.slice(0, 3);
  const day = String(d.getDate());
  const year = String(d.getFullYear());
  const MON = mon.toUpperCase();
  let long = `${day} ${month} ${year}`;
  let short = `${day} ${MON} ${year}`;
  if (s.order === 'mdy') {
    long = `${month} ${day}, ${year}`;
    short = `${MON} ${day} ${year}`;
  } else if (s.order === 'ymd') {
    long = `${year} ${month} ${day}`;
    short = `${year} ${MON} ${day}`;
  }
  const numeric = numericDate(d, s);
  const mm = s.zero ? pad2(d.getMonth() + 1) : String(d.getMonth() + 1);
  const dd = s.zero ? pad2(d.getDate()) : String(d.getDate());
  const dm = s.order === 'mdy' ? `${mm}${s.sep}${dd}` : s.order === 'ymd' ? `${mm}${s.sep}${dd}` : `${dd}${s.sep}${mm}`;
  const nyear = s.shortYear ? pad2(d.getFullYear() % 100) : String(d.getFullYear());
  const num = !!s.monthNumber;
  return {
    weekday, wd3: weekday.slice(0, 3), day, month, mon, year,
    long: num ? numeric : long, short: num ? numeric : short,
    numeric, monthFirst: s.order === 'mdy',
    monthNum: d.getMonth() + 1, yearFirst: s.order === 'ymd',
    numMonth: num, mm, dm, nyear, sep: s.sep,
  };
}
