/** Ink Date settings: chosen once, kept in the plugin's own folder. */
import { Native } from './native';
import { currentNote, pluginDir } from './sdk';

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

/*
 * Styles. Four styles shared by every note (1–4) and, for any note that wants one, a style of
 * its own ("This note", slot 0). A note you never set up uses style 1. Each note remembers which
 * one it uses. Only two choices are global, not part of a style: "Ask each time" and
 * "Select after inserting".
 *
 * Everything lives in one small file in the plugin's own folder. A note is known by the FILE_ID
 * the Supernote writes in the first bytes of every .note (kept when it is renamed or moved); only
 * that header is read, never a page. Nothing is written into the notes.
 */
export type Look = Omit<Settings, 'ask' | 'select'>;
export type Slot = 0 | 1 | 2 | 3 | 4;
export const SHARED: Slot[] = [1, 2, 3, 4];
type NoteEntry = { use: Slot; own?: Look; t: number };
type Store = { v: 2; ask: boolean; select: boolean; presets: Look[]; notes: Record<string, NoteEntry> };
/** Notes remembered at most; the ones not touched for longest are forgotten first. */
const MAX_NOTES = 400;

const lookOf = (s: Settings): Look => {
  const look: Partial<Settings> = { ...s };
  delete look.ask;
  delete look.select;
  return look as Look;
};
const FRESH: Design[] = ['classic', 'journal', 'margin', 'mono'];
const freshPresets = (): Look[] => FRESH.map((style) => lookOf({ ...DEFAULTS, style }));

function readStore(raw: unknown): Store {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  if (r.v !== 2) {
    // Version 1.9 and earlier kept one set of settings: it becomes style 1.
    const old = sanitize(raw);
    const presets = freshPresets();
    if (raw) {presets[0] = lookOf(old);}
    return { v: 2, ask: old.ask, select: old.select, presets, notes: {} };
  }
  const g = sanitize({ ask: r.ask, select: r.select });
  const fresh = freshPresets();
  const presets = [0, 1, 2, 3].map((i) => (r.presets?.[i] ? lookOf(sanitize(r.presets[i])) : fresh[i]));
  const notes: Record<string, NoteEntry> = {};
  for (const [k, e] of Object.entries((r.notes ?? {}) as Record<string, any>)) {
    if (!e || typeof e !== 'object' || ![0, 1, 2, 3, 4].includes(e.use)) {continue;}
    notes[k] = { use: e.use, t: Number(e.t) || 0, ...(e.own ? { own: lookOf(sanitize(e.own)) } : {}) };
  }
  return { v: 2, ask: g.ask, select: g.select, presets, notes };
}

async function load(): Promise<Store> {
  try {
    const text = await Native.readText((await pluginDir()) + FILE);
    return readStore(text ? JSON.parse(text) : null);
  } catch {
    return readStore(null);
  }
}

async function store(st: Store): Promise<void> {
  const keys = Object.keys(st.notes);
  if (keys.length > MAX_NOTES) {
    keys.sort((a, b) => st.notes[a].t - st.notes[b].t).slice(0, keys.length - MAX_NOTES).forEach((k) => delete st.notes[k]);
  }
  await Native.writeText((await pluginDir()) + FILE, JSON.stringify(st));
}

const ids = new Map<string, string>();
/**
 * The open note's key: its FILE_ID, read once per note while the plugin runs (a few hundred
 * bytes at the start of the file). Without one, its path. Null when no note is open.
 */
export async function noteKey(): Promise<string | null> {
  const note = await currentNote().catch(() => null);
  if (!note) {return null;}
  let id = ids.get(note.path);
  if (!id) {
    const fid = await Native.fileId(note.path).catch(() => null);
    id = fid ? `id:${fid}` : `path:${note.path}`;
    ids.set(note.path, id);
  }
  return id;
}

function slotOf(st: Store, key: string | null): Slot {
  const e = key ? st.notes[key] : undefined;
  if (!e) {return 1;}
  return e.use === 0 && !e.own ? 1 : e.use;
}

function lookIn(st: Store, key: string | null, slot: Slot): Look {
  if (slot === 0) {return (key && st.notes[key]?.own) || st.presets[0];}
  return st.presets[slot - 1];
}

export type StyleState = { slot: Slot; settings: Settings; inNote: boolean };

/** What the open note uses: which style, and the settings it gives. */
export async function loadState(): Promise<StyleState> {
  const [st, key] = await Promise.all([load(), noteKey()]);
  const slot = slotOf(st, key);
  return { slot, settings: { ...lookIn(st, key, slot), ask: st.ask, select: st.select }, inNote: !!key };
}

/** The settings for the open note (its own style, or the shared style it uses). */
export async function loadSettings(): Promise<Settings> {
  return (await loadState()).settings;
}

/** Saves a change: to the style the open note uses; "ask" and "select" for every style. */
export async function saveSettings(s: Settings): Promise<void> {
  const [st, key] = await Promise.all([load(), noteKey()]);
  const slot = slotOf(st, key);
  const look = lookOf(sanitize(s));
  st.ask = s.ask;
  st.select = s.select;
  if (slot === 0 && key) {st.notes[key] = { ...st.notes[key], use: 0, own: look, t: Date.now() };}
  else {st.presets[Math.max(1, slot) - 1] = look;}
  await store(st);
}

/**
 * The open note switches to another style. Its own style starts as a copy of what it used
 * until now, and is kept if the note goes back to a shared one later.
 */
export async function chooseSlot(slot: Slot): Promise<StyleState> {
  const [st, key] = await Promise.all([load(), noteKey()]);
  if (!key) {return loadState();}
  const e = st.notes[key];
  if (slot === 0) {
    const own = e?.own ?? lookIn(st, key, slotOf(st, key));
    st.notes[key] = { use: 0, own, t: Date.now() };
  } else if (slot === 1 && !e?.own) {
    delete st.notes[key]; // the default: nothing to remember
  } else {
    st.notes[key] = { ...e, use: slot, t: Date.now() };
  }
  await store(st);
  return loadState();
}

/** Copies one style over another ("This note" is the open note's own style). */
export async function copySlot(from: Slot, to: Slot): Promise<void> {
  if (from === to) {return;}
  const [st, key] = await Promise.all([load(), noteKey()]);
  const look = { ...lookIn(st, key, from) };
  if (to === 0) {
    if (!key) {return;}
    st.notes[key] = { use: 0, own: look, t: Date.now() }; // pasted into this note: it now uses it
  } else {
    st.presets[to - 1] = look;
  }
  await store(st);
}
