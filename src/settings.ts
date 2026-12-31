/** Ink Date settings: chosen once, kept in the plugin's own folder. */
import { Native } from './native';
import { pluginDir } from './sdk';

export const DESIGNS = ['classic', 'theorem', 'smallcaps', 'framed', 'margin', 'title', 'section', 'roman', 'minimal', 'journal', 'block', 'leaf', 'stamp', 'mono', 'heading'] as const;
export type Design = (typeof DESIGNS)[number];

export type Order = 'dmy' | 'mdy' | 'ymd';
export type Sep = '/' | '-' | '.';
export type SizeKey = 'XS' | 'S' | 'M' | 'L' | 'XL';
export const SIZES: SizeKey[] = ['XS', 'S', 'M', 'L', 'XL'];
/** A spot on a grid over the whole page: row 0 (top) … 7 (bottom), column 0 (left) … 5 (right). */
export type Place = string; // 'r{row}c{col}'
export const GRID_ROWS = 8;
export const GRID_COLS = 6;
export const PLACES: Place[] = Array.from({ length: GRID_ROWS * GRID_COLS }, (_, i) => `r${Math.floor(i / GRID_COLS)}c${i % GRID_COLS}`);
export function placeCell(p: Place): { row: number; col: number } {
  const m = /^r(\d)c(\d)$/.exec(p);
  return m ? { row: +m[1], col: +m[2] } : { row: 0, col: GRID_COLS - 1 };
}
/** Earlier versions: tl/tc/tr/bl/bc/br, then t0…t5 and b0…b5. */
function oldPlace(v: string): Place | null {
  const named: Record<string, string> = { tl: 't0', tc: 't2', tr: 't5', bl: 'b0', bc: 'b2', br: 'b5' };
  const m = /^([tb])([0-5])$/.exec(named[v] ?? v);
  return m ? `r${m[1] === 't' ? 0 : GRID_ROWS - 1}c${m[2]}` : null;
}

export type Settings = {
  style: Design;
  ask: boolean;          // true: choose the style each time
  weekday: boolean;
  order: Order;
  sep: Sep;
  shortYear: boolean;
  zero: boolean;         // 05 instead of 5 in numeric dates
  monthNumber: boolean;  // the month as a number (04/01/2005) in every design, not its name
  size: SizeKey;
  place: Place;          // grid spot, used until a spot is chosen on the page
  spot: { x: number; y: number } | null; // chosen on the page: top-left corner as shares of the page
  select: boolean;       // lasso the date right after inserting it, ready to move
};

export const DEFAULTS: Settings = {
  style: 'classic',
  ask: false,
  weekday: true,
  order: 'dmy',
  sep: '/',
  shortYear: false,
  zero: true,
  monthNumber: false,
  size: 'M',
  place: 'r0c5',
  spot: null,
  select: true,
};

export const SIZE_SCALE: Record<SizeKey, number> = { XS: 0.65, S: 0.8, M: 1, L: 1.25, XL: 1.55 };

export function sanitize(raw: unknown): Settings {
  const s: Settings = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') {return s;}
  const r = raw as Record<string, unknown>;
  // A handwriting style from version 1.2 no longer exists: the default design takes its place.
  if (DESIGNS.includes(r.style as Design)) {s.style = r.style as Design;}
  if (typeof r.ask === 'boolean') {s.ask = r.ask;}
  if (typeof r.weekday === 'boolean') {s.weekday = r.weekday;}
  if (['dmy', 'mdy', 'ymd'].includes(r.order as string)) {s.order = r.order as Order;}
  if (['/', '-', '.'].includes(r.sep as string)) {s.sep = r.sep as Sep;}
  if (typeof r.shortYear === 'boolean') {s.shortYear = r.shortYear;}
  if (typeof r.zero === 'boolean') {s.zero = r.zero;}
  if (typeof r.monthNumber === 'boolean') {s.monthNumber = r.monthNumber;}
  if (SIZES.includes(r.size as SizeKey)) {s.size = r.size as SizeKey;}
  if (PLACES.includes(r.place as Place)) {s.place = r.place as Place;} else if (typeof r.place === 'string' && oldPlace(r.place)) {s.place = oldPlace(r.place)!;}
  if (typeof r.select === 'boolean') {s.select = r.select;}
  const sp = r.spot as { x?: unknown; y?: unknown } | null;
  if (sp && typeof sp.x === 'number' && typeof sp.y === 'number' && Number.isFinite(sp.x) && Number.isFinite(sp.y)) {
    s.spot = { x: Math.min(1, Math.max(0, sp.x)), y: Math.min(1, Math.max(0, sp.y)) };
  }
  return s;
}

const FILE = '/inkdate-settings.json';

export async function loadSettings(): Promise<Settings> {
  try {
    const text = await Native.readText((await pluginDir()) + FILE);
    return sanitize(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  await Native.writeText((await pluginDir()) + FILE, JSON.stringify(s));
}
