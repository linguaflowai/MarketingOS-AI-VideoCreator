import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  buildCustomPalette,
  CUSTOM_PRESETS,
  isValidHex,
  textOnColor,
  useColors,
  useThemeMode,
  type CustomTheme,
  type Palette,
} from '../theme/ThemeContext';

type Props = {
  visible: boolean;
  onClose: () => void;
  // Texte aus t() (src/i18n/translations) plus themeSave und themeCancel (aus t('save') und t('cancel')).
  L: Record<string, string>;
  baseDark: string;
  baseLight: string;
};

type ColorField = 'background' | 'card' | 'accent';

// Farbpalette zum Antippen (7 pro Reihe): Hintergründe, Flächen, Hauptfarben.
const SWATCHES = [
  '#050914', '#0a0716', '#17110d', '#04121a', '#0b0d14', '#061410', '#000000',
  '#f2f5fa', '#fff1f2', '#ffffff', '#0b1426', '#150f2a', '#241b15', '#0a2230',
  '#10d9a5', '#12c294', '#a78bfa', '#f59e0b', '#38bdf8', '#e11d48', '#ec4899',
  '#6366f1', '#22d3ee', '#fbbf24', '#6ee7b7', '#ef4444', '#3b82f6', '#a855f7',
];

const cleanHex = (raw: string): string => '#' + raw.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);

const samePreset = (a: CustomTheme, b: CustomTheme): boolean =>
  a.isDarkBase === b.isDarkBase &&
  a.background.toLowerCase() === b.background.toLowerCase() &&
  a.card.toLowerCase() === b.card.toLowerCase() &&
  a.accent.toLowerCase() === b.accent.toLowerCase();

export function ThemeEditorModal({ visible, onClose, L, baseDark, baseLight }: Props) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { custom, setCustom } = useThemeMode();
  const [draft, setDraft] = useState<CustomTheme>(custom);

  useEffect(() => {
    if (visible) setDraft(custom);
  }, [visible, custom]);

  const valid = isValidHex(draft.background) && isValidHex(draft.card) && isValidHex(draft.accent);

  // Vorschau: ungültige Eingaben fallen auf den zuletzt gespeicherten Wert zurück.
  const preview: Palette = useMemo(
    () =>
      buildCustomPalette({
        isDarkBase: draft.isDarkBase,
        background: isValidHex(draft.background) ? draft.background : custom.background,
        card: isValidHex(draft.card) ? draft.card : custom.card,
        accent: isValidHex(draft.accent) ? draft.accent : custom.accent,
      }),
    [draft, custom]
  );

  const fields: { key: ColorField; label: string }[] = [
    { key: 'background', label: L.themeColorBg },
    { key: 'card', label: L.themeColorCard },
    { key: 'accent', label: L.themeColorAccent },
  ];

  const save = () => {
    if (!valid) return;
    setCustom(draft);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
            <View style={styles.header}>
              <Text style={styles.title}>{L.themeEditTitle}</Text>
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text style={styles.groupTitle}>{L.themePreview}</Text>
              <View style={[styles.previewBox, { backgroundColor: preview.background }]}>
                <View
                  style={[
                    styles.previewCard,
                    { backgroundColor: preview.card, borderColor: preview.cardBorder },
                  ]}
                >
                  <Text style={[styles.previewTitle, { color: preview.text }]}>{L.themeEditTitle}</Text>
                  <Text style={[styles.previewMuted, { color: preview.textMuted }]}>
                    {L.themePreview}
                  </Text>
                  <View
                    style={[
                      styles.previewChip,
                      { backgroundColor: preview.accentSoft, borderColor: preview.accent },
                    ]}
                  >
                    <Text style={{ color: preview.accentText, fontWeight: '600' }}>{L.themeCustom}</Text>
                  </View>
                  <View style={[styles.previewBar, { backgroundColor: preview.accent }]} />
                </View>
              </View>

              <Text style={styles.groupTitle}>{L.themePresets}</Text>
              <View style={styles.presetRow}>
                {CUSTOM_PRESETS.map((preset, i) => {
                  const selected = samePreset(draft, preset);
                  return (
                    <Pressable
                      key={i}
                      onPress={() => setDraft(preset)}
                      style={[
                        styles.preset,
                        { backgroundColor: preset.background },
                        selected && styles.presetSelected,
                      ]}
                    >
                      <View style={[styles.presetCard, { backgroundColor: preset.card }]}>
                        <View style={[styles.presetDot, { backgroundColor: preset.accent }]} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.groupTitle}>{L.themeBase}</Text>
              <View style={styles.baseRow}>
                {[true, false].map((isDarkBase) => {
                  const active = draft.isDarkBase === isDarkBase;
                  return (
                    <Pressable
                      key={String(isDarkBase)}
                      onPress={() => setDraft((d) => ({ ...d, isDarkBase }))}
                      style={[styles.baseBtn, active && styles.baseBtnActive]}
                    >
                      <Text style={[styles.baseText, active && styles.baseTextActive]}>
                        {isDarkBase ? baseDark : baseLight}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {fields.map(({ key, label }) => {
                const ok = isValidHex(draft[key]);
                return (
                  <View key={key} style={styles.field}>
                    <Text style={styles.fieldLabel}>{label}</Text>
                    <View style={styles.fieldRow}>
                      <View
                        style={[styles.swatch, { backgroundColor: ok ? draft[key] : 'transparent' }]}
                      />
                      <TextInput
                        value={draft[key]}
                        onChangeText={(v) => setDraft((d) => ({ ...d, [key]: cleanHex(v) }))}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={7}
                        placeholder="#rrggbb"
                        placeholderTextColor={colors.textMuted}
                        style={[styles.input, !ok && styles.inputInvalid]}
                      />
                    </View>
                    <View style={styles.swatchGrid}>
                      {SWATCHES.map((hex) => {
                        const selected = draft[key].toLowerCase() === hex;
                        return (
                          <Pressable
                            key={hex}
                            onPress={() => setDraft((d) => ({ ...d, [key]: hex }))}
                            style={[
                              styles.swatchItem,
                              { backgroundColor: hex },
                              selected && styles.swatchSelected,
                            ]}
                          />
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.footer}>
              <Pressable onPress={onClose} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>{L.themeCancel}</Text>
              </Pressable>
              <Pressable
                onPress={save}
                disabled={!valid}
                style={[styles.saveBtn, !valid && styles.saveBtnOff]}
              >
                <Text style={[styles.saveText, { color: textOnColor(colors.accent) }]}>
                  {L.themeSave}
                </Text>
              </Pressable>
            </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: {
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.cardBorder,
    },
    title: { fontSize: 20, fontWeight: '700', color: colors.text },
    content: { padding: 16, gap: 12, paddingBottom: 32 },
    groupTitle: { fontSize: 14, fontWeight: '700', color: colors.textMuted, marginTop: 4 },
    previewBox: {
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    previewCard: { padding: 14, gap: 8, borderRadius: 14, borderWidth: 1 },
    previewTitle: { fontSize: 16, fontWeight: '700' },
    previewMuted: { fontSize: 13 },
    previewChip: {
      alignSelf: 'flex-start',
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 999,
      borderWidth: 1,
    },
    previewBar: { height: 8, width: 90, borderRadius: 4 },
    presetRow: { flexDirection: 'row', gap: 10 },
    preset: {
      flex: 1,
      height: 54,
      borderRadius: 14,
      borderWidth: 2,
      borderColor: colors.cardBorder,
      justifyContent: 'center',
      padding: 8,
    },
    presetSelected: { borderColor: colors.accent },
    presetCard: { flex: 1, borderRadius: 8, justifyContent: 'center', paddingHorizontal: 8 },
    presetDot: { width: 14, height: 14, borderRadius: 7 },
    baseRow: { flexDirection: 'row', gap: 8 },
    baseBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    baseBtnActive: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
    baseText: { fontSize: 14, color: colors.textMuted },
    baseTextActive: { color: colors.accentText, fontWeight: '600' },
    field: {
      padding: 14,
      gap: 10,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
    },
    fieldLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
    fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    swatch: {
      width: 40,
      height: 40,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    swatchItem: {
      width: 34,
      height: 34,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    swatchSelected: { borderWidth: 3, borderColor: colors.text },
    input: {
      flex: 1,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.background,
      color: colors.text,
      fontSize: 16,
    },
    inputInvalid: { borderColor: colors.dangerText },
    footer: {
      flexDirection: 'row',
      gap: 12,
      padding: 16,
      borderTopWidth: 1,
      borderTopColor: colors.cardBorder,
      backgroundColor: colors.background,
    },
    cancelBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    cancelText: { color: colors.text, fontSize: 16, fontWeight: '600' },
    saveBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 14,
      borderRadius: 14,
      backgroundColor: colors.accent,
    },
    saveBtnOff: { opacity: 0.4 },
    saveText: { fontSize: 16, fontWeight: '800' },
  });
