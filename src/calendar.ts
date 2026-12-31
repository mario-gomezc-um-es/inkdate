/**
 * The calendar's days: the day each page was created on (read from the .note file, so editing a
 * page later never moves it), plus the dates placed with Ink Date. Each day opens its first page.
 *
 * The dates placed with Ink Date are read from the keywords it leaves («2026-12-15»).
 * Inkdex reads the same keywords from the .note file. Keywords belong to their page, so they
 * move with it when pages are inserted, moved or deleted.
 *
 * A date just placed is only in Ink Date's log, marked pending: its keyword is written when the
 * calendar opens next, never at the moment the date goes on the page.
 */
import { PluginCommAPI, PluginFileAPI } from 'sn-plugin-lib';
import { Native } from './native';
import { parseIso } from './dates';
import { exclusive, pluginDir, saveNote, sleep, unwrap } from './sdk';

export type DateHit = { iso: string; y: number; m: number; d: number; page: number };

/**
 * What Ink Date remembers of each insert: the picture's file (whose name holds the date) and
 * proportions identify it later. `pending`: its keyword is not written yet.
 */
type LogEntry = { path: string; page: number; iso: string; w?: number; h?: number; png?: string; pending?: boolean; gone?: boolean };
const LOG = '/inkdate-log.json';
const STAMPS = '/inkdate-checked.json';
const META = '/inkdate-meta.json';

async function readJson<V>(name: string, fallback: V): Promise<V> {
  try {
    const t = await Native.readText((await pluginDir()) + name);
    return t ? (JSON.parse(t) as V) : fallback;
  } catch {
    return fallback;
  }
}
async function writeJson(name: string, v: unknown): Promise<void> {
  try { await Native.writeText((await pluginDir()) + name, JSON.stringify(v)); } catch {}
}

export async function logInsert(e: LogEntry): Promise<void> {
  const list = await readJson<LogEntry[]>(LOG, []);
  list.push(e);
  // The last 400 entries, and every pending one: those still owe their keyword.
  const keep = new Set(list.slice(-400));
  await writeJson(LOG, list.filter((x) => x.pending || keep.has(x)));
}

const readLog = () => readJson<LogEntry[]>(LOG, []);

/**
 * Keyword pages should count from 0 like every other plugin call; some firmware answers from 1.
 * Ink Date measures it once, right after writing a keyword (see calibrateKeywordBase), and keeps
 * the answer. Until then: a page equal to the page count means «from 1».
 */
export async function keywordBase(raw: { page: number }[], total: number): Promise<0 | 1> {
  const meta = await readJson<{ keywordBase?: 0 | 1 }>(META, {});
  if (meta.keywordBase === 0 || meta.keywordBase === 1) {return meta.keywordBase;}
  return raw.some((k) => k.page >= total) ? 1 : 0;
}

/** Reads back a keyword just written on 0-based `page` and records how the firmware counts. */
export async function calibrateKeywordBase(path: string, page: number, key: string): Promise<void> {
  try {
    const got = unwrap<{ keyword: string; page: number }[]>(await PluginFileAPI.getKeyWords(path, [page])) ?? [];
    const k = got.find((x) => x.keyword === key);
    if (!k) {return;}
    const base = k.page === page + 1 ? 1 : k.page === page ? 0 : null;
    if (base != null) {await writeJson(META, { keywordBase: base });}
  } catch {}
}

type RawKey = { keyword: string; page: number; index: number };

async function dateKeywords(path: string): Promise<{ keys: (RawKey & { page0: number })[]; total: number }> {
  const total = unwrap<number>(await PluginFileAPI.getNoteTotalPageNum(path)) ?? 0;
  if (total <= 0) {return { keys: [], total: 0 };}
  const pages = Array.from({ length: total }, (_, i) => i);
  const raw = (unwrap<RawKey[]>(await PluginFileAPI.getKeyWords(path, pages)) ?? [])
    .filter((k) => k && typeof k.keyword === 'string' && parseIso(k.keyword));
  const base = await keywordBase(raw, total);
  return { keys: raw.map((k) => ({ ...k, page0: Math.max(0, k.page - base) })), total };
}

/** The pictures on a page (0-based), read from the saved file. */
async function pagePictures(path: string, page0: number): Promise<Pic[]> {
  const els = unwrap<any[]>(await PluginFileAPI.getElements(page0, path)) ?? [];
  const out: Pic[] = [];
  for (const e of els) {
    const r = e?.type === 200 ? e.picture?.rect : null;
    if (r) {out.push({ w: r.right - r.left, h: r.bottom - r.top, path: String(e.picture?.picturePath ?? '') });}
  }
  els.forEach((e) => { try { e?.recycle?.(); } catch {} });
  return out;
}

type Pic = { w: number; h: number; path: string };
const HAS_ISO = /-\d{4}-\d{2}-\d{2}-/;

/**
 * Is the date for `iso` still drawn on this page? Ink Date's pictures carry the date in their
 * file name (…/.inkdate/date-leaf-2026-12-15-x.png), so one with that date counts and one with
 * another date does not. Older pictures without the date in the name, or a picture whose path
 * the note changed, count when they have the proportions of a date written for that day (moving
 * or resizing keeps them). With no record of that day, any picture counts, to be safe.
 */
export function dateStillThere(pics: Pic[], iso: string, log: LogEntry[], notePath: string): boolean {
  if (pics.some((p) => p.path.includes('/.inkdate/') && p.path.includes(`-${iso}-`))) {return true;}
  if (pics.some((p) => p.path.includes('/.inkdate/') && !HAS_ISO.test(p.path))) {return true;}
  pics = pics.filter((p) => !p.path.includes('/.inkdate/'));
  const mine = log.filter((e) => e.iso === iso && e.path === notePath && e.w && e.h);
  if (!mine.length) {return pics.length > 0;}
  return pics.some((p) => p.h > 0 && mine.some((e) => Math.abs(p.w / p.h - e.w! / e.h!) / (e.w! / e.h!) < 0.03));
}

/**
 * Writes the keywords of the dates placed since the calendar last opened. Each date is looked for
 * by its picture on the page it was placed on, or on any page if pages were moved since (notes
 * up to 300 pages); a date erased before this is simply dropped from the log. Returns whether
 * the open note's file was changed.
 */
async function flushPending(openPath: string): Promise<boolean> {
  const log = await readLog();
  const paths = [...new Set(log.filter((e) => e.pending).map((e) => e.path))];
  let changed = false;
  for (const path of paths) {
    const wrote = await flushNote(path, log).catch(() => false);
    if (path === openPath) {changed = wrote;}
  }
  if (paths.length) {await writeJson(LOG, log.filter((e) => !e.gone));}
  return changed;
}

/** How far from its recorded page a pending date is looked for, when pages were added or moved. */
const NEAR = 5;

async function flushNote(path: string, log: LogEntry[]): Promise<boolean> {
  const mine = log.filter((e) => e.pending && e.path === path);
  const total = unwrap<number>(await PluginFileAPI.getNoteTotalPageNum(path)) ?? 0;
  if (total <= 0) {return false;} // note not readable now (no access, moved): try again next time
  const seen = new Map<number, Pic[] | null>();
  const picsOf = async (p: number) => {
    if (!seen.has(p)) {seen.set(p, await pagePictures(path, p).catch(() => null));}
    return seen.get(p)!;
  };
  // Its own picture: the same file, an Ink Date picture of that day, or (if the note renamed the
  // file) a picture with exactly its proportions. Other dates' pictures never count.
  const isIt = (pics: Pic[], e: LogEntry) => pics.some((p) => {
    if (p.path === e.png) {return true;}
    if (p.path.includes('/.inkdate/')) {return p.path.includes(`-${e.iso}-`);}
    return !!e.w && !!e.h && p.h > 0 && Math.abs(p.w / p.h - e.w / e.h) / (e.w / e.h) < 0.03;
  });
  let wrote = false;
  for (const e of mine) {
    // Its page first, then the pages around it, nearest first.
    const order = [0];
    for (let d = 1; d <= NEAR; d++) {order.push(d, -d);}
    let at = -1;
    let unreadable = false;
    for (const d of order) {
      const p = e.page + d;
      if (p < 0 || p >= total) {continue;}
      const pics = await picsOf(p);
      if (!pics) {unreadable = true; continue;}
      if (isIt(pics, e)) {at = p; break;}
    }
    if (at < 0) {
      if (!unreadable) {e.pending = false; e.gone = true;} // erased before the calendar saw it
      continue;
    }
    e.pending = false;
    e.page = at;
    try {
      const have = unwrap<{ keyword: string }[]>(await PluginFileAPI.getKeyWords(path, [at])) ?? [];
      if (!have.some((k) => String(k.keyword).trim() === e.iso)) {
        await PluginFileAPI.insertKeyWord(path, at, e.iso);
        await calibrateKeywordBase(path, at, e.iso);
        wrote = true;
      }
    } catch {
      e.pending = true; // not written: try again next time
    }
  }
  return wrote;
}

/** Is `iso` placed anywhere in this note (keyword or pending date)? Reads no page. */
export async function dateInNote(path: string, iso: string): Promise<boolean> {
  const log = await readLog();
  if (log.some((e) => e.pending && e.path === path && e.iso === iso)) {return true;}
  const { keys } = await dateKeywords(path);
  return keys.some((k) => k.keyword.trim() === iso);
}

let reconciling: Promise<DateHit[]> | null = null;

/**
 * The dates of a note, after writing the keywords of dates placed since the calendar last opened
 * and removing those of dates erased from their page, so the calendar never offers a date that
 * is gone. For the open note it saves first (so what is on screen is on disk) and reloads it
 * once, only if its file had to change; otherwise the screen is left alone. Never runs at the
 * same time as an insert.
 */
export function reconcileNote(path: string, isOpen: boolean): Promise<DateHit[]> {
  if (reconciling) {return reconciling;}
  reconciling = exclusive(async () => {
    if (isOpen) {await saveNote();}
    const wrote = await flushPending(path).catch(() => false);
    const { keys } = await dateKeywords(path);
    // Unchanged since the last check: nothing can have been erased, so no page is read.
    const stamp = await Native.fileStamp(path).catch(() => '');
    const stamps = await readJson<Record<string, string>>(STAMPS, {});
    if (!wrote && stamp && stamps[path] === stamp) {return toHits(keys);}
    const log = await readLog();
    const byPage = new Map<number, typeof keys>();
    for (const k of keys) {byPage.set(k.page0, [...(byPage.get(k.page0) ?? []), k]);}
    const gone: (typeof keys)[number][] = [];
    const pages = [...byPage.keys()];
    for (let i = 0; i < pages.length; i += 3) {
      await Promise.all(pages.slice(i, i + 3).map(async (p) => {
        let pics: Pic[];
        try { pics = await pagePictures(path, p); } catch { return; } // unreadable: leave it alone
        for (const k of byPage.get(p)!) {
          if (!dateStillThere(pics, k.keyword.trim(), log, path)) {gone.push(k);}
        }
      }));
    }
    if (gone.length) {
      // Highest index first on each page, so the other indexes stay valid.
      gone.sort((a, b) => a.page - b.page || b.index - a.index);
      for (const k of gone) {
        try { await PluginFileAPI.deleteKeyWord(path, k.page0, k.index); } catch {}
      }
      await writeJson(LOG, log.filter((e) => e.pending || !(e.path === path && gone.some((g) => g.keyword.trim() === e.iso))));
    }
    if (isOpen && (wrote || gone.length)) {
      // One reload, while the calendar is up, so the open note matches its file again.
      try { await PluginCommAPI.reloadFile(); } catch {}
      await sleep(300); // let the note settle before anything else touches it
    }
    const left = keys.filter((k) => !gone.includes(k));
    const after = gone.length ? await Native.fileStamp(path).catch(() => '') : stamp;
    if (after) {
      const kept = Object.entries({ ...stamps, [path]: after }).slice(-60); // the last 60 notes
      await writeJson(STAMPS, Object.fromEntries(kept));
    }
    return toHits(left);
  }).finally(() => { reconciling = null; });
  return reconciling;
}

function toHits(keys: { keyword: string; page0: number }[]): DateHit[] {
  const hits: DateHit[] = [];
  for (const k of keys) {
    const p = parseIso(k.keyword)!;
    hits.push({ iso: k.keyword.trim(), ...p, page: k.page0 });
  }
  hits.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : a.page - b.page));
  return hits;
}

/** The dates of a note as its keywords say, without checking the pages. */
export async function readNoteDates(path: string): Promise<DateHit[]> {
  return toHits((await dateKeywords(path)).keys);
}

/**
 * Is the date for `iso` already on this page? Its keyword, or a pending entry in the log, says it
 * was placed here, and its picture is still drawn.
 */
export async function dateOnPage(path: string, page0: number, iso: string): Promise<boolean> {
  const { keys } = await dateKeywords(path);
  const log = await readLog();
  const keyed = keys.some((k) => k.page0 === page0 && k.keyword.trim() === iso);
  const pending = log.some((e) => e.pending && e.path === path && e.page === page0 && e.iso === iso);
  if (!keyed && !pending) {return false;}
  try {
    return dateStillThere(await pagePictures(path, page0), iso, log, path);
  } catch {
    return true;
  }
}

/**
 * The day each page was created on, from the saved file (its page ids), as hits for the
 * calendar. Kept per note while the file is unchanged. Empty when the file cannot be read.
 */
const created = new Map<string, { stamp: string; hits: DateHit[] }>();
export async function pageCreationHits(path: string): Promise<DateHit[]> {
  const stamp = await Native.fileStamp(path).catch(() => '');
  const have = created.get(path);
  if (stamp && have && have.stamp === stamp) {return have.hits;}
  const days = await Native.pageDays(path).catch(() => null);
  const hits: DateHit[] = [];
  (days ? days.split(',') : []).forEach((k, page) => {
    if (!/^\d{8}$/.test(k)) {return;}
    const isoDay = `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
    const p = parseIso(isoDay);
    if (p) {hits.push({ iso: isoDay, ...p, page });}
  });
  if (stamp) {created.set(path, { stamp, hits });}
  return hits;
}

/** Creation days and Ink Date dates together, sorted by date and then page. */
export function mergeHits(a: DateHit[], b: DateHit[]): DateHit[] {
  return [...a, ...b].sort((x, y) => (x.iso < y.iso ? -1 : x.iso > y.iso ? 1 : x.page - y.page));
}

/** Month index (y*12 + m-1) helpers. */
export const mIndex = (y: number, m: number) => y * 12 + (m - 1);

export type CalendarModel = {
  minM: number; maxM: number;          // month indexes with dates
  years: number[];                      // years with dates, ascending
  yearMode: boolean;                    // more than 2 years: months only
  byDay: Map<string, number>;           // iso → first page
  byMonth: Map<number, number>;         // month index → first page
};

export function buildModel(hits: DateHit[]): CalendarModel | null {
  if (hits.length === 0) {return null;}
  const byDay = new Map<string, number>();
  const byMonth = new Map<number, number>();
  const years: number[] = [];
  for (const h of hits) {
    if (!byDay.has(h.iso) || byDay.get(h.iso)! > h.page) {byDay.set(h.iso, h.page);}
    const mi = mIndex(h.y, h.m);
    if (!byMonth.has(mi) || byMonth.get(mi)! > h.page) {byMonth.set(mi, h.page);}
    if (!years.includes(h.y)) {years.push(h.y);}
  }
  years.sort((a, b) => a - b);
  const months = [...byMonth.keys()].sort((a, b) => a - b);
  const minM = months[0];
  const maxM = months[months.length - 1];
  return { minM, maxM, years, yearMode: maxM - minM + 1 > 24, byDay, byMonth };
}

/** The month to open on: the date on the current page, else the most recent one. */
export function startMonth(hits: DateHit[], currentPage: number): number {
  const here = hits.filter((h) => h.page === currentPage);
  const pick = here.length ? here[here.length - 1] : (() => {
    // The nearest date written on an earlier page, else the latest date in the note.
    const before = hits.filter((h) => h.page <= currentPage).sort((a, b) => a.page - b.page);
    return before.length ? before[before.length - 1] : hits[hits.length - 1];
  })();
  return mIndex(pick.y, pick.m);
}

/** Calendar cells for a month, weeks starting on Monday; null = blank cell. */
export function monthCells(y: number, m: number): (number | null)[] {
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < lead; i++) {cells.push(null);}
  for (let d = 1; d <= days; d++) {cells.push(d);}
  while (cells.length % 7) {cells.push(null);}
  return cells;
}

/** For tests: the keyword writing step alone. */
export const _flushForTest = (openPath: string) => flushPending(openPath);
