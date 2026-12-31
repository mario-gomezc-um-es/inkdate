/**
 * The mini calendar: a small card in the top-right corner over a transparent panel.
 * Any touch outside the card (pen or finger) closes it, so you can go straight back to writing.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PluginCommAPI } from 'sn-plugin-lib';
import { buildModel, mergeHits, mIndex, monthCells, pageCreationHits, reconcileNote, startMonth, type CalendarModel } from '../calendar';
import { iso, MONTHS } from '../dates';
import { t } from '../i18n';
import { currentNote } from '../sdk';
import { EDGE, GRAY, INK, LIGHT, PAPER, RULE } from './common';

type Props = { onClose: () => void; onSettings: () => void; onInsert: () => void };

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const CELL = 34;

export default function Calendar({ onClose, onSettings, onInsert }: Props) {
  const [state, setState] = useState<'loading' | 'no-note' | 'empty' | 'ready'>('loading');
  const [model, setModel] = useState<CalendarModel | null>(null);
  const [month, setMonth] = useState(0); // month index y*12+m-1
  const [year, setYear] = useState(0);

  // While the note is being read (and maybe reloaded once), a tap outside is held until it is
  // done, so the note is never reloaded under the pen. Never held more than 3 s.
  const reading = useRef(true);
  const closeAsked = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const close = () => {
    if (reading.current) {closeAsked.current = true; return;}
    onClose();
  };

  useEffect(() => {
    let live = true;
    const done = () => {
      if (!reading.current) {return;}
      reading.current = false;
      if (live && closeAsked.current) {closeRef.current();}
    };
    const cap = setTimeout(done, 3000);
    (async () => {
      const note = await currentNote().catch(() => null);
      if (!note) {live && setState('no-note'); return;}
      // New dates get their keyword and erased ones lose it before the calendar shows.
      const placed = await reconcileNote(note.path, true).catch(() => []);
      // Read after the note is saved: every page counts on the day it was created.
      const hits = mergeHits(await pageCreationHits(note.path).catch(() => []), placed);
      const m = buildModel(hits);
      if (!live) {return;}
      if (!m) {setState('empty'); return;}
      const start = startMonth(hits, note.page);
      setModel(m);
      setMonth(start);
      setYear(Math.floor(start / 12));
      setState('ready');
    })().finally(() => { clearTimeout(cap); done(); });
    return () => { live = false; clearTimeout(cap); };
  }, []);

  const go = async (page: number | undefined) => {
    if (page == null) {return;}
    try { await PluginCommAPI.jumpToPage(page); } catch {}
    onClose();
  };

  let body: React.ReactNode = null;
  if (state === 'loading') {
    body = <Text style={s.note}>{t.loading}</Text>;
  } else if (state === 'no-note') {
    body = <Text style={s.note}>{t.noNote}</Text>;
  } else if (state === 'empty') {
    body = <Text style={s.note}>{t.noDates}</Text>;
  } else if (model && !model.yearMode) {
    const y = Math.floor(month / 12);
    const m = (month % 12) + 1;
    const today = iso(new Date());
    body = (
      <>
        <Header
          title={`${MONTHS[m - 1]} ${y}`}
          canPrev={prevWithDates(model, month) != null}
          canNext={nextWithDates(model, month) != null}
          onPrev={() => setMonth(prevWithDates(model, month) ?? month)}
          onNext={() => setMonth(nextWithDates(model, month) ?? month)}
        />
        <View style={s.grid}>
          {DAYS.map((d, i) => <Text key={'h' + i} style={[s.cell, s.dow]}>{d}</Text>)}
          {monthCells(y, m).map((d, i) => {
            if (d == null) {return <View key={i} style={s.cell} />;}
            const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const page = model.byDay.get(key);
            const isToday = key === today;
            return (
              <Pressable key={i} testID={`day-${key}`} disabled={page == null} onPress={() => go(page)} style={s.cell}>
                <View style={[s.dot, page != null && s.dotOn, isToday && page == null && s.dotToday]}>
                  <Text style={[s.num, page != null ? s.numOn : s.numOff]}>{d}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </>
    );
  } else if (model) {
    const yi = model.years.indexOf(year);
    body = (
      <>
        <Header
          title={String(year)}
          canPrev={yi > 0}
          canNext={yi >= 0 && yi < model.years.length - 1}
          onPrev={() => yi > 0 && setYear(model.years[yi - 1])}
          onNext={() => yi < model.years.length - 1 && setYear(model.years[yi + 1])}
        />
        <View style={s.months}>
          {MONTHS.map((name, i) => {
            const page = model.byMonth.get(mIndex(year, i + 1));
            return (
              <Pressable key={name} testID={`month-${year}-${i + 1}`} disabled={page == null} onPress={() => go(page)} style={[s.month, page != null && s.monthOn]}>
                <Text style={[s.monthText, page != null ? s.numOn : s.numOff]}>{name.slice(0, 3)}</Text>
              </Pressable>
            );
          })}
        </View>
      </>
    );
  }

  return (
    <View style={s.root} onStartShouldSetResponder={() => true} onResponderGrant={close} testID="calendar-backdrop">
      <View style={s.card} onStartShouldSetResponder={() => true}>
        {body}
        <View style={s.footer}>
          <Pressable onPress={onInsert} testID="cal-insert" hitSlop={6}><Text style={s.link}>+ {t.insertToday}</Text></Pressable>
          <Pressable onPress={onSettings} testID="cal-settings" hitSlop={6}><Text style={s.link}>{t.settings}</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

function prevWithDates(m: CalendarModel, cur: number): number | null {
  for (let i = cur - 1; i >= m.minM; i--) {if (m.byMonth.has(i)) {return i;}}
  return null;
}
function nextWithDates(m: CalendarModel, cur: number): number | null {
  for (let i = cur + 1; i <= m.maxM; i++) {if (m.byMonth.has(i)) {return i;}}
  return null;
}

function Header(p: { title: string; canPrev: boolean; canNext: boolean; onPrev: () => void; onNext: () => void }) {
  return (
    <View style={s.header}>
      <Pressable testID="cal-prev" disabled={!p.canPrev} onPress={p.onPrev} hitSlop={8} style={s.arrow}>
        <Text style={[s.arrowText, !p.canPrev && s.arrowOff]}>‹</Text>
      </Pressable>
      <Text style={s.title}>{p.title}</Text>
      <Pressable testID="cal-next" disabled={!p.canNext} onPress={p.onNext} hitSlop={8} style={s.arrow}>
        <Text style={[s.arrowText, !p.canNext && s.arrowOff]}>›</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  card: {
    position: 'absolute', top: 104, right: 18, width: CELL * 7 + 24,
    backgroundColor: PAPER, borderWidth: 1, borderColor: EDGE, borderRadius: 8, padding: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  arrow: { width: 30, alignItems: 'center' },
  arrowText: { fontSize: 26, color: INK, lineHeight: 28 },
  arrowOff: { color: LIGHT },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600', color: INK },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  dow: { fontSize: 12, color: GRAY, textAlign: 'center', textAlignVertical: 'center' },
  dot: { width: CELL - 6, height: CELL - 6, borderRadius: (CELL - 6) / 2, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: INK },
  dotToday: { borderWidth: 1.5, borderColor: INK },
  num: { fontSize: 14 },
  numOn: { color: PAPER, fontWeight: '700' },
  numOff: { color: GRAY },
  months: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  month: { width: (CELL * 7) / 4 - 4, height: 36, marginVertical: 3, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  monthOn: { backgroundColor: INK },
  monthText: { fontSize: 14 },
  note: { fontSize: 14, color: INK, paddingVertical: 10, textAlign: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: RULE, marginTop: 8, paddingTop: 8 },
  link: { fontSize: 14, color: INK, textDecorationLine: 'underline' },
});
