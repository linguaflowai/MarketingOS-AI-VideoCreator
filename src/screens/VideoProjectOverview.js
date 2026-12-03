import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useColors } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

const GOAL_KEY_MAP = {
  'App-Downloads': 'goalDownloads',
  'Produkt-Launch': 'goalLaunch',
  'Funktion erklären': 'goalExplain',
  'Reichweite & Community': 'goalReach',
};

const STYLE_KEY_MAP = {
  'Modern & dynamisch': 'styleModern',
  'Klar & informativ': 'styleClear',
  'Emotional & nahbar': 'styleEmotional',
  'Kurz & direkt (TikTok/Reels)': 'styleShort',
};

const FORMAT_KEY_MAP = {
  portrait: 'formatPortraitLabel',
  landscape: 'formatLandscapeLabel',
  feed: 'formatFeedLabel',
};

function formatLanguageLabel(detectedLanguage, fallbackLanguage, missingLabel) {
  if (!detectedLanguage) {
    return fallbackLanguage || missingLabel;
  }

  const parts = [
    detectedLanguage.nativeName,
    detectedLanguage.name &&
    detectedLanguage.name !== detectedLanguage.nativeName
      ? detectedLanguage.name
      : null,
    detectedLanguage.code ? `(${detectedLanguage.code})` : null,
  ].filter(Boolean);

  return parts.join(' ');
}

export default function VideoProjectOverview({
  project,
  onBack,
  onEditDetails,
  onOpenRenderer,
  onSaveProject,
  onGenerateTiktok,
  onShareTiktok,
  tiktokLoading = false,
}) {
  const C = useColors();
  const { t } = useI18n();
  const styles = createStyles(C);

  if (!project) {
    return null;
  }

  const screenshots = Array.isArray(project.screenshotUris)
    ? project.screenshotUris
    : [];
  const screenshotNames = Array.isArray(project.screenshotNames)
    ? project.screenshotNames
    : [];
  const scenes = Array.isArray(project.scenes) ? project.scenes : [];
  const hasBanner = Boolean(project.bannerUri || project.bannerRootUri);
  const durationPerScene = Number(project.durationPerScene || 7);
  const totalDuration =
    screenshots.length * durationPerScene + (hasBanner ? 4 : 0);

  const formatKey = FORMAT_KEY_MAP[project.videoFormat || 'portrait'];
  const goalKey = GOAL_KEY_MAP[project.goal];
  const styleKey = STYLE_KEY_MAP[project.style];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        {typeof onBack === 'function' && (
          <Pressable onPress={onBack} style={styles.backButton}>
            <Text style={styles.backText}>{t('overviewBackBtn')}</Text>
          </Pressable>
        )}

        <Text style={styles.eyebrow}>{t('overviewHeading').toUpperCase()}</Text>
        <Text style={styles.title}>{project.title || t('studioHeading')}</Text>
        <Text style={styles.subtitle}>
          {project.product || t('projectGoalEmpty')}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('overviewParamsTitle')}</Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{t('studioLangLabel')}</Text>
          <Text style={styles.metaValue}>
            {formatLanguageLabel(
              project.detectedLanguage,
              project.language,
              t('aiMissingBadge')
            )}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{t('step3Title')}</Text>
          <Text style={styles.metaValue}>
            {formatKey ? t(formatKey) : project.videoFormat || '9:16'}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{t('step4Title')}</Text>
          <Text style={styles.metaValue}>
            {durationPerScene} s · {totalDuration} s
          </Text>
        </View>

        {project.audience ? (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('studioAudienceLabel')}</Text>
            <Text style={styles.metaValue}>{project.audience}</Text>
          </View>
        ) : null}

        {project.goal ? (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('studioGoalLabel')}</Text>
            <Text style={styles.metaValue}>
              {goalKey ? t(goalKey) : project.goal}
            </Text>
          </View>
        ) : null}

        {project.style ? (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('studioStyleLabel')}</Text>
            <Text style={styles.metaValue}>
              {styleKey ? t(styleKey) : project.style}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {t('overviewScreenshotsTitle')} ({screenshots.length})
        </Text>

        {screenshots.length === 0 ? (
          <Text style={styles.emptyText}>
            {t('overviewNoScreenshots')}
          </Text>
        ) : (
          screenshots.map((uri, index) => {
            const scene = scenes[index] || {};
            const fileName =
              screenshotNames[index] || `${t('sceneHeading')} ${index + 1}`;

            return (
              <View
                key={`${uri}-${index}`}
                style={styles.sceneItem}
              >
                <View style={styles.sceneHeader}>
                  <Image
                    source={{ uri }}
                    style={styles.thumbnail}
                  />
                  <View style={styles.sceneMeta}>
                    <Text style={styles.sceneIndex}>
                      {t('sceneHeading')} {index + 1} · {durationPerScene} s
                    </Text>
                    <Text
                      style={styles.fileName}
                      numberOfLines={1}
                    >
                      {fileName}
                    </Text>
                    {scene.title ? (
                      <Text style={styles.sceneTitle}>
                        {scene.title}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {scene.subtitle ? (
                  <Text style={styles.sceneSubtitle}>
                    {scene.subtitle}
                  </Text>
                ) : null}

                {scene.voiceText ? (
                  <View style={styles.voiceBox}>
                    <Text style={styles.voiceLabel}>
                      {t('sceneVoiceLabel')}
                    </Text>
                    <Text style={styles.voiceText}>
                      {scene.voiceText}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('overviewBannerTitle')}</Text>
        <Text style={styles.metaValue}>
          {project.bannerName ||
            (project.bannerRootUri
              ? t('bannerFolderSelected')
              : t('overviewNoBanner'))}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('tiktokFooterTitle')}</Text>
        <Text style={styles.emptyText}>
          {t('tiktokFooterDesc')}
        </Text>

        {project.tiktokDescription ? (
          <View style={styles.tiktokBox}>
            <Text style={styles.voiceLabel}>{t('tiktokDescLabel')}</Text>
            <Text style={styles.voiceText}>
              {project.tiktokDescription}
            </Text>

            {Array.isArray(project.tiktokHashtags) &&
            project.tiktokHashtags.length > 0 ? (
              <>
                <Text style={[styles.voiceLabel, { marginTop: 10 }]}>
                  {t('tiktokTagsLabel')}
                </Text>
                <Text style={styles.hashtagText}>
                  {project.tiktokHashtags.join(' ')}
                </Text>
              </>
            ) : null}
          </View>
        ) : null}

        <View style={styles.buttonGroup}>
          {typeof onGenerateTiktok === 'function' && (
            <Pressable
              onPress={onGenerateTiktok}
              disabled={tiktokLoading}
              style={[
                styles.secondaryButton,
                tiktokLoading && { opacity: 0.6 },
              ]}
            >
              <Text style={styles.secondaryButtonText}>
                {tiktokLoading
                  ? '...'
                  : project.tiktokDescription
                    ? t('tiktokRegenerateBtn')
                    : t('tiktokGenerateBtn')}
              </Text>
            </Pressable>
          )}

          {project.tiktokDescription &&
            typeof onShareTiktok === 'function' && (
              <Pressable
                onPress={onShareTiktok}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  {t('tiktokShareBtn')}
                </Text>
              </Pressable>
            )}
        </View>
      </View>

      <View style={styles.actions}>
        {typeof onOpenRenderer === 'function' && (
          <Pressable
            onPress={onOpenRenderer}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              {t('overviewOpenRendererBtn')}
            </Text>
          </Pressable>
        )}

        {typeof onEditDetails === 'function' && (
          <Pressable
            onPress={onEditDetails}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              {t('overviewEditBtn')}
            </Text>
          </Pressable>
        )}

        {typeof onSaveProject === 'function' && (
          <Pressable
            onPress={onSaveProject}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              {t('overviewSaveBtn')}
            </Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
          }
       const createStyles = C => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  content: {
    padding: 18,
    paddingBottom: 42,
  },
  header: {
    marginBottom: 18,
  },
  backButton: {
    alignSelf: 'flex-start',
    backgroundColor: C.card,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  backText: {
    color: C.accentText,
    fontWeight: '700',
    fontSize: 13,
  },
  eyebrow: {
    color: C.accentText,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  title: {
    color: C.text,
    fontSize: 26,
    fontWeight: '900',
    marginTop: 6,
  },
  subtitle: {
    color: C.textMuted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  card: {
    backgroundColor: C.card,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: C.cardBorder,
  },
  metaLabel: {
    color: C.textMuted,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  metaValue: {
    color: C.text,
    fontSize: 13,
    fontWeight: '700',
    flex: 1.4,
    textAlign: 'right',
  },
  emptyText: {
    color: C.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  sceneItem: {
    borderTopWidth: 1,
    borderTopColor: C.cardBorder,
    paddingTop: 12,
    marginTop: 12,
  },
  sceneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumbnail: {
    width: 54,
    height: 96,
    borderRadius: 10,
    backgroundColor: C.background,
    borderWidth: 1,
    borderColor: C.cardBorder,
  },
  sceneMeta: {
    flex: 1,
  },
  sceneIndex: {
    color: C.accentText,
    fontSize: 12,
    fontWeight: '800',
  },
  fileName: {
    color: C.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  sceneTitle: {
    color: C.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 6,
  },
  sceneSubtitle: {
    color: C.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  voiceBox: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginTop: 10,
  },
  voiceLabel: {
    color: C.accentText,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 4,
  },
  voiceText: {
    color: C.text,
    fontSize: 13,
    lineHeight: 19,
  },
  tiktokBox: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  hashtagText: {
    color: C.accentText,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
  buttonGroup: {
    marginTop: 12,
    gap: 9,
  },
  actions: {
    marginTop: 4,
    gap: 10,
  },
  primaryButton: {
    backgroundColor: C.accent,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: C.isDark ? C.background : C.text,
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryButton: {
    backgroundColor: C.card,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: C.text,
    fontSize: 14,
    fontWeight: '800',
  },
});
          
