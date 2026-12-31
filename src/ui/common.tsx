/**
 * Shared bits of the Ink Date panels: e-ink friendly, black on white, no animation.
 * Same quiet look as Inkdex and InkShapes: hairlines, gray segmented tracks, one black button.
 */
import React from 'react';
import { Image, PixelRatio, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Png } from '../render';

export const INK = '#000000';
export const GRAY = '#6b6b6b';
export const LIGHT = '#c9c9c9';
export const PAPER = '#ffffff';
export const RULE = '#dcdcdc';
export const TRACK = '#ececec';
export const EDGE = '#6b6b6b'; // outline of the floating cards

type Opt<K extends string> = { key: K; label: string };

export function Seg<K extends string>(p: { options: Opt<K>[]; value: K; onChange: (k: K) => void; testID?: string }) {
  return (
    <View style={c.seg} testID={p.testID}>
      {p.options.map((o) => {
        const on = o.key === p.value;
        return (
          <Pressable
            key={o.key}
            testID={`${p.testID ?? 'seg'}-${o.key}`}
            onPress={() => p.onChange(o.key)}
            style={[c.segItem, on && c.segOn]}>
            <Text style={[c.segText, on && c.segTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Row(p: { label: string; children: React.ReactNode }) {
  return (
    <View style={c.row}>
      <Text style={c.rowLabel}>{p.label}</Text>
      <View style={c.rowBody}>{p.children}</View>
    </View>
  );
}

export function Button(p: { label: string; onPress: () => void; primary?: boolean; small?: boolean; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      testID={p.testID}
      disabled={p.disabled}
      onPress={p.onPress}
      style={[c.btn, p.primary && c.btnPrimary, p.small && c.btnSmall, p.disabled && c.btnDisabled]}>
      <Text style={[c.btnText, p.primary && c.btnTextPrimary, p.small && c.btnTextSmall]}>{p.label}</Text>
    </Pressable>
  );
}

/** A PNG made by the native renderer, shrunk to fit a box (dp). */
export function PngView(p: { png: Png | null | undefined; maxW: number; maxH: number }) {
  if (!p.png) {return <View style={{ width: p.maxW, height: p.maxH }} />;}
  const ratio = PixelRatio.get() || 1;
  const w = p.png.width / ratio;
  const h = p.png.height / ratio;
  const f = Math.min(1, p.maxW / w, p.maxH / h);
  return (
    <Image
      source={{ uri: 'file://' + p.png.path }}
      style={{ width: Math.max(1, w * f), height: Math.max(1, h * f) }}
      resizeMode="contain"
      fadeDuration={0}
    />
  );
}

export const c = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: TRACK, borderRadius: 7, padding: 3, alignSelf: 'flex-start' },
  segItem: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: 5, borderWidth: 1, borderColor: 'transparent' },
  segOn: { backgroundColor: PAPER, borderColor: LIGHT },
  segText: { fontSize: 15, color: '#4a4a4a' },
  segTextOn: { color: INK, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#efefef' },
  rowLabel: { width: 190, fontSize: 16, color: GRAY },
  rowBody: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  btn: { borderRadius: 6, paddingHorizontal: 16, paddingVertical: 9, alignItems: 'center', backgroundColor: TRACK },
  btnPrimary: { backgroundColor: INK },
  btnSmall: { paddingHorizontal: 12, paddingVertical: 7 },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontSize: 16, color: INK },
  btnTextPrimary: { color: PAPER, fontWeight: '600' },
  btnTextSmall: { fontSize: 14 },
});
