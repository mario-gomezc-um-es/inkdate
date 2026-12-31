/**
 * Choosing where the date goes, on the note itself: the panel gives way to the page, with a
 * dashed box the size of the date. The box is drawn and dragged by a native layer
 * (InkDateBoxView), so moving it never makes React redraw. «Done» keeps the spot.
 */
import React, { useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter, Dimensions, PixelRatio, requireNativeComponent, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { t } from '../i18n';
import { placeRect } from '../insert';
import { clearImages, renderDesign } from '../render';
import { currentNote, pageSize } from '../sdk';
import { loadSettings, saveSettings, SIZE_SCALE } from '../settings';
import { Button, EDGE, INK, PAPER } from './common';

const BoxLayer = requireNativeComponent<{ style: ViewStyle; box: number[] }>('InkDateBoxView');

type Props = { onDone: (message?: string) => void };

export default function Placer({ onDone }: Props) {
  const [box, setBox] = useState<number[] | null>(null);
  const [atBottom, setAtBottom] = useState(false);
  const pos = useRef<{ x: number; y: number } | null>(null);
  const page = useRef({ width: 1, height: 1 });
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    let live = true;
    (async () => {
      const note = await currentNote();
      if (!note) {doneRef.current(t.noNote); return;}
      const s = await loadSettings();
      page.current = await pageSize(note.path, note.page);
      const png = await renderDesign(s.style, new Date(), s, SIZE_SCALE[s.size], 'place-');
      const r = placeRect(png.width, png.height, page.current, s.place, s.spot);
      pos.current = { x: r.left, y: r.top };
      if (live) {
        setBox([r.left, r.top, png.width, png.height]);
        setAtBottom(overlapsTop(r.top));
      }
      clearImages('place-').catch(() => {});
    })().catch(() => doneRef.current());
    const sub = DeviceEventEmitter.addListener('InkDateBox', (e: { x: number; y: number }) => {
      pos.current = e;
      setAtBottom(overlapsTop(e.y));
    });
    return () => { live = false; sub.remove(); };
  }, []);

  const done = async () => {
    const p = pos.current;
    if (p) {
      const s = await loadSettings();
      await saveSettings({ ...s, spot: { x: p.x / page.current.width, y: p.y / page.current.height } });
    }
    onDone();
  };

  return (
    <View style={k.root}>
      {box && <BoxLayer style={StyleSheet.absoluteFill as ViewStyle} box={box} />}
      <View style={[k.bar, atBottom ? k.bottom : k.top]} testID="placer-bar">
        <Text style={k.hint}>{t.placeHint}</Text>
        <View style={k.buttons}>
          <Button small label={t.cancel} onPress={() => onDone()} testID="placer-cancel" />
          <View style={k.gap} />
          <Button small primary label={t.done} onPress={done} testID="placer-done" />
        </View>
      </View>
    </View>
  );
}

/** The bar sits at the top unless the box is up there; then it moves to the bottom. */
function overlapsTop(yPx: number): boolean {
  return yPx / (PixelRatio.get() || 1) < 150;
}

const k = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  bar: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    backgroundColor: PAPER, borderWidth: 1, borderColor: EDGE, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10,
    maxWidth: Dimensions.get('window').width - 32,
  },
  top: { top: 24 },
  bottom: { bottom: 24 },
  hint: { fontSize: 15, color: INK, marginRight: 14, flexShrink: 1 },
  buttons: { flexDirection: 'row' },
  gap: { width: 8 },
});
