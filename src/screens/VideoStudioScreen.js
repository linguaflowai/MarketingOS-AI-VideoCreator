import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColors } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import VideoRendererTestScreen from './VideoRendererTestScreen';
import VideoProjectOverview from './VideoProjectOverview';
import { generateText } from '../services/ai/aiClients';

const DRAFTS_STORAGE_KEY = '@marketingos_video_drafts';

const PRESET_LANGUAGES = [
  'Deutsch',
  'English',
  'Español',
  'Français',
  'Italiano',
  'Português',
];

const GOALS = [
  { value: 'App-Downloads', key: 'goalDownloads' },
  { value: 'Produkt-Launch', key: 'goalLaunch' },
  { value: 'Funktion erklären', key: 'goalExplain' },
  { value: 'Reichweite & Community', key: 'goalReach' },
];

const STYLES = [
  { value: 'Modern & dynamisch', key: 'styleModern' },
  { value: 'Klar & informativ', key: 'styleClear' },
  { value: 'Emotional & nahbar', key: 'styleEmotional' },
  { value: 'Kurz & direkt (TikTok/Reels)', key: 'styleShort' },
];

function createProjectId() {
  return `video_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function hydrateProject(initialProject, defaultTitle = 'Marketing-Video') {
  if (!initialProject) return null;

  const source = initialProject.videoDraft || initialProject;
  const projectId = String(
    initialProject.id || source.projectId || source.id || createProjectId()
  );

  return {
    id: projectId,
    projectId,
    title:
      source.title ||
      initialProject.name ||
      defaultTitle,
    product:
      source.product ||
      initialProject.name ||
      '',
    audience: source.audience || '',
    language: source.language || 'Deutsch',
    detectedLanguage: source.detectedLanguage || null,
    goal: source.goal || initialProject.goal || GOALS[0].value,
    style: source.style || STYLES[0].value,
    videoFormat: source.videoFormat || 'portrait',
    durationPerScene: Number(source.durationPerScene || 7),
    totalDuration: Number(source.totalDuration || 0),
    screenshotUris: Array.isArray(source.screenshotUris)
      ? source.screenshotUris
      : [],
    screenshotNames: Array.isArray(source.screenshotNames)
      ? source.screenshotNames
      : [],
    scenes: Array.isArray(source.scenes) ? source.scenes : [],
    bannerRootUri: source.bannerRootUri || '',
    bannerUri: source.bannerUri || '',
    bannerName: source.bannerName || '',
    tiktokDescription: source.tiktokDescription || '',
    tiktokHashtags: Array.isArray(source.tiktokHashtags)
      ? source.tiktokHashtags
      : [],
    brandId: initialProject.brandId || source.brandId || null,
    updatedAt: source.updatedAt || new Date().toISOString(),
  };
}

function parseTiktokResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Die KI-Antwort enthielt kein gültiges JSON.');
  }

  const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  const description = String(parsed?.description || '').trim();
  const hashtags = Array.isArray(parsed?.hashtags)
    ? parsed.hashtags
        .map(tag => String(tag || '').trim())
        .filter(Boolean)
        .map(tag => (tag.startsWith('#') ? tag : `#${tag.replace(/\s+/g, '')}`))
    : [];

  if (!description) {
    throw new Error('Die KI hat keine TikTok-Beschreibung erzeugt.');
  }

  return { description, hashtags };
}
export default function VideoStudioScreen({
  initialProject = null,
  onBack,
  onSave,
}) {
  const C = useColors();
  const { t } = useI18n();
  const styles = createStyles(C);

  const initialHydrated = hydrateProject(initialProject, t('studioHeading'));
  const hasExistingProject = Boolean(initialHydrated);

  const [step, setStep] = useState(
    hasExistingProject ? 'overview' : 'details'
  );
  const [project, setProject] = useState(initialHydrated);

  const [product, setProduct] = useState(initialHydrated?.product || '');
  const [audience, setAudience] = useState(initialHydrated?.audience || '');
  const [language, setLanguage] = useState(
    initialHydrated?.language &&
      PRESET_LANGUAGES.includes(initialHydrated.language)
      ? initialHydrated.language
      : 'Deutsch'
  );
  const [customLanguage, setCustomLanguage] = useState(
    initialHydrated?.language &&
      !PRESET_LANGUAGES.includes(initialHydrated.language)
      ? initialHydrated.language
      : ''
  );
  const [goal, setGoal] = useState(initialHydrated?.goal || GOALS[0].value);
  const [style, setStyle] = useState(initialHydrated?.style || STYLES[0].value);
  const [tiktokLoading, setTiktokLoading] = useState(false);

  useEffect(() => {
    const next = hydrateProject(initialProject, t('studioHeading'));
    if (!next) return;

    setProject(next);
    setProduct(next.product || '');
    setAudience(next.audience || '');
    setGoal(next.goal || GOALS[0].value);
    setStyle(next.style || STYLES[0].value);

    if (PRESET_LANGUAGES.includes(next.language)) {
      setLanguage(next.language);
      setCustomLanguage('');
    } else if (next.language) {
      setCustomLanguage(next.language);
    }

    setStep('overview');
  }, [initialProject?.id]);

  async function persistProject(nextProject, showAlert = false) {
    const payload = {
      ...nextProject,
      updatedAt: new Date().toISOString(),
    };

    setProject(payload);

    try {
      const stored = await AsyncStorage.getItem(DRAFTS_STORAGE_KEY);
      const list = stored ? JSON.parse(stored) : [];
      const filtered = Array.isArray(list)
        ? list.filter(item => item.id !== payload.id)
        : [];

      await AsyncStorage.setItem(
        DRAFTS_STORAGE_KEY,
        JSON.stringify([payload, ...filtered])
      );
    } catch (error) {
      console.error('[VideoStudio] Draft save error:', error);
    }

    if (typeof onSave === 'function') {
      onSave(payload);
    }

    if (showAlert) {
      Alert.alert(t('savedTitle'), t('draftSavedMsg'));
    }

    return payload;
  }

  async function handleSaveDetails(openRendererAfter) {
    if (!product.trim()) {
      Alert.alert(t('noticeTitle'), t('studioProductPlaceholder'));
      return;
    }

    const chosenLanguage = customLanguage.trim() || language;
    const baseId = project?.id || createProjectId();

    const nextProject = {
      ...(project || {}),
      id: baseId,
      projectId: baseId,
      title: product.trim(),
      product: product.trim(),
      audience: audience.trim(),
      language: chosenLanguage,
      goal,
      style,
      videoFormat: project?.videoFormat || 'portrait',
      durationPerScene: Number(project?.durationPerScene || 7),
      screenshotUris: Array.isArray(project?.screenshotUris)
        ? project.screenshotUris
        : [],
      screenshotNames: Array.isArray(project?.screenshotNames)
        ? project.screenshotNames
        : [],
      scenes: Array.isArray(project?.scenes) ? project.scenes : [],
      bannerRootUri: project?.bannerRootUri || '',
      bannerUri: project?.bannerUri || '',
      bannerName: project?.bannerName || '',
      tiktokDescription: project?.tiktokDescription || '',
      tiktokHashtags: Array.isArray(project?.tiktokHashtags)
        ? project.tiktokHashtags
        : [],
      brandId: project?.brandId || initialProject?.brandId || null,
    };

    await persistProject(nextProject, false);
    setStep(openRendererAfter ? 'renderer' : 'overview');
  }
    async function handleRendererDataChange(rendererData) {
    if (!project || !rendererData) return;

    const nextProject = {
      ...project,
      detectedLanguage:
        rendererData.detectedLanguage !== undefined
          ? rendererData.detectedLanguage
          : project.detectedLanguage,
      scenes: Array.isArray(rendererData.scenes)
        ? rendererData.scenes
        : project.scenes,
      screenshotUris: Array.isArray(rendererData.screenshotUris)
        ? rendererData.screenshotUris
        : project.screenshotUris,
      screenshotNames: Array.isArray(rendererData.screenshotNames)
        ? rendererData.screenshotNames
        : project.screenshotNames,
      durationPerScene: Number(
        rendererData.durationPerScene || project.durationPerScene || 7
      ),
      videoFormat: rendererData.videoFormat || project.videoFormat,
      bannerRootUri:
        rendererData.bannerRootUri !== undefined
          ? rendererData.bannerRootUri
          : project.bannerRootUri,
      bannerUri:
        rendererData.bannerUri !== undefined
          ? rendererData.bannerUri
          : project.bannerUri,
      bannerName:
        rendererData.bannerName !== undefined
          ? rendererData.bannerName
          : project.bannerName,
      totalDuration: Number(
        rendererData.totalDuration ?? project.totalDuration ?? 0
      ),
    };

    await persistProject(nextProject, false);
  }

  async function handleGenerateTiktok(targetProject = project) {
    if (!targetProject) return;

    const targetLang =
      targetProject.detectedLanguage?.nativeName ||
      targetProject.detectedLanguage?.name ||
      targetProject.detectedLanguage?.code ||
      targetProject.language ||
      'Deutsch';

    const sceneSummary = (targetProject.scenes || [])
      .map(
        (scene, idx) =>
          `Szene ${idx + 1}: ${scene.title || ''} – ${scene.subtitle || ''} (${scene.voiceText || scene.description || ''})`
      )
      .join('\n');

    setTiktokLoading(true);

    try {
      const result = await generateText({
        kind: 'marketing',
        temperature: 0.65,
        maxOutputTokens: 900,
        systemPrompt:
          'Du bist ein erfahrener TikTok-Marketing-Texter. Antworte ausschließlich mit gültigem JSON ohne Markdown.',
        messages: [
          {
            role: 'user',
            content: `
Erstelle eine überzeugende TikTok-Videobeschreibung und passende Hashtags.

SPRACHE (VERBINDLICH):
- Schreibe den gesamten Beitrag und alle Hashtags in dieser Sprache: ${targetLang}

PROJEKTDATEN:
- Produkt / App: ${targetProject.product || targetProject.title}
- Zielgruppe: ${targetProject.audience || 'Allgemein'}
- Marketingziel: ${targetProject.goal || 'App-Downloads'}
- Videostil: ${targetProject.style || 'Modern & dynamisch'}

SZENENINHALT:
${sceneSummary || 'App-Vorstellung mit Screenshots'}

REGELN:
- Kurzer, starker Einstieg (Hook), klarer Nutzen, Call-to-Action am Ende.
- 5 bis 8 relevante Hashtags.
- Keine Erklärungen außerhalb des JSON.

Antworte ausschließlich mit gültigem JSON:
{
  "description": "TikTok caption text",
  "hashtags": ["#tag1", "#tag2"]
}
`.trim(),
          },
        ],
      });

      const parsed = parseTiktokResponse(result?.text);
      const updated = {
        ...targetProject,
        tiktokDescription: parsed.description,
        tiktokHashtags: parsed.hashtags,
      };

      await persistProject(updated, false);
    } catch (error) {
      Alert.alert(
        t('errorTitle'),
        error?.message || 'TikTok-Beitrag konnte nicht erstellt werden.'
      );
    } finally {
      setTiktokLoading(false);
    }
  }

  async function handleShareTiktok(targetProject = project) {
    if (!targetProject?.tiktokDescription) return;

    const tags = Array.isArray(targetProject.tiktokHashtags)
      ? targetProject.tiktokHashtags.join(' ')
      : '';
    const fullText = [targetProject.tiktokDescription, tags]
      .filter(Boolean)
      .join('\n\n');

    try {
      await Share.share({ message: fullText });
    } catch {
      Alert.alert(t('noticeTitle'), fullText);
    }
  }

  if (step === 'renderer' && project) {
    return (
      <VideoRendererTestScreen
        initialProject={project}
        projectBrief={{
          product: project.product,
          audience: project.audience,
          language: project.language,
          goal: project.goal,
          style: project.style,
        }}
        onProjectDataChange={handleRendererDataChange}
        onBack={() => setStep('overview')}
      />
    );
  }

  if (step === 'overview' && project) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <VideoProjectOverview
          project={project}
          onBack={onBack}
          onEditDetails={() => setStep('details')}
          onOpenRenderer={() => setStep('renderer')}
          onSaveProject={() => persistProject(project, true)}
          onGenerateTiktok={() => handleGenerateTiktok(project)}
          onShareTiktok={() => handleShareTiktok(project)}
          tiktokLoading={tiktokLoading}
        />
      </SafeAreaView>
    );
}
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          {typeof onBack === 'function' && (
            <Pressable
              onPress={() => {
                if (project) {
                  setStep('overview');
                } else {
                  onBack();
                }
              }}
              style={styles.backButton}
            >
              <Text style={styles.backText}>
                {project ? t('overviewHeading') : t('back')}
              </Text>
            </Pressable>
          )}

          <Text style={styles.eyebrow}>{t('studioHeading').toUpperCase()}</Text>
          <Text style={styles.title}>{t('studioHeading')}</Text>
          <Text style={styles.subtitle}>{t('studioSubtitle')}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>{t('studioProductLabel')}</Text>
          <TextInput
            value={product}
            onChangeText={setProduct}
            placeholder={t('studioProductPlaceholder')}
            placeholderTextColor={C.textMuted}
            style={styles.input}
          />

          <Text style={[styles.label, { marginTop: 14 }]}>
            {t('studioAudienceLabel')}
          </Text>
          <TextInput
            value={audience}
            onChangeText={setAudience}
            placeholder={t('studioAudiencePlaceholder')}
            placeholderTextColor={C.textMuted}
            style={styles.input}
          />

          <Text style={[styles.label, { marginTop: 14 }]}>
            {t('studioLangLabel')}
          </Text>
          <View style={styles.chipGroup}>
            {PRESET_LANGUAGES.map(item => {
              const active = !customLanguage.trim() && language === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => {
                    setLanguage(item);
                    setCustomLanguage('');
                  }}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { marginTop: 12 }]}>
            {t('studioCustomLangLabel')}
          </Text>
          <TextInput
            value={customLanguage}
            onChangeText={setCustomLanguage}
            placeholder={t('studioCustomLangPlaceholder')}
            placeholderTextColor={C.textMuted}
            style={styles.input}
          />

          <Text style={[styles.label, { marginTop: 14 }]}>
            {t('studioGoalLabel')}
          </Text>
          <View style={styles.chipGroup}>
            {GOALS.map(item => {
              const active = goal === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setGoal(item.value)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {t(item.key)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>
            {t('studioStyleLabel')}
          </Text>
          <View style={styles.chipGroup}>
            {STYLES.map(item => {
              const active = style === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setStyle(item.value)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {t(item.key)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {project ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('tiktokFooterTitle')}</Text>
            <Text style={styles.subtitle}>{t('tiktokFooterDesc')}</Text>

            {project.tiktokDescription ? (
              <View style={styles.tiktokPreview}>
                <Text style={styles.tiktokText}>
                  {project.tiktokDescription}
                </Text>
                {Array.isArray(project.tiktokHashtags) &&
                project.tiktokHashtags.length > 0 ? (
                  <Text style={styles.tiktokTags}>
                    {project.tiktokHashtags.join(' ')}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={{ marginTop: 12, gap: 9 }}>
              <Pressable
                onPress={() => handleGenerateTiktok(project)}
                disabled={tiktokLoading}
                style={[
                  styles.secondaryButton,
                  tiktokLoading && { opacity: 0.6 },
                ]}
              >
                {tiktokLoading ? (
                  <ActivityIndicator color={C.accentText} />
                ) : (
                  <Text style={styles.secondaryButtonText}>
                    {project.tiktokDescription
                      ? t('tiktokRegenerateBtn')
                      : t('tiktokGenerateBtn')}
                  </Text>
                )}
              </Pressable>

              {project.tiktokDescription ? (
                <Pressable
                  onPress={() => handleShareTiktok(project)}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>
                    {t('tiktokShareBtn')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            onPress={() => handleSaveDetails(true)}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              {project ? t('overviewOpenRendererBtn') : t('studioStartBtn')}
            </Text>
          </Pressable>

          {project ? (
            <>
              <Pressable
                onPress={() => handleSaveDetails(false)}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  {t('studioApplyBtn')}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => persistProject(project, true)}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  {t('saveDraftBtn')}
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = C => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  content: { padding: 18, paddingBottom: 40 },
  header: { marginBottom: 18 },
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
  backText: { color: C.accentText, fontWeight: '700', fontSize: 13 },
  eyebrow: { color: C.accentText, fontSize: 11, fontWeight: '800', letterSpacing: 1.8 },
  title: { color: C.text, fontSize: 26, fontWeight: '900', marginTop: 6 },
  subtitle: { color: C.textMuted, fontSize: 14, lineHeight: 20, marginTop: 6 },
  card: {
    backgroundColor: C.card,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: { color: C.text, fontSize: 16, fontWeight: '800' },
  label: { color: C.textMuted, fontSize: 13, fontWeight: '700', marginBottom: 7 },
  input: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: C.text,
    fontSize: 14,
  },
  chipGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  chipActive: { borderColor: C.accent, backgroundColor: C.accentSoft },
  chipText: { color: C.textMuted, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: C.accentText },
  tiktokPreview: {
    backgroundColor: C.background,
    borderColor: C.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  tiktokText: { color: C.text, fontSize: 13, lineHeight: 19 },
  tiktokTags: { color: C.accentText, fontSize: 13, fontWeight: '700', marginTop: 8 },
  actions: { gap: 10 },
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
  secondaryButtonText: { color: C.text, fontSize: 14, fontWeight: '800' },
});
