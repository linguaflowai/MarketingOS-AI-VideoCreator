import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useColors } from '../theme/ThemeContext';

const BANNER_DURATION_SECONDS = 4;

export default function VideoProjectOverview({
  project,
  videoData,
  postingText,
  hashtags,
  detectedVideoLanguage,
  saving,
  onBack,
  onContinue,
  onEdit,
  onSave,
}) {
  const C = useColors();
  const styles = createStyles(C);

  const draft = project?.videoDraft || project || {};
  const scenes = Array.isArray(videoData?.scenes)
    ? videoData.scenes
    : [];
  const screenshotCount = Array.isArray(videoData?.screenshotUris)
    ? videoData.screenshotUris.length
    : 0;

  const projectName =
    draft.title ||
    project?.name ||
    'Videoprojekt';

  const durationPerScene =
    Number(videoData?.durationPerScene) || 7;

  const formatLabels = {
    portrait: 'Hochformat 9:16',
    landscape: 'Querformat 16:9',
    feed: 'Feed 4:5',
  };

  const format =
    formatLabels[videoData?.videoFormat] || 'Hochformat 9:16';

  const hasBanner = Boolean(
    videoData?.bannerUri ||
      videoData?.bannerRootUri ||
      draft.bannerUri ||
      draft.bannerRootUri
  );

  const bannerStatus =
    videoData?.bannerName ||
    draft.bannerName ||
    (hasBanner
      ? 'Banner-Ordner ausgewählt (4s Endkarte)'
      : 'Keine Endkarte ausgewählt');

  const estimatedDuration =
    Number(videoData?.totalDuration) ||
    scenes.length * durationPerScene +
      (scenes.length > 0 && hasBanner ? BANNER_DURATION_SECONDS : 0);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backText}>
            Zurück zu den Projekten
          </Text>
        </TouchableOpacity>

        <Text style={styles.heading}>
          Projektübersicht
        </Text>

        <Text style={styles.subtitle}>
          Hier findest du die Inhalte, Einstellungen und
          bisherigen Ergebnisse dieses Videoprojekts.
        </Text>

        <View style={styles.card}>
          <Text style={styles.eyebrow}>
            VIDEOPROJEKT
          </Text>

          <Text style={styles.projectName}>
            {projectName}
          </Text>

          <Text style={styles.projectGoal}>
            {project?.goal ||
              draft.goal ||
              'Noch keine Projektbeschreibung hinterlegt.'}
          </Text>

          <View style={styles.divider} />

          <InfoRow
            label="App oder Produkt"
            value={
              draft.product ||
              draft.productName ||
              'Noch nicht angegeben'
            }
            styles={styles}
          />

          <InfoRow
            label="Zielgruppe"
            value={
              draft.audience ||
              draft.targetAudience ||
              'Noch nicht angegeben'
            }
            styles={styles}
          />

          <InfoRow
            label="Videosprache"
            value={
              detectedVideoLanguage ||
              draft.language ||
              draft.requestedLanguage ||
              'Noch nicht festgelegt'
            }
            styles={styles}
          />

          <InfoRow
            label="Marketingziel"
            value={draft.goal || 'Noch nicht festgelegt'}
            styles={styles}
          />

          <InfoRow
            label="Videostil"
            value={draft.style || 'Noch nicht festgelegt'}
            styles={styles}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Video und Szenen
          </Text>

          <View style={styles.stats}>
            <Stat
              value={String(screenshotCount)}
              label="Screenshots"
              styles={styles}
            />
            <Stat
              value={String(scenes.length)}
              label="Szenen"
              styles={styles}
            />
            <Stat
              value={`${durationPerScene}s`}
              label="Je Szene"
              styles={styles}
            />
          </View>

          <InfoRow
            label="Videoformat"
            value={format}
            styles={styles}
          />

          <InfoRow
            label="Banner-Endkarte"
            value={bannerStatus}
            styles={styles}
          />

          <InfoRow
            label="Gesamtdauer"
            value={
              estimatedDuration > 0
                ? `${estimatedDuration} Sekunden`
                : 'Noch nicht berechnet'
            }
            styles={styles}
          />

          {scenes.length > 0 ? (
            <View style={styles.sceneList}>
              <Text style={styles.label}>
                Szenenübersicht
              </Text>

              {scenes.map((scene, index) => (
                <View
                  key={scene.id || `scene-${index}`}
                  style={styles.sceneItem}
                >
                  <Text style={styles.sceneNumber}>
                    {String(index + 1).padStart(2, '0')}
                  </Text>

                  <View style={styles.sceneContent}>
                    <Text style={styles.sceneTitle}>
                      {scene.title || `Szene ${index + 1}`}
                    </Text>

                    {!!scene.subtitle && (
                      <Text style={styles.sceneSubtitle}>
                        {scene.subtitle}
                      </Text>
                    )}

                    {!!scene.voiceText && (
                      <Text
                        style={styles.sceneVoice}
                        numberOfLines={3}
                      >
                        {scene.voiceText}
                      </Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.emptyText}>
              Für dieses Projekt wurden noch keine Szenen
              erstellt. Öffne den Renderer, um Screenshots
              auszuwählen und die Szenen zu bearbeiten.
            </Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            TikTok-Beitrag
          </Text>

          {postingText ? (
            <View style={styles.postingBlock}>
              <Text style={styles.label}>
                Beitragsbeschreibung
              </Text>
              <Text style={styles.postingText}>
                {postingText}
              </Text>
            </View>
          ) : (
            <Text style={styles.emptyText}>
              Noch keine TikTok-Beschreibung gespeichert.
            </Text>
          )}

          {hashtags ? (
            <View style={styles.postingBlock}>
              <Text style={styles.label}>
                Hashtags
              </Text>
              <Text style={styles.hashtags}>
                {hashtags}
              </Text>
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={onContinue}
        >
          <Text style={styles.primaryButtonText}>
            Video-Renderer öffnen
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={onEdit}
        >
          <Text style={styles.secondaryButtonText}>
            Projektangaben bearbeiten
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.saveButton}
          onPress={onSave}
          disabled={saving}
        >
          <Text style={styles.saveButtonText}>
            {saving ? 'Wird gespeichert ...' : 'Projekt speichern'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
function InfoRow({ label, value, styles }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>
        {label}
      </Text>
      <Text style={styles.infoValue}>
        {value}
      </Text>
    </View>
  );
}

function Stat({ value, label, styles }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>
        {value}
      </Text>
      <Text style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

function createStyles(C) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      padding: 16,
      paddingBottom: 32,
    },
    backButton: {
      alignSelf: 'flex-start',
      paddingVertical: 9,
      paddingHorizontal: 12,
      borderRadius: 9,
      backgroundColor: C.card,
      marginBottom: 16,
    },
    backText: {
      color: C.accentText,
      fontSize: 13,
      fontWeight: '700',
    },
    heading: {
      color: C.text,
      fontSize: 25,
      fontWeight: '800',
    },
    subtitle: {
      color: C.textMuted,
      fontSize: 13,
      lineHeight: 20,
      marginTop: 6,
      marginBottom: 18,
    },
    card: {
      backgroundColor: C.card,
      borderColor: C.cardBorder,
      borderWidth: 1,
      borderRadius: 15,
      padding: 15,
      marginBottom: 13,
    },
    eyebrow: {
      color: C.accent,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.5,
    },
    projectName: {
      color: C.text,
      fontSize: 21,
      fontWeight: '800',
      marginTop: 7,
    },
    projectGoal: {
      color: C.textMuted,
      fontSize: 13,
      lineHeight: 20,
      marginTop: 7,
    },
    divider: {
      height: 1,
      backgroundColor: C.cardBorder,
      marginVertical: 14,
    },
    infoRow: {
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: C.cardBorder,
    },
    infoLabel: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '700',
    },
    infoValue: {
      color: C.text,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 4,
    },
    sectionTitle: {
      color: C.text,
      fontSize: 17,
      fontWeight: '800',
      marginBottom: 13,
    },
    stats: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 12,
    },
    stat: {
      flex: 1,
      backgroundColor: C.background,
      borderWidth: 1,
      borderColor: C.cardBorder,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
    },
    statValue: {
      color: C.accent,
      fontSize: 21,
      fontWeight: '900',
    },
    statLabel: {
      color: C.textMuted,
      fontSize: 10,
      marginTop: 4,
    },
    sceneList: {
      marginTop: 15,
    },
    label: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '700',
      marginBottom: 7,
    },
    sceneItem: {
      flexDirection: 'row',
      paddingVertical: 11,
      borderBottomWidth: 1,
      borderBottomColor: C.cardBorder,
    },
    sceneNumber: {
      color: C.accent,
      fontSize: 13,
      fontWeight: '900',
      width: 32,
      paddingTop: 2,
    },
    sceneContent: {
      flex: 1,
    },
    sceneTitle: {
      color: C.text,
      fontSize: 13,
      fontWeight: '800',
    },
    sceneSubtitle: {
      color: C.textMuted,
      fontSize: 12,
      marginTop: 3,
    },
    sceneVoice: {
      color: C.textMuted,
      fontSize: 11,
      lineHeight: 17,
      marginTop: 5,
    },
    emptyText: {
      color: C.textMuted,
      fontSize: 12,
      lineHeight: 19,
    },
    postingBlock: {
      marginBottom: 12,
    },
    postingText: {
      color: C.text,
      fontSize: 13,
      lineHeight: 20,
    },
    hashtags: {
      color: C.accentText,
      fontSize: 12,
      lineHeight: 19,
    },
    primaryButton: {
      minHeight: 49,
      borderRadius: 11,
      backgroundColor: C.accent,
      padding: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    primaryButtonText: {
      color: C.isDark ? C.background : C.text,
      fontSize: 14,
      fontWeight: '800',
    },
    secondaryButton: {
      minHeight: 47,
      borderWidth: 1,
      borderColor: C.accent,
      backgroundColor: C.accentSoft,
      borderRadius: 11,
      padding: 13,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 10,
    },
    secondaryButtonText: {
      color: C.accentText,
      fontSize: 13,
      fontWeight: '800',
    },
    saveButton: {
      minHeight: 47,
      backgroundColor: C.card,
      borderColor: C.cardBorder,
      borderWidth: 1,
      borderRadius: 11,
      padding: 13,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 10,
    },
    saveButtonText: {
      color: C.text,
      fontSize: 13,
      fontWeight: '800',
    },
  });
}
