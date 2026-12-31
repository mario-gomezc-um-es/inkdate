/** PNG rendering through the native module: the typeset date designs. */
/* eslint-disable no-bitwise */
import { NativeModules } from 'react-native';
import { Native } from './native';
import { pluginDir } from './sdk';
import { FONTS, FONT_VERSION } from './fonts';
import { dateText, iso } from './dates';
import type { Design, Settings } from './settings';

/** Raised whenever DateDesigns.kt draws differently, so no older PNG is reused. */
const DRAWING = 'd2';

let fontsReady: Promise<boolean> | null = null;

export function ensureFonts(): Promise<boolean> {
  if (!fontsReady) {
    fontsReady = (async () => {
      const dir = await pluginDir();
      // Names only first: the fonts (160 KB) cross to the native side only when not yet on disk.
      const names = Object.fromEntries(Object.keys(FONTS).map((k) => [k, '']));
      return (await Native.prepareFonts(dir, names, FONT_VERSION)) || Native.prepareFonts(dir, FONTS, FONT_VERSION);
    })();
    fontsReady.catch(() => { fontsReady = null; });
  }
  return fontsReady;
}

/** Short stable hash for file names (FNV-1a). */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export type Png = { path: string; width: number; height: number };

/** Where pictures for the page go: a hidden folder in MyStyle, which the note app can read. */
export function stampDir(): string {
  const root: string = NativeModules.InkDate?.storage || NativeModules.InkDate?.getConstants?.().storage || '/storage/emulated/0';
  return root + '/MyStyle/.inkdate';
}

/** Draws a typeset design for `date` at `scale`; `prefix` separates previews from stamps. */
export async function renderDesign(design: Design, date: Date, s: Settings, scale: number, prefix: string, folder?: string): Promise<Png> {
  await ensureFonts();
  const spec = { ...dateText(date, s), design, scale, showWeekday: s.weekday };
  const json = JSON.stringify(spec);
  const dir = folder ?? (await pluginDir()) + '/images';
  // The name changes whenever the picture would: a PNG already there is reused as it is.
  const path = `${dir}/${prefix}${design}-${iso(date)}-${hash(`${json}|${FONT_VERSION}|${DRAWING}`)}.png`;
  const size = await Native.renderDesign(json, path);
  return { path, width: size.width, height: size.height };
}

export async function clearImages(prefix: string): Promise<void> {
  await Native.clearFiles((await pluginDir()) + '/images', prefix);
}
