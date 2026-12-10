import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GENERATED_LICENSE_TEXTS, GENERATED_LICENSES } from '../legal/generatedLicenses';
import { GENERATED_NATIVE_LICENSES } from '../legal/generatedNativeLicenses';
import {
  CPP_LICENSES,
  MAIN_LICENSES,
  NATIVE_FALLBACK,
  textForKind,
  type LicenseEntry,
} from '../legal/openSourceLicenses';
import { useColors, type Palette } from '../theme/ThemeContext';

type Props = {
  visible: boolean;
  onClose: () => void;
  // Texte aus t() (licensesTitle, licensesClose).
  L: Record<string, string>;
};

type Row = {
  id: string;
  name: string;
  license: string;
  copyright: string;
  url: string;
  text: string;
};

const toRow =
  (prefix: string) =>
  (e: LicenseEntry): Row => ({
    id: `${prefix}-${e.name}`,
    name: e.name,
    license: e.license,
    copyright: e.copyright,
    url: e.url,
    text: e.text,
  });

// Hauptkomponenten zuerst, danach Android-Bibliotheken, danach alle JavaScript-Pakete des Builds.
const buildRows = (): Row[] => {
  const main: Row[] = [...MAIN_LICENSES, ...CPP_LICENSES].map(toRow('main'));
  // Android-Bibliotheken: aus dem Build erfasst, sonst die handgepflegte Liste.
  const native: Row[] =
    GENERATED_NATIVE_LICENSES.length > 0
      ? GENERATED_NATIVE_LICENSES.map((g) => ({
          id: `native-${g.n}`,
          name: `${g.n} ${g.v}`,
          license: g.l,
          copyright: g.c,
          url: g.u,
          text: textForKind(g.k, g.c, g.l, g.u),
        }))
      : NATIVE_FALLBACK.map(toRow('fallback'));
  const generated: Row[] = GENERATED_LICENSES.map((g, i) => ({
    id: `pkg-${i}-${g.n}`,
    name: g.v ? `${g.n} ${g.v}` : g.n,
    license: g.l,
    copyright: g.c,
    url: g.u,
    text: GENERATED_LICENSE_TEXTS[g.t] ?? '',
  }));
  return [...main, ...native, ...generated];
};

export function LicensesModal({ visible, onClose, L }: Props) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const rows = useMemo(buildRows, []);

  const toggle = (id: string) => setOpen((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <View style={styles.header}>
            <Text style={styles.title}>{L.licensesTitle}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={styles.close}>{L.licensesClose}</Text>
            </Pressable>
          </View>
          <FlatList
            data={rows}
            keyExtractor={(r) => r.id}
            initialNumToRender={12}
            windowSize={7}
            contentContainerStyle={styles.content}
            renderItem={({ item }) => {
              const expanded = Boolean(open[item.id]);
              return (
                <Pressable onPress={() => toggle(item.id)} style={styles.card}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.license}>{item.license}</Text>
                  {item.copyright ? <Text style={styles.meta}>{item.copyright}</Text> : null}
                  {item.url ? <Text style={styles.url}>{item.url}</Text> : null}
                  {expanded ? (
                    <Text style={styles.licenseText} selectable>
                      {item.text}
                    </Text>
                  ) : (
                    <Text style={styles.more}>▸</Text>
                  )}
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.cardBorder,
    },
    title: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.text },
    close: { fontSize: 16, fontWeight: '700', color: colors.accentText },
    content: { padding: 16, gap: 10, paddingBottom: 40 },
    card: {
      padding: 14,
      gap: 4,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
    },
    name: { fontSize: 16, fontWeight: '700', color: colors.text },
    license: { fontSize: 13, fontWeight: '600', color: colors.accentText },
    meta: { fontSize: 13, color: colors.textMuted },
    url: { fontSize: 12, color: colors.textMuted },
    licenseText: { fontSize: 11, lineHeight: 16, marginTop: 8, color: colors.textMuted },
    more: { fontSize: 12, marginTop: 4, color: colors.accentText },
  });
