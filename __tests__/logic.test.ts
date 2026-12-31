/** Pure logic: dates, the calendar model, settings and placement on the page. */
jest.mock('sn-plugin-lib', () => ({ PluginCommAPI: {}, PluginFileAPI: {}, PluginManager: {}, PluginNoteAPI: {}, PointUtils: {} }));

import { dateText, numericDate, iso, parseIso } from '../src/dates';
import { buildModel, dateStillThere, mergeHits, monthCells, startMonth, type DateHit } from '../src/calendar';
import { DEFAULTS } from '../src/settings';
import { placeRect } from '../src/insert';
import { exclusive } from '../src/sdk';

const D = new Date(2026, 11, 15); // Tuesday 15 December 2026

test('numeric and text dates follow the chosen order', () => {
  expect(numericDate(D, DEFAULTS)).toBe('15/12/2026');
  expect(numericDate(new Date(2026, 2, 5), { ...DEFAULTS, zero: false, sep: '-', order: 'mdy' })).toBe('3-5-2026');
  expect(numericDate(D, { ...DEFAULTS, order: 'ymd', sep: '.', shortYear: true })).toBe('26.12.15');
  const t = dateText(D, { ...DEFAULTS, order: 'mdy' });
  expect(t.weekday).toBe('Tuesday');
  expect(t.long).toBe('December 15, 2026');
  expect(t.short).toBe('DEC 15 2026');
  expect(iso(new Date(2027, 0, 3))).toBe('2027-01-03');
  expect(parseIso('2026-12-15')).toEqual({ y: 2026, m: 12, d: 15 });
  expect(parseIso('Meeting')).toBeNull();
});

test('month cells start on Monday', () => {
  const cells = monthCells(2026, 12); // 1 Dec 2026 is a Tuesday
  expect(cells[0]).toBeNull();
  expect(cells[1]).toBe(1);
  expect(cells.length % 7).toBe(0);
  expect(cells.filter((c) => c != null).length).toBe(31);
});

const hit = (s: string, page: number): DateHit => ({ iso: s, ...parseIso(s)!, page });

test('calendar model: month mode, first page per day, year mode past two years', () => {
  const hits = [hit('2026-12-14', 0), hit('2026-12-15', 3), hit('2026-12-15', 5), hit('2027-01-02', 8)];
  const m = buildModel(hits)!;
  expect(m.yearMode).toBe(false);
  expect(m.byDay.get('2026-12-15')).toBe(3);
  expect(startMonth(hits, 4)).toBe(2026 * 12 + 11); // page 4 belongs to the 15th
  expect(startMonth(hits, 9)).toBe(2027 * 12);
  const long = buildModel([hit('2023-01-10', 0), hit('2026-02-01', 40)])!;
  expect(long.yearMode).toBe(true);
  expect(long.years).toEqual([2023, 2026]);
});

test('a date counts as still there by its folder, or its proportions, even moved or resized', () => {
  const log = [{ path: 'n', page: 3, iso: '2026-12-15', w: 600, h: 80 }];
  expect(dateStillThere([{ w: 10, h: 10, path: '/a/.inkdate/x.png' }], '2026-12-15', log, 'n')).toBe(true);
  expect(dateStillThere([{ w: 300, h: 40, path: 'embedded' }], '2026-12-15', log, 'n')).toBe(true); // resized
  expect(dateStillThere([{ w: 300, h: 300, path: 'embedded' }], '2026-12-15', log, 'n')).toBe(false); // another picture
  expect(dateStillThere([], '2026-12-15', log, 'n')).toBe(false);
  expect(dateStillThere([{ w: 300, h: 300, path: 'embedded' }], '2026-12-01', log, 'n')).toBe(true); // no record: keep
});

test('every design gets the month number and order it needs', () => {
  const t = dateText(D, DEFAULTS);
  expect(t.monthNum).toBe(12);
  expect(t.yearFirst).toBe(false);
  expect(dateText(D, { ...DEFAULTS, order: 'ymd' }).yearFirst).toBe(true);
  // Handwriting styles saved by 1.2 fall back to the default design.
  const { sanitize, DESIGNS } = require('../src/settings');
  expect(sanitize({ style: 'hand2' }).style).toBe('classic');
  expect(sanitize({ style: 'roman' }).style).toBe('roman');
  expect(DESIGNS.length).toBe(15);
});

test('placement on the full-page grid stays on the page', () => {
  const page = { width: 1920, height: 2560 };
  const tl = placeRect(400, 100, page, 'r0c0');
  const tr = placeRect(400, 100, page, 'r0c5');
  expect(tl.left).toBe(86);
  expect(tr.right).toBe(1920 - 86);
  expect(tl.top).toBe(90);
  const lefts = [0, 1, 2, 3, 4, 5].map((c) => placeRect(400, 100, page, `r3c${c}`).left);
  expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
  const tops = [0, 1, 2, 3, 4, 5, 6, 7].map((r) => placeRect(400, 100, page, `r${r}c2`).top);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  expect(placeRect(400, 100, page, 'r7c2').bottom).toBe(2560 - 90);
  // 48 spots, and older saved places still mean the same spot.
  const { PLACES, sanitize } = require('../src/settings');
  expect(PLACES.length).toBe(48);
  expect(sanitize({ place: 'b4' }).place).toBe('r7c4');
  expect(sanitize({ place: 'tr' }).place).toBe('r0c5');
  expect(sanitize({ place: 'r5c1' }).place).toBe('r5c1');
  expect(sanitize({ size: 'XL' }).size).toBe('XL');

});

test('months as numbers: every text the designs use is numeric', () => {
  const t = dateText(new Date(2005, 0, 4), { ...DEFAULTS, monthNumber: true });
  expect(t.long).toBe('04/01/2005');
  expect(t.short).toBe('04/01/2005');
  expect(t.dm).toBe('04/01');
  expect(t.mm).toBe('01');
  expect(t.numMonth).toBe(true);
  const us = dateText(new Date(2005, 0, 4), { ...DEFAULTS, monthNumber: true, order: 'mdy', sep: '-', zero: false, shortYear: true });
  expect(us.long).toBe('1-4-05');
  expect(us.dm).toBe('1-4');
  expect(us.nyear).toBe('05');
  expect(dateText(new Date(2005, 0, 4), DEFAULTS).long).toBe('4 January 2005');
});

test('a spot chosen on the page wins over the grid and stays inside the page', () => {
  const page = { width: 1920, height: 2560 };
  expect(placeRect(400, 80, page, 'r0c5', { x: 0.5, y: 0.5 })).toEqual({ left: 960, top: 1280, right: 1360, bottom: 1360 });
  expect(placeRect(400, 80, page, 'r0c5', { x: 0.99, y: 1 }).right).toBe(1920);
  expect(placeRect(400, 80, page, 'r0c5', null).top).toBe(placeRect(400, 80, page, 'r0c5').top);
});

test('note jobs never overlap: an insert waits for the calendar check, and a failure does not block the next', async () => {
  const seen: string[] = [];
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const a = exclusive(async () => { seen.push('check+'); await wait(20); seen.push('check-'); });
  const b = exclusive(async () => { seen.push('insert+'); throw new Error('x'); });
  const c = exclusive(async () => { seen.push('select'); return 3; });
  await a; await expect(b).rejects.toThrow('x');
  expect(await c).toBe(3);
  expect(seen).toEqual(['check+', 'check-', 'insert+', 'select']);
});

test('a date is told apart from another date on the same page by its picture', () => {
  const pics = [{ w: 600, h: 80, path: '/s/MyStyle/.inkdate/date-leaf-2026-12-15-k.png' }];
  expect(dateStillThere(pics, '2026-12-15', [], '/n.note')).toBe(true);
  expect(dateStillThere(pics, '2026-12-16', [], '/n.note')).toBe(false);
});

test('creation days and Ink Date dates together: each day opens its first page', () => {
  const created = [hit('2026-11-03', 0), hit('2026-11-03', 1), hit('2026-12-10', 5)];
  const placed = [hit('2026-12-10', 6), hit('2026-12-15', 2)]; // a date written later on an older page
  const m = buildModel(mergeHits(created, placed))!;
  expect(m.byDay.get('2026-11-03')).toBe(0);
  expect(m.byDay.get('2026-12-10')).toBe(5);
  expect(m.byDay.get('2026-12-15')).toBe(2);
  expect(m.byMonth.get(2026 * 12 + 10)).toBe(0);
});
