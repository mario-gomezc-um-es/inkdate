/** Settings: chosen once. Every change is saved at once. */
import React, { useEffect, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { copySlot, DESIGNS, loadState, saveSettings, SHARED, SIZES, chooseSlot, type Design, type Settings as S, type Slot } from '../settings';
import { Button, GRAY, INK, PAPER, PngView, RULE, Row, Seg, TRACK } from './common';
import { usePreviews } from './previews';
import { Native } from '../native';
import { pluginDir } from '../sdk';


type Props = { message?: string; onClose: () => void; onInsert: () => void; onPickPlace: () => void };

export const STYLE_NAMES: Record<Design, string> = {
  classic: 'Classic', theorem: 'Theorem', smallcaps: 'Small caps', framed: 'Framed', margin: 'Margin note', title: 'Title', section: 'Section', roman: 'Roman',
  minimal: 'Minimal', journal: 'Journal', block: 'Block', leaf: 'Leaf', stamp: 'Stamp', mono: 'Typewriter', heading: 'Heading',
};


/**
 * Sizes that make the whole panel fit on the screen without scrolling, on a Manta or a Nomad:
 * the style tiles take whatever height the option rows leave.
 */
export function fitLayout(W: number, H: number, banner: boolean) {
  const pad = W < 900 ? 18 : 28;
  const label = W < 900 ? 150 : 190;
  const tileW = Math.floor((W - 2 * pad - 30) / 3);
  const fixed = 60 + 38 + 9 * 46 + 68 + 16 + (banner ? 56 : 0);
  const tileH = Math.max(58, Math.min(112, Math.floor((H - fixed) / 5) - 10));
  return { pad, label, tileW, tileH, imgW: tileW - 18, imgH: tileH - 34 };
}

export default function Settings({ message, onClose, onInsert, onPickPlace }: Props) {
  const { width: W, height: H } = Dimensions.get('window');
  const L = fitLayout(W, H, !!message);
  const [s, setS] = useState<S | null>(null);
  const [slot, setSlot] = useState<Slot>(1);
  const [inNote, setInNote] = useState(false);
  const [copying, setCopying] = useState(false);
  const [note, setNote] = useState('');
  const show = (st: { slot: Slot; settings: S; inNote: boolean }) => { setSlot(st.slot); setS(st.settings); setInNote(st.inNote); };
  useEffect(() => {
    loadState().then(show);
    // Handwriting was removed in 1.3: drop what version 1.1–1.2 kept in the plugin folder.
    pluginDir().then((d) => Native.clearFiles(d, 'inkdate-handwriting')).catch(() => {});
  }, []);
  const previews = usePreviews(s);

  if (!s) {return <View style={k.root} />;}

  const set = (patch: Partial<S>) => {
    const next = { ...s, ...patch };
    setS(next);
    setNote('');
    saveSettings(next);
  };
  const slotName = (n: Slot) => (n === 0 ? t.thisNote : String(n));
  const slots: Slot[] = inNote ? [...SHARED, 0] : SHARED;
  const pick = (n: Slot) => { setNote(''); chooseSlot(n).then(show); };
  const copyTo = (n: Slot) => {
    setCopying(false);
    copySlot(slot, n).then(() => loadState()).then((st) => { show(st); setNote(t.copied(slotName(n))); });
  };

  return (
    <View style={k.root}>
      <View style={k.top}>
        <Text style={k.h1}>{t.title}</Text>
        <Pressable onPress={onClose} hitSlop={12} testID="settings-close"><Text style={k.x}>✕</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={[k.body, { paddingHorizontal: L.pad }]}>
        {message ? <Text style={k.banner} testID="settings-message">{message}</Text> : null}

        <Row label={t.style}>
          {copying ? (
            <>
              <Text style={k.copyLabel}>{t.copyFrom(slotName(slot))}</Text>
              <Seg testID="copy" value={'' as string} onChange={(v) => copyTo(Number(v) as Slot)}
                options={slots.filter((n) => n !== slot).map((n) => ({ key: String(n), label: slotName(n) }))} />
              <View style={k.gap} />
              <Button small label={t.cancel} onPress={() => setCopying(false)} testID="copy-cancel" />
            </>
          ) : (
            <>
              <Seg testID="slot" value={String(slot)} onChange={(v) => pick(Number(v) as Slot)}
                options={slots.map((n) => ({ key: String(n), label: slotName(n) }))} />
              <View style={k.gap} />
              <Button small label={t.copy} onPress={() => { setNote(''); setCopying(true); }} testID="copy-start" />
              {note ? <Text style={k.placeNote} testID="copy-done">{note}</Text> : null}
            </>
          )}
        </Row>

        <Text style={k.h2}>{t.design}</Text>
        <View style={k.tiles}>
          {DESIGNS.map((st) => (
            <Pressable key={st} testID={`style-${st}`} onPress={() => set({ style: st })} style={[k.tile, { width: L.tileW, height: L.tileH }, s.style === st && k.tileOn]}>
              <View style={[k.tileImg, { height: L.imgH }]}>
                <PngView png={previews[st]} maxW={L.imgW} maxH={L.imgH} />
              </View>
              <Text style={[k.tileName, s.style === st && k.tileNameOn]}>{STYLE_NAMES[st]}</Text>
            </Pressable>
          ))}
        </View>

        <Row label={t.dateButton}>
          <Seg testID="ask" value={s.ask ? 'ask' : 'always'} onChange={(v) => set({ ask: v === 'ask' })}
            options={[{ key: 'always', label: t.always }, { key: 'ask', label: t.ask }]} />
        </Row>
        <Row label={t.weekday}>
          <Seg testID="weekday" value={s.weekday ? 'on' : 'off'} onChange={(v) => set({ weekday: v === 'on' })}
            options={[{ key: 'on', label: t.show }, { key: 'off', label: t.hide }]} />
        </Row>
        <Row label={t.order}>
          <Seg testID="order" value={s.order} onChange={(order) => set({ order })}
            options={[{ key: 'dmy', label: '4 Jan 2005' }, { key: 'mdy', label: 'Jan 4, 2005' }, { key: 'ymd', label: '2005-01-04' }]} />
        </Row>
        <Row label={t.month}>
          <Seg testID="month" value={s.monthNumber ? 'number' : 'name'} onChange={(v) => set({ monthNumber: v === 'number' })}
            options={[{ key: 'name', label: 'January' }, { key: 'number', label: '01' }]} />
        </Row>
        <Row label={t.numbers}>
          <Seg testID="sep" value={s.sep} onChange={(sep) => set({ sep })}
            options={[{ key: '/', label: '/' }, { key: '-', label: '-' }, { key: '.', label: '.' }]} />
          <View style={k.gap} />
          <Seg testID="year" value={s.shortYear ? 'short' : 'long'} onChange={(v) => set({ shortYear: v === 'short' })}
            options={[{ key: 'long', label: '2005' }, { key: 'short', label: '05' }]} />
          <View style={k.gap} />
          <Seg testID="zero" value={s.zero ? 'zero' : 'plain'} onChange={(v) => set({ zero: v === 'zero' })}
            options={[{ key: 'zero', label: '04' }, { key: 'plain', label: '4' }]} />
        </Row>
        <Row label={t.size}>
          <Seg testID="size" value={s.size} onChange={(size) => set({ size })}
            options={SIZES.map((z) => ({ key: z, label: z }))} />
        </Row>
        <Row label={t.place}>
          <Button small label={t.pickOnPage} onPress={onPickPlace} testID="place-pick" />
          <Text style={k.placeNote}>{s.spot ? t.placeCustom : t.placeDefault}</Text>
        </Row>
        <Row label={t.select}>
          <Seg testID="select" value={s.select ? 'on' : 'off'} onChange={(v) => set({ select: v === 'on' })}
            options={[{ key: 'on', label: t.on }, { key: 'off', label: t.off }]} />
        </Row>

      </ScrollView>
      <View style={[k.bottom, { paddingHorizontal: L.pad }]}>
        <View style={k.grow}>
          <Button primary label={t.insertToday} onPress={onInsert} testID="settings-insert" />
        </View>
      </View>
    </View>
  );
}

const k = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER },
  top: { height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: RULE },
  h1: { fontSize: 24, fontWeight: '700', color: INK },
  x: { fontSize: 22, color: INK, paddingHorizontal: 6 },
  body: { paddingBottom: 8 },
  banner: { marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: TRACK, borderRadius: 6, fontSize: 15, color: INK },
  h2: { fontSize: 12.5, letterSpacing: 1.2, textTransform: 'uppercase', color: GRAY, marginTop: 14, marginBottom: 6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, marginBottom: 6 },
  tile: { margin: 5, padding: 8, borderWidth: 1, borderColor: RULE, borderRadius: 6, justifyContent: 'space-between' },
  tileOn: { borderColor: INK, borderWidth: 2, padding: 7 },
  tileImg: { justifyContent: 'center', alignItems: 'flex-start' },
  tileName: { fontSize: 13, color: GRAY, marginTop: 4 },
  tileNameOn: { color: INK, fontWeight: '600' },
  gap: { width: 10 },
  placeNote: { fontSize: 15, color: GRAY, marginLeft: 12 },
  copyLabel: { fontSize: 15, color: INK, marginRight: 10 },
  help: { fontSize: 14, color: INK, lineHeight: 20, marginBottom: 8 },
  bottom: { height: 68, borderTopWidth: 1, borderTopColor: RULE, flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
