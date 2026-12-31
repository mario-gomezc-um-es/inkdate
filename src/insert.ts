/**
 * Putting the date on the page: one call, only when the user taps the button.
 *
 * The date goes in as one picture, at the chosen spot of the current page, through the note
 * itself (as InkShapes places its figures). Nothing is written into the .note file behind the
 * open note: changing the file of the note on screen makes the tablet reload it (a full-screen
 * refresh) and, if that meets the selection of the new date, it can throw you out of the note.
 * The keyword «YYYY-MM-DD» that the calendar and Inkdex read is added later, when a panel is
 * open (see flushPending in calendar.ts); until then the date is kept as pending in the log.
 */
import { PluginCommAPI } from 'sn-plugin-lib';
import { iso } from './dates';
import { renderDesign, stampDir } from './render';
import { hasAll } from './permissions';
import { currentNote, exclusive, pageSize, saveNote, sleep, unwrap, errorOf } from './sdk';
import { GRID_COLS, GRID_ROWS, loadSettings, placeCell, SIZE_SCALE, type Design, type Place, type Settings } from './settings';
import { dateInNote, dateOnPage, logInsert } from './calendar';

export type InsertResult =
  | { ok: true; rect: Rect; page: { width: number; height: number } }
  | { ok: false; reason: 'no-note' | 'save' | 'failed' | 'permission' | 'exists'; detail?: string };

export type Rect = { left: number; top: number; right: number; bottom: number };

/**
 * Where the date goes: the spot chosen on the page if there is one (kept inside the page), else
 * the grid spot's share of the free space (column 0 flush left, the last flush right).
 */
export function placeRect(w: number, h: number, page: { width: number; height: number }, place: Place, spot?: { x: number; y: number } | null): Rect {
  if (spot) {
    const left = Math.round(Math.min(Math.max(0, spot.x * page.width), Math.max(0, page.width - w)));
    const top = Math.round(Math.min(Math.max(0, spot.y * page.height), Math.max(0, page.height - h)));
    return { left, top, right: left + w, bottom: top + h };
  }
  const mx = Math.round(page.width * 0.045);
  const my = Math.round(page.height * 0.035);
  const { row, col } = placeCell(place);
  const freeX = Math.max(0, page.width - 2 * mx - w);
  const freeY = Math.max(0, page.height - 2 * my - h);
  const left = Math.round(mx + (freeX * col) / (GRID_COLS - 1));
  const top = Math.round(my + (freeY * row) / (GRID_ROWS - 1));
  return { left, top, right: left + w, bottom: top + h };
}

async function pictureElement(path: string, rect: Rect, page: number): Promise<any | null> {
  const el = unwrap<any>(await PluginCommAPI.createElement(200));
  if (!el) {return null;}
  el.picture = { picturePath: path, rect };
  el.pageNum = page;
  el.layerNum = 0;
  return el;
}

const COUNT_KEYS = ['trailNum', 'bitmapNum', 'titleNum', 'normalTextBoxNum', 'digestTextBoxNum',
  'digestTextBoxEditableNum', 'geometryNum', 'trailLinkNum', 'textLinkNum', 'todoLinkNum'];

/**
 * Lassoes the new date so it can be dragged, but only if the lasso holds nothing else: a rect
 * lasso takes every element inside it, so with older ink in that corner the selection is
 * dropped and the date simply stays where it is.
 */
export async function selectOnly(rect: Rect, page: { width: number; height: number }): Promise<boolean> {
  const expected: Record<string, number> = { bitmapNum: 1 };
  await sleep(400); // let the note lay the new elements down
  const pad = 6;
  try {
    const made = await PluginCommAPI.lassoElements({
      left: Math.max(0, rect.left - pad), top: Math.max(0, rect.top - pad),
      right: Math.min(page.width, rect.right + pad), bottom: Math.min(page.height, rect.bottom + pad),
    });
    if (unwrap<boolean>(made) !== true) {return false;} // no lasso: nothing to drop either
    const counts = unwrap<Record<string, number>>(await PluginCommAPI.getLassoElementTypeCounts());
    const clean = !!counts && COUNT_KEYS.every((k) => (counts[k] ?? 0) === (expected[k] ?? 0));
    if (!clean) {await PluginCommAPI.setLassoBoxState(2);}
    return clean;
  } catch {
    return false;
  }
}

/**
 * Writes the date. With `select` false the lasso is left to the caller: a panel on screen has to
 * close first, or the selection is lost when it does.
 */
export function insertDate(design?: Design, date = new Date(), given?: Settings, select = true): Promise<InsertResult> {
  return exclusive(() => insertNow(design, date, given, select));
}

async function insertNow(design: Design | undefined, date: Date, given: Settings | undefined, select: boolean): Promise<InsertResult> {
  const note = await currentNote();
  if (!note) {return { ok: false, reason: 'no-note' };}
  if (!(await hasAll())) {return { ok: false, reason: 'permission' };}
  const s = given ?? (await loadSettings());
  const key = iso(date);
  // Already there: write nothing. An erased date is written again. The note is saved (so the
  // file shows what is on screen) only when this date is in the note at all; mostly it is not,
  // and the insert then never touches the note's file.
  if (await dateInNote(note.path, key).catch(() => false)) {
    if (!(await saveNote())) {return { ok: false, reason: 'save' };}
    if (await dateOnPage(note.path, note.page, key).catch(() => false)) {return { ok: false, reason: 'exists' };}
  }
  const page = await pageSize(note.path, note.page);

  const png = await renderDesign(design ?? s.style, date, s, SIZE_SCALE[s.size], 'date-', stampDir());
  const rect = placeRect(png.width, png.height, page, s.place, s.spot);
  const el = await pictureElement(png.path, rect, note.page);
  if (!el) {return { ok: false, reason: 'failed', detail: 'picture' };}

  const res = await PluginCommAPI.insertPageElements([el], note.page, 0);
  try { await el.recycle?.(); } catch {}
  if (unwrap<boolean>(res) !== true) {
    const code = (res as { error?: { code?: number } } | null)?.error?.code;
    return { ok: false, reason: 'failed', detail: `${code ?? ''} ${errorOf(res)}`.trim() };
  }

  // Only Ink Date's own log is written now; the note file is left alone (see the top).
  await logInsert({ path: note.path, page: note.page, iso: key, w: png.width, h: png.height, png: png.path, pending: true });

  if (select && s.select) {await selectOnly(rect, page);}
  return { ok: true, rect, page };
}
