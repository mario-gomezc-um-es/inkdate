/** «Ask each time»: a small list of styles in the corner; tap one to insert it. */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { DESIGNS, loadSettings, type Design, type Settings } from '../settings';
import { EDGE, INK, PAPER, PngView, RULE } from './common';
import { usePreviews } from './previews';

type Props = { onPick: (design: Design) => void; onClose: () => void };

export default function Chooser({ onPick, onClose }: Props) {
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => { loadSettings().then(setS); }, []);
  const previews = usePreviews(s);
  return (
    <View style={k.root} onStartShouldSetResponder={() => true} onResponderGrant={onClose} testID="chooser-backdrop">
      <View style={k.card} onStartShouldSetResponder={() => true}>
        <ScrollView style={k.list}>
          {DESIGNS.map((st) => (
            <Pressable key={st} testID={`pick-${st}`} onPress={() => onPick(st)} style={[k.item, st === s?.style && k.itemOn]}>
              <PngView png={previews[st]} maxW={250} maxH={70} />
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const k = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  card: { position: 'absolute', top: 104, right: 18, width: 290, maxHeight: 640, backgroundColor: PAPER, borderWidth: 1, borderColor: EDGE, borderRadius: 8, padding: 8 },
  list: { flexGrow: 0 },
  item: { paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: RULE, borderRadius: 6, marginBottom: 6, alignItems: 'flex-start', minHeight: 48, justifyContent: 'center' },
  itemOn: { borderColor: INK, borderWidth: 2, paddingVertical: 7, paddingHorizontal: 9 },
});
