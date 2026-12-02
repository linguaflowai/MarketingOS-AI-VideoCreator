import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useColors } from '../theme/ThemeContext';
import { generateText } from '../services/ai/aiClients';
import VideoRendererTestScreen from './VideoRendererTestScreen';
import VideoProjectOverview from './VideoProjectOverview';

const LANGUAGES = [
  'Deutsch', 'English', 'Español', 'Français', 'Italiano',
  'Português', 'Nederlands', 'Polski', 'Türkçe', 'Русский',
  'Українська', 'العربية', 'हिन्दी', '日本語', '한국어',
  '中文', 'ไทย', 'Tiếng Việt', 'Bahasa Indonesia',
];

const GOALS = [
  'App vorstellen',
  'Produkt bewerben',
  'Funktionen erklären',
  'Downloads steigern',
  'Markenbekanntheit erhöhen',
];

const STYLES = [
  'Cinematic + Social Media + 3D Produktwerbung',
  'Modern und dynamisch',
  'Elegant und hochwertig',
  'Emotional und erzählerisch',
];

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getDetectedVideoLanguage(detectedLanguage, fallback) {
  if (!detectedLanguage) {
    return fallback;
  }

  return (
    detectedLanguage.nativeName ||
    detectedLanguage.name ||
    detectedLanguage.code ||
    fallback
  );
}

function resolveInitialLanguageState(requestedLanguage) {
  const clean = String(requestedLanguage || '').trim();
  if (!clean) {
    return { baseLanguage: 'Deutsch', custom: '' };
  }
  if (LANGUAGES.includes(clean)) {
    return { baseLanguage: clean, custom: '' };
  }
  return { baseLanguage: '', custom: clean };
}

function Field({
  styles,
  placeholderColor,
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
        multiline={Boolean(multiline)}
        textAlignVertical={multiline ? 'top' : 'center'}
      />
    </View>
  );
}

function ChoiceList({
  styles,
  label,
  values,
  selected,
  onSelect,
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.choices}>
        {values.map(value => (
          <TouchableOpacity
            key={value}
            style={[
              styles.choice,
              selected === value && styles.choiceSelected,
            ]}
            onPress={() => onSelect(value)}
          >
            <Text
              style={[
                styles.choiceText,
                selected === value && styles.choiceTextSelected,
              ]}
            >
              {value}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function VideoStudioScreen({
  onBack,
  onSave,
  initialProject = null,
}) {
  const C = useColors();
  const styles = createStyles(C);

  const existingDraft = initialProject?.videoDraft || initialProject || null;
  const initialLangState = resolveInitialLanguageState(
    existingDraft?.requestedLanguage
  );

  const [stage, setStage] = useState(
    initialProject ? 'overview' : 'project'
  );

  const [title, setTitle] = useState(
    existingDraft?.title || initialProject?.name || ''
  );
  const [product, setProduct] = useState(
    existingDraft?.product || existingDraft?.productName || ''
  );
  const [audience, setAudience] = useState(
    existingDraft?.audience || existingDraft?.targetAudience || ''
  );
  const [language, setLanguage] = useState(initialLangState.baseLanguage);
  const [customLanguage, setCustomLanguage] = useState(
    initialLangState.custom
  );
  const [goal, setGoal] = useState(
    existingDraft?.goal || GOALS[0]
  );
  const [style, setStyle] = useState(
    existingDraft?.style || STYLES[0]
  );

  const [projectId, setProjectId] = useState(
    String(initialProject?.id || createId())
  );

  const [postingText, setPostingText] = useState(
    existingDraft?.posting?.description || ''
  );
  const [hashtags, setHashtags] = useState(
    existingDraft?.posting?.hashtags || ''
  );
  const [generatingPosting, setGeneratingPosting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [rendererData, setRendererData] = useState({
    detectedLanguage: existingDraft?.detectedLanguage || null,
    scenes: Array.isArray(existingDraft?.scenes)
      ? existingDraft.scenes
      : [],
    screenshotUris: Array.isArray(existingDraft?.screenshotUris)
      ? existingDraft.screenshotUris
      : [],
    screenshotNames: Array.isArray(existingDraft?.screenshotNames)
      ? existingDraft.screenshotNames
      : [],
    durationPerScene: Number(existingDraft?.durationPerScene) || 7,
    videoFormat: existingDraft?.format || 'portrait',
    bannerRootUri: existingDraft?.bannerRootUri || '',
    bannerUri: existingDraft?.bannerUri || '',
    bannerName: existingDraft?.bannerName || '',
    totalDuration: Number(existingDraft?.totalDuration) || 0,
  });

  useEffect(() => {
    if (!initialProject) {
      setProjectId(createId());
      setTitle('');
      setProduct('');
      setAudience('');
      setLanguage('Deutsch');
      setCustomLanguage('');
      setGoal(GOALS[0]);
      setStyle(STYLES[0]);
      setPostingText('');
      setHashtags('');
      setRendererData({
        detectedLanguage: null,
        scenes: [],
        screenshotUris: [],
        screenshotNames: [],
        durationPerScene: 7,
        videoFormat: 'portrait',
        bannerRootUri: '',
        bannerUri: '',
        bannerName: '',
        totalDuration: 0,
      });
      setStage('project');
      return;
    }

    const draft = initialProject.videoDraft || initialProject;
    const langState = resolveInitialLanguageState(draft.requestedLanguage);

    setProjectId(String(initialProject.id || draft.id || createId()));
    setTitle(draft.title || initialProject.name || '');
    setProduct(draft.product || draft.productName || '');
    setAudience(draft.audience || draft.targetAudience || '');
    setLanguage(langState.baseLanguage);
    setCustomLanguage(langState.custom);
    setGoal(draft.goal || initialProject.goal || GOALS[0]);
    setStyle(draft.style || STYLES[0]);
    setPostingText(draft.posting?.description || '');
    setHashtags(draft.posting?.hashtags || '');

    setRendererData({
      detectedLanguage: draft.detectedLanguage || null,
      scenes: Array.isArray(draft.scenes) ? draft.scenes : [],
      screenshotUris: Array.isArray(draft.screenshotUris)
        ? draft.screenshotUris
        : [],
      screenshotNames: Array.isArray(draft.screenshotNames)
        ? draft.screenshotNames
        : [],
      durationPerScene: Number(draft.durationPerScene) || 7,
      videoFormat: draft.format || 'portrait',
      bannerRootUri: draft.bannerRootUri || '',
      bannerUri: draft.bannerUri || '',
      bannerName: draft.bannerName || '',
      totalDuration: Number(draft.totalDuration) || 0,
    });

    setStage('overview');
  }, [initialProject?.id]);
    const selectedLanguage = customLanguage.trim() || language || 'Deutsch';

  const detectedVideoLanguage = getDetectedVideoLanguage(
    rendererData.detectedLanguage,
    selectedLanguage
  );

  function createProjectBrief() {
    return {
      projectId,
      title: title.trim(),
      productName: product.trim(),
      targetAudience: audience.trim(),
      marketingGoal: goal,
      visualStyle: style,
      requestedLanguage: selectedLanguage,
    };
  }

  function handleProjectDataChange(data) {
    if (!data || typeof data !== 'object') {
      return;
    }

    setRendererData(previous => ({
      ...previous,
      ...data,
      scenes: Array.isArray(data.scenes)
        ? data.scenes
        : previous.scenes,
      screenshotUris: Array.isArray(data.screenshotUris)
        ? data.screenshotUris
        : previous.screenshotUris,
      screenshotNames: Array.isArray(data.screenshotNames)
        ? data.screenshotNames
        : previous.screenshotNames,
    }));

    // Vorhandener TikTok-Text und Hashtags bleiben beim Aktualisieren
    // der Szenen und der erkannten Sprache erhalten.
  }

  function startRenderer() {
    if (!title.trim()) {
      Alert.alert(
        'Projektname fehlt',
        'Bitte gib deinem Videoprojekt einen Namen.'
      );
      return;
    }

    if (!product.trim()) {
      Alert.alert(
        'Produkt fehlt',
        'Bitte beschreibe kurz, welche App oder welches Produkt beworben wird.'
      );
      return;
    }

    if (initialProject) {
      setStage('overview');
    } else {
      setStage('renderer');
    }
  }

  async function generateTikTokPosting() {
    if (generatingPosting) return;

    setGeneratingPosting(true);

    try {
      const sceneContext = rendererData.scenes
        .map((scene, index) => {
          return [
            `Szene ${index + 1}:`,
            `Überschrift: ${scene.title || ''}`,
            `Untertitel: ${scene.subtitle || ''}`,
            `Beschreibung: ${scene.description || ''}`,
            `Sprechtext: ${scene.voiceText || ''}`,
          ].join('\n');
        })
        .join('\n\n');

      const result = await generateText({
        kind: 'script',
        temperature: 0.7,
        maxOutputTokens: 1200,
        messages: [
          {
            role: 'system',
            content:
              'Du bist ein professioneller Social-Media-Marketingtexter. ' +
              'Erstelle einen sofort verwendbaren TikTok-Beitrag. ' +
              'Die gesamte Beschreibung und alle Hashtags müssen in der ausdrücklich angegebenen Videosprache geschrieben sein. ' +
              'Verwende keine Sprache des Geräts, sofern sie nicht der Videosprache entspricht. ' +
              'Markennamen und etablierte internationale Hashtags dürfen unverändert bleiben. ' +
              'Nutze die gelieferten Szeneninformationen als Grundlage. ' +
              'Erfinde keine Funktionen, Eigenschaften oder Produktversprechen. ' +
              'Antworte ausschließlich als JSON: ' +
              '{"description":"Beitragstext","hashtags":["#Beispiel1","#Beispiel2"]}.',
          },
          {
            role: 'user',
            content:
              `Videosprache: ${detectedVideoLanguage}\n` +
              `Projekt: ${title.trim()}\n` +
              `Produkt/App: ${product.trim()}\n` +
              `Zielgruppe: ${audience.trim() || 'Allgemeine Zielgruppe'}\n` +
              `Marketingziel: ${goal}\n` +
              `Videostil: ${style}\n\n` +
              `Szeneninhalte:\n${sceneContext || 'Noch keine Szenendaten vorhanden.'}\n\n` +
              'Schreibe eine natürliche, aufmerksamkeitsstarke TikTok-Beschreibung ' +
              'mit einer passenden Handlungsaufforderung und 5 bis 10 relevanten Hashtags. ' +
              'Die Sprache muss der erkannten Screenshot-Sprache entsprechen. ' +
              'Keine unbelegten Produktversprechen.',
          },
        ],
      });

      const cleaned = result.text
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

      const first = cleaned.indexOf('{');
      const last = cleaned.lastIndexOf('}');

      if (first < 0 || last <= first) {
        throw new Error(
          'Die KI hat kein gültiges Beitragsformat geliefert.'
        );
      }

      const parsed = JSON.parse(cleaned.slice(first, last + 1));

      if (typeof parsed.description !== 'string') {
        throw new Error('Die Beitragsbeschreibung fehlt.');
      }

      setPostingText(parsed.description.trim());
      setHashtags(
        Array.isArray(parsed.hashtags)
          ? parsed.hashtags
              .filter(item => typeof item === 'string')
              .join(' ')
          : ''
      );
    } catch (error) {
      Alert.alert(
        'Beitrag konnte nicht erstellt werden',
        error?.message || 'Bitte überprüfe deine KI-Einstellungen.'
      );
    } finally {
      setGeneratingPosting(false);
    }
  }

  async function saveDraft() {
    if (!title.trim()) {
      Alert.alert(
        'Projektname fehlt',
        'Bitte gib deinem Videoprojekt einen Namen.'
      );
      return;
    }

    setSaving(true);

    try {
      const draft = {
        id: projectId,
        projectId,
        title: title.trim(),
        platform: 'TikTok',
        format: rendererData.videoFormat || 'portrait',
        script: '',
        scenes: rendererData.scenes || [],
        product: product.trim(),
        audience: audience.trim(),
        language: detectedVideoLanguage,
        requestedLanguage: selectedLanguage,
        detectedLanguage: rendererData.detectedLanguage,
        screenshotUris: rendererData.screenshotUris || [],
        screenshotNames: rendererData.screenshotNames || [],
        durationPerScene: rendererData.durationPerScene || 7,
        bannerRootUri: rendererData.bannerRootUri || '',
        bannerUri: rendererData.bannerUri || '',
        bannerName: rendererData.bannerName || '',
        totalDuration: rendererData.totalDuration || 0,
        goal,
        style,
        projectBrief: createProjectBrief(),
        posting: {
          platform: 'TikTok',
          language: detectedVideoLanguage,
          description: postingText,
          hashtags: hashtags.trim(),
        },
        updatedAt: new Date().toISOString(),
      };

      if (typeof onSave === 'function') {
        onSave(draft);
      }

      Alert.alert(
        'Gespeichert',
        'Dein Videoprojekt mit Szenen, Screenshot-Daten und TikTok-Beitrag wurde im ausgewählten Projekt gespeichert.'
      );
    } catch (error) {
      Alert.alert(
        'Speichern fehlgeschlagen',
        error?.message || 'Das Projekt konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function sharePosting() {
    const content = [postingText.trim(), hashtags.trim()]
      .filter(Boolean)
      .join('\n\n');

    if (!content) {
      Alert.alert(
        'Kein Beitrag vorhanden',
        'Erstelle zuerst deine TikTok-Beschreibung.'
      );
      return;
    }

    try {
      await Share.share({ message: content });
    } catch (error) {
      Alert.alert(
        'Teilen fehlgeschlagen',
        error?.message || 'Der Beitrag konnte nicht geteilt werden.'
      );
    }
  }
    if (stage === 'overview') {
    const overviewProject = {
      ...(initialProject || {}),
      id: projectId,
      name: title.trim(),
      goal,
      videoDraft: {
        id: projectId,
        projectId,
        title: title.trim(),
        product: product.trim(),
        audience: audience.trim(),
        requestedLanguage: selectedLanguage,
        detectedLanguage: rendererData.detectedLanguage,
        scenes: rendererData.scenes,
        screenshotUris: rendererData.screenshotUris,
        screenshotNames: rendererData.screenshotNames,
        durationPerScene: rendererData.durationPerScene,
        format: rendererData.videoFormat,
        bannerRootUri: rendererData.bannerRootUri,
        bannerUri: rendererData.bannerUri,
        bannerName: rendererData.bannerName,
        totalDuration: rendererData.totalDuration,
        goal,
        style,
        posting: {
          platform: 'TikTok',
          language: detectedVideoLanguage,
          description: postingText,
          hashtags: hashtags.trim(),
        },
      },
    };

    return (
      <SafeAreaView style={styles.safeArea}>
        <VideoProjectOverview
          project={overviewProject}
          videoData={rendererData}
          postingText={postingText}
          hashtags={hashtags}
          detectedVideoLanguage={detectedVideoLanguage}
          saving={saving}
          onBack={onBack}
          onContinue={() => setStage('renderer')}
          onEdit={() => setStage('project')}
          onSave={saveDraft}
        />
      </SafeAreaView>
    );
  }

  if (stage === 'renderer') {
    return (
      <SafeAreaView
        style={styles.safeArea}
        edges={['bottom']}
      >
        <View style={styles.rendererContainer}>
          <VideoRendererTestScreen
            embedded
            onBack={() => setStage('overview')}
            onProjectDataChange={handleProjectDataChange}
            projectBrief={createProjectBrief()}
            initialProject={{
              id: projectId,
              title: title.trim(),
              product: product.trim(),
              audience: audience.trim(),
              requestedLanguage: selectedLanguage,
              detectedLanguage: rendererData.detectedLanguage,
              scenes: rendererData.scenes,
              screenshotUris: rendererData.screenshotUris,
              screenshotNames: rendererData.screenshotNames,
              durationPerScene: rendererData.durationPerScene,
              videoFormat: rendererData.videoFormat,
              bannerRootUri: rendererData.bannerRootUri,
              bannerUri: rendererData.bannerUri,
              bannerName: rendererData.bannerName,
              totalDuration: rendererData.totalDuration,
            }}
          />
        </View>

        <ScrollView
          style={styles.projectFooter}
          contentContainerStyle={styles.projectFooterContent}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          showsVerticalScrollIndicator
        >
          <Text style={styles.footerTitle}>TikTok-Beitrag</Text>

          <Text style={styles.footerHint}>
            Videosprache: {detectedVideoLanguage}.
            {rendererData.scenes.length > 0
              ? ` ${rendererData.scenes.length} Szenen wurden übernommen.`
              : ' Erstelle zuerst die Szenenanalyse.'}
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={generateTikTokPosting}
            disabled={
              generatingPosting ||
              rendererData.scenes.length === 0
            }
          >
            <Text style={styles.primaryButtonText}>
              {generatingPosting
                ? 'Beitrag wird erstellt ...'
                : 'TikTok-Beschreibung und Hashtags erstellen'}
            </Text>
          </TouchableOpacity>

          {postingText ? (
            <>
              <Field
                styles={styles}
                placeholderColor={C.textMuted}
                label="Beitragsbeschreibung"
                value={postingText}
                onChangeText={setPostingText}
                multiline
              />

              <Field
                styles={styles}
                placeholderColor={C.textMuted}
                label="Hashtags"
                value={hashtags}
                onChangeText={setHashtags}
                multiline
              />

              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={sharePosting}
              >
                <Text style={styles.secondaryButtonText}>
                  Beitrag teilen oder kopieren
                </Text>
              </TouchableOpacity>
            </>
          ) : null}

          <TouchableOpacity
            style={styles.saveButton}
            onPress={saveDraft}
            disabled={saving}
          >
            <Text style={styles.saveButtonText}>
              {saving ? 'Wird gespeichert ...' : 'Entwurf speichern'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => {
                if (initialProject) {
                  setStage('overview');
                } else {
                  onBack?.();
                }
              }}
              style={styles.backButton}
            >
              <Text style={styles.backText}>Zurück</Text>
            </TouchableOpacity>

            <Text style={styles.heading}>Video Studio</Text>

            <Text style={styles.subtitle}>
              Bearbeite die Projektdetails. Alle Szenen, Screenshots
              und TikTok-Inhalte bleiben dem ausgewählten Projekt
              zugeordnet.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              {initialProject ? 'Projekt bearbeiten' : 'Neues Videoprojekt'}
            </Text>

            <Field
              styles={styles}
              placeholderColor={C.textMuted}
              label="Projektname"
              value={title}
              onChangeText={setTitle}
              placeholder="Zum Beispiel: Linguaflow Produktvideo"
            />

            <Field
              styles={styles}
              placeholderColor={C.textMuted}
              label="App oder Produkt"
              value={product}
              onChangeText={setProduct}
              placeholder="Was soll im Video beworben werden?"
              multiline
            />

            <Field
              styles={styles}
              placeholderColor={C.textMuted}
              label="Zielgruppe"
              value={audience}
              onChangeText={setAudience}
              placeholder="Für wen ist das Produkt gedacht?"
              multiline
            />

            <ChoiceList
              styles={styles}
              label="Videosprache"
              values={LANGUAGES}
              selected={language}
              onSelect={value => {
                setLanguage(value);
                setCustomLanguage('');
              }}
            />

            <Field
              styles={styles}
              placeholderColor={C.textMuted}
              label="Andere Videosprache (optional)"
              value={customLanguage}
              onChangeText={value => {
                setCustomLanguage(value);
                if (value.trim()) {
                  setLanguage('');
                }
              }}
              placeholder="Weitere Sprache eingeben"
            />

            <ChoiceList
              styles={styles}
              label="Marketingziel"
              values={GOALS}
              selected={goal}
              onSelect={setGoal}
            />

            <ChoiceList
              styles={styles}
              label="Videostil"
              values={STYLES}
              selected={style}
              onSelect={setStyle}
            />

            <View style={styles.infoBox}>
              <Text style={styles.infoTitle}>
                Videoeinstellungen
              </Text>

              <Text style={styles.infoText}>
                Hochformat 9:16 · bis zu 8 Screenshots · manuelle
                Reihenfolge · Originalbilder bleiben unverändert ·
                passende Sprach-Endkarte · 7 Sekunden pro Screenshot.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={startRenderer}
            >
              <Text style={styles.primaryButtonText}>
                {initialProject
                  ? 'Änderungen übernehmen'
                  : 'Projekt erstellen und Video-Renderer öffnen'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>
            MarketingOS AI · Video Creator
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function createStyles(C) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: C.background,
    },
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      padding: 16,
      paddingBottom: 35,
    },
    header: {
      marginBottom: 18,
    },
    backButton: {
      alignSelf: 'flex-start',
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 9,
      backgroundColor: C.card,
      marginBottom: 12,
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
    },
    card: {
      backgroundColor: C.card,
      borderColor: C.cardBorder,
      borderWidth: 1,
      borderRadius: 15,
      padding: 15,
    },
    sectionTitle: {
      color: C.text,
      fontSize: 18,
      fontWeight: '800',
      marginBottom: 14,
    },
    field: {
      marginBottom: 15,
    },
    label: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '700',
      marginBottom: 7,
    },
    input: {
      minHeight: 46,
      borderWidth: 1,
      borderColor: C.cardBorder,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: C.text,
      backgroundColor: C.background,
      fontSize: 14,
    },
    multiline: {
      minHeight: 78,
      textAlignVertical: 'top',
    },
    choices: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    choice: {
      borderWidth: 1,
      borderColor: C.cardBorder,
      backgroundColor: C.background,
      borderRadius: 9,
      paddingVertical: 9,
      paddingHorizontal: 11,
    },
    choiceSelected: {
      borderColor: C.accent,
      backgroundColor: C.accentSoft,
    },
    choiceText: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '600',
    },
    choiceTextSelected: {
      color: C.accentText,
      fontWeight: '800',
    },
    infoBox: {
      backgroundColor: C.accentSoft,
      borderRadius: 11,
      padding: 13,
      marginTop: 2,
      marginBottom: 14,
    },
    infoTitle: {
      color: C.accentText,
      fontWeight: '800',
      fontSize: 13,
      marginBottom: 5,
    },
    infoText: {
      color: C.text,
      fontSize: 12,
      lineHeight: 19,
    },
    primaryButton: {
      minHeight: 48,
      borderRadius: 11,
      backgroundColor: C.accent,
      padding: 13,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
    },
    primaryButtonText: {
      color: C.isDark ? C.background : C.text,
      fontSize: 13,
      fontWeight: '800',
      textAlign: 'center',
    },
    secondaryButton: {
      minHeight: 45,
      borderWidth: 1,
      borderColor: C.accent,
      backgroundColor: C.accentSoft,
      borderRadius: 10,
      padding: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 10,
    },
    secondaryButtonText: {
      color: C.accentText,
      fontSize: 13,
      fontWeight: '700',
    },
    rendererContainer: {
      flex: 1,
      minHeight: 0,
    },
    projectFooter: {
      height: '30%',
      flexGrow: 0,
      flexShrink: 0,
      backgroundColor: C.background,
      borderTopWidth: 1,
      borderTopColor: C.cardBorder,
    },
    projectFooterContent: {
      paddingHorizontal: 15,
      paddingTop: 12,
      paddingBottom: 24,
    },
    footerTitle: {
      color: C.text,
      fontSize: 16,
      fontWeight: '800',
    },
    footerHint: {
      color: C.textMuted,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 4,
    },
    saveButton: {
      minHeight: 49,
      backgroundColor: C.accent,
      borderRadius: 11,
      padding: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 12,
    },
    saveButtonText: {
      color: C.isDark ? C.background : C.text,
      fontSize: 14,
      fontWeight: '800',
    },
    footer: {
      color: C.textMuted,
      fontSize: 11,
      textAlign: 'center',
      marginTop: 22,
    },
  });
}
