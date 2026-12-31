/** One fixed sample date (Tuesday 4 January 2005) drawn in every design, for the tiles and the chooser. */
import { useEffect, useState } from 'react';
import { clearImages, renderDesign, type Png } from '../render';
import { DESIGNS, type Design, type Settings } from '../settings';
import { Native } from '../native';
import { pluginDir } from '../sdk';

/** Always the same date in the previews, so the designs are compared, not the days. */
export const SAMPLE_DATE = new Date(2005, 0, 4);

export type Previews = Partial<Record<Design, Png | null>>;

/** Redrawn only when an option that changes the text changes; one design at a time. */
export function usePreviews(s: Settings | null): Previews {
  const [p, setP] = useState<Previews>({});
  const key = s ? JSON.stringify([s.weekday, s.order, s.sep, s.shortYear, s.zero, s.monthNumber]) : '';
  useEffect(() => {
    if (!s) {return;}
    let live = true;
    (async () => {
      // Drawn once per set of options and kept: opening Settings again only reads them back.
      const index = `${await pluginDir()}/images/prev-index.json`;
      try {
        const kept = JSON.parse((await Native.readText(index)) || 'null') as { key: string; items: Previews } | null;
        if (kept && kept.key === key && DESIGNS.every((d) => kept.items[d])) {
          const there = await Promise.all(DESIGNS.map((d) => Native.fileExists(kept.items[d]!.path)));
          if (there.every(Boolean)) {
            if (live) {setP(kept.items);}
            return;
          }
        }
      } catch {}
      await clearImages('prev-').catch(() => {});
      const out: Previews = {};
      const preview = { ...s, size: 'M' as const };
      for (const d of DESIGNS) {
        out[d] = await renderDesign(d, SAMPLE_DATE, preview, 0.8, 'prev-').catch(() => null);
        if (live) {setP({ ...out });}
      }
      if (DESIGNS.every((d) => out[d])) {
        Native.writeText(index, JSON.stringify({ key, items: out })).catch(() => {});
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return p;
}
