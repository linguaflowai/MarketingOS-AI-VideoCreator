import React, { useEffect, useMemo, useState } from 'react';
import {
  StatusBar,
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
  Image,
} from 'react-native';

import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import AsyncStorage from '@react-native-async-storage/async-storage';

import VideoStudioScreen from './src/screens/VideoStudioScreen';
import AISettingsScreen from './src/screens/AISettingsScreen';
import VideoRendererTestScreen from './src/screens/VideoRendererTestScreen';

import {
  ThemeProvider,
  textOnColor,
  useColors,
  useThemeMode,
} from './src/theme/ThemeContext';

import { ThemeEditorModal } from './src/components/ThemeEditorModal';

import {
  I18nProvider,
  useI18n,
} from './src/i18n/I18nContext';

const initial = {
  brands: [
    {
      id: 'lingua',
      name: 'Linguaflow AI',
      description: 'Sprachlern-App',
    },
  ],
  projects: [],
};

function Btn({ title, onPress, secondary }) {
  const C = useColors();

  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: secondary ? C.card : C.accent,
        padding: 14,
        borderRadius: 13,
        alignItems: 'center',
        borderWidth: secondary ? 1 : 0,
        borderColor: C.cardBorder,
      }}
    >
      <Text
        style={{
          color: secondary ? C.text : textOnColor(C.accent),
          fontWeight: '800',
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}

function Field({ value, onChangeText, placeholder }) {
  const C = useColors();

  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={C.textMuted}
      style={{
        backgroundColor: C.background,
        borderColor: C.cardBorder,
        borderWidth: 1,
        borderRadius: 12,
        padding: 14,
        color: C.text,
        marginTop: 8,
      }}
    />
  );
}

function Card({ children }) {
  const C = useColors();

  return (
    <View
      style={{
        backgroundColor: C.card,
        borderColor: C.cardBorder,
        borderWidth: 1,
        borderRadius: 17,
        padding: 16,
        marginBottom: 12,
      }}
    >
      {children}
    </View>
  );
}

function ThemeSelector() {
  const C = useColors();
  const { mode, setMode } = useThemeMode();
  const { t } = useI18n();
  const [editorOpen, setEditorOpen] = useState(false);

  const options = [
    ['dark', t('themeDark')],
    ['light', t('themeLight')],
    ['system', t('themeSystem')],
    ['custom', t('themeCustom')],
  ];

  const editorTexts = {
    themeCustom: t('themeCustom'),
    themeEditTitle: t('themeEditTitle'),
    themePreview: t('themePreview'),
    themePresets: t('themePresets'),
    themeBase: t('themeBase'),
    themeColorBg: t('themeColorBg'),
    themeColorCard: t('themeColorCard'),
    themeColorAccent: t('themeColorAccent'),
    themeSave: t('save'),
    themeCancel: t('cancel'),
  };

  return (
    <View style={{ marginTop: 4 }}>
      <Text
        style={{
          color: C.text,
          fontWeight: '800',
          marginBottom: 9,
        }}
      >
        {t('appearanceTitle')}
      </Text>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {options.map(([value, label]) => {
          const active = mode === value;

          return (
            <Pressable
              key={value}
              onPress={() => setMode(value)}
              style={{
                flex: 1,
                paddingVertical: 11,
                paddingHorizontal: 4,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: active ? C.accentSoft : C.card,
                borderWidth: 1,
                borderColor: active ? C.accent : C.cardBorder,
              }}
            >
              <Text
                style={{
                  color: active ? C.accentText : C.textMuted,
                  fontSize: 12,
                  fontWeight: '800',
                  textAlign: 'center',
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {mode === 'custom' && (
        <Pressable
          onPress={() => setEditorOpen(true)}
          style={{
            marginTop: 8,
            paddingVertical: 11,
            borderRadius: 10,
            alignItems: 'center',
            backgroundColor: C.card,
            borderWidth: 1,
            borderColor: C.cardBorder,
          }}
        >
          <Text
            style={{
              color: C.accentText,
              fontSize: 12,
              fontWeight: '800',
            }}
          >
            {t('themeEditTitle')}
          </Text>
        </Pressable>
      )}

      <ThemeEditorModal
        visible={editorOpen}
        onClose={() => setEditorOpen(false)}
        L={editorTexts}
        baseDark={t('themeDark')}
        baseLight={t('themeLight')}
      />
    </View>
  );
}

function LanguageSelector() {
  const C = useColors();
  const { languageMode, language, languages, setLocale, t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      item =>
        item.nativeName.toLowerCase().includes(q) ||
        item.enName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [languages, query]);

  const currentLabel =
    languageMode === 'system'
      ? `${t('themeSystem')} (${language.nativeName})`
      : `${language.nativeName} (${language.enName})`;

  return (
    <View
      style={{
        marginTop: 16,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: C.cardBorder,
      }}
    >
      <Text
        style={{
          color: C.text,
          fontWeight: '800',
          marginBottom: 9,
        }}
      >
        {t('appLanguageTitle')}
      </Text>

      <Pressable
        onPress={() => setExpanded(prev => !prev)}
        style={{
          backgroundColor: C.background,
          borderColor: C.accent,
          borderWidth: 1,
          borderRadius: 11,
          padding: 13,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Text style={{ color: C.text, fontWeight: '700' }}>
          {currentLabel}
        </Text>
        <Text style={{ color: C.accentText, fontWeight: '800' }}>
          {expanded ? '▲' : '▼'}
        </Text>
      </Pressable>

      {expanded && (
        <View style={{ marginTop: 10 }}>
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder={t('appLanguageSearch')}
          />

          <View style={{ maxHeight: 230, marginTop: 8 }}>
            <ScrollView nestedScrollEnabled>
              <Pressable
                onPress={() => {
                  setLocale('system');
                  setExpanded(false);
                  setQuery('');
                }}
                style={{
                  padding: 11,
                  borderRadius: 9,
                  marginBottom: 5,
                  backgroundColor:
                    languageMode === 'system' ? C.accentSoft : C.background,
                  borderWidth: 1,
                  borderColor:
                    languageMode === 'system' ? C.accent : C.cardBorder,
                }}
              >
                <Text
                  style={{
                    color:
                      languageMode === 'system' ? C.accentText : C.text,
                    fontWeight: '700',
                  }}
                >
                  {t('themeSystem')} ({language.nativeName})
                  {languageMode === 'system' ? '  ✓' : ''}
                </Text>
              </Pressable>

              {filtered.map(item => {
                const active = languageMode === item.code;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => {
                      setLocale(item.code);
                      setExpanded(false);
                      setQuery('');
                    }}
                    style={{
                      padding: 11,
                      borderRadius: 9,
                      marginBottom: 5,
                      backgroundColor: active ? C.accentSoft : C.background,
                      borderWidth: 1,
                      borderColor: active ? C.accent : C.cardBorder,
                    }}
                  >
                    <Text
                      style={{
                        color: active ? C.accentText : C.text,
                        fontWeight: active ? '800' : '600',
                      }}
                    >
                      {item.nativeName} · {item.enName}
                      {active ? '  ✓' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
}
function MarketingApp() {
  const C = useColors();
  const { t } = useI18n();

  const tabs = [
    ['home', t('tabHome'), '⌂'],
    ['brands', t('tabBrands'), '◇'],
    ['projects', t('tabProjects'), '▣'],
    ['create', t('tabCreate'), '＋'],
    ['video', t('tabVideo'), '▶'],
    ['ai', t('tabAi'), '⚙'],
  ];

  const [tab, setTab] = useState('home');
  const [data, setData] = useState(initial);
  const [brand, setBrand] = useState('');
  const [brandDescription, setBrandDescription] = useState('');
  const [editingBrandId, setEditingBrandId] = useState(null);
  const [projectBrandId, setProjectBrandId] = useState('');
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [ready, setReady] = useState(false);

  const [editingProjectId, setEditingProjectId] = useState(null);
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const value = await AsyncStorage.getItem('marketingos-data');

        if (value) {
          const parsed = JSON.parse(value);

          setData({
            brands: Array.isArray(parsed.brands)
              ? parsed.brands
              : initial.brands,
            projects: Array.isArray(parsed.projects)
              ? parsed.projects
              : [],
          });
        }
      } catch (error) {
        console.error('[MarketingOS] Loading error:', error);
      }

      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready) {
      AsyncStorage.setItem(
        'marketingos-data',
        JSON.stringify(data)
      ).catch(error => {
        console.error('[MarketingOS] Saving error:', error);
      });
    }
  }, [data, ready]);

  const saveBrand = () => {
    if (!brand.trim()) {
      Alert.alert(t('noticeTitle'), t('brandNamePlaceholder'));
      return;
    }

    const cleanDescription = brandDescription.trim();

    if (editingBrandId) {
      setData(current => ({
        ...current,
        brands: current.brands.map(item =>
          item.id === editingBrandId
            ? {
                ...item,
                name: brand.trim(),
                description: cleanDescription,
              }
            : item
        ),
      }));

      setEditingBrandId(null);
      setBrand('');
      setBrandDescription('');
      Alert.alert(t('savedTitle'), t('brandSaveChangesBtn'));
      return;
    }

    setData(current => ({
      ...current,
      brands: [
        ...current.brands,
        {
          id: String(Date.now()),
          name: brand.trim(),
          description: cleanDescription,
        },
      ],
    }));

    setBrand('');
    setBrandDescription('');
    Alert.alert(t('savedTitle'), t('brandSaveBtn'));
  };

  const editBrand = item => {
    setEditingBrandId(item.id);
    setBrand(item.name || '');
    setBrandDescription(item.description || '');
  };

  const cancelEditBrand = () => {
    setEditingBrandId(null);
    setBrand('');
    setBrandDescription('');
  };

  const deleteBrand = item => {
    Alert.alert(t('brandDeleteTitle'), t('brandDeleteConfirm'), [
      {
        text: t('cancel'),
        style: 'cancel',
      },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          setData(current => ({
            ...current,
            brands: current.brands.filter(
              brandItem => brandItem.id !== item.id
            ),
            projects: current.projects.map(project =>
              project.brandId === item.id
                ? { ...project, brandId: null }
                : project
            ),
          }));

          if (editingBrandId === item.id) {
            cancelEditBrand();
          }
          if (projectBrandId === item.id) {
            setProjectBrandId('');
          }
        },
      },
    ]);
  };
    const startNewProject = () => {
    setEditingProjectId(null);
    setName('');
    setGoal('');
    setProjectBrandId('');
    setTab('create');
  };

  const editProject = project => {
    setEditingProjectId(project.id);
    setName(project.name || '');
    setGoal(project.goal || '');
    setProjectBrandId(project.brandId || '');
    setTab('create');
  };

  const addProject = () => {
    if (!name.trim()) {
      Alert.alert(t('noticeTitle'), t('projectNamePlaceholder'));
      return;
    }

    if (editingProjectId) {
      setData(current => ({
        ...current,
        projects: current.projects.map(project =>
          project.id === editingProjectId
            ? {
                ...project,
                name: name.trim(),
                goal: goal.trim(),
                brandId: projectBrandId || null,
              }
            : project
        ),
      }));
    } else {
      const project = {
        id: String(Date.now()),
        name: name.trim(),
        goal: goal.trim(),
        brandId: projectBrandId || null,
      };

      setData(current => ({
        ...current,
        projects: [project, ...current.projects],
      }));
    }

    setName('');
    setGoal('');
    setProjectBrandId('');
    setEditingProjectId(null);
    setTab('projects');
  };

  const openProject = project => {
    setSelectedProject(project);
    setTab('video');
  };

  const deleteProject = project => {
    Alert.alert(t('projectDeleteTitle'), t('projectDeleteConfirm'), [
      {
        text: t('cancel'),
        style: 'cancel',
      },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          setData(current => ({
            ...current,
            projects: current.projects.filter(
              item => item.id !== project.id
            ),
          }));

          try {
            const stored = await AsyncStorage.getItem(
              '@marketingos_video_drafts'
            );

            const drafts = stored ? JSON.parse(stored) : [];

            const remaining = Array.isArray(drafts)
              ? drafts.filter(
                  draft =>
                    draft.projectId !== project.id &&
                    draft.id !== project.id
                )
              : [];

            await AsyncStorage.setItem(
              '@marketingos_video_drafts',
              JSON.stringify(remaining)
            );
          } catch (error) {
            console.error(
              '[MarketingOS] Draft deletion error:',
              error
            );
          }

          if (selectedProject?.id === project.id) {
            setSelectedProject(null);
            setTab('projects');
          }
        },
      },
    ]);
  };

  const handleSaveVideoDraft = draft => {
    if (!draft) return;

    const projectId = String(
      draft.projectId ||
        selectedProject?.id ||
        draft.id ||
        Date.now()
    );

    setData(current => {
      const existing = current.projects.find(
        project => project.id === projectId
      );

      const savedProject = {
        ...(existing || {}),
        ...(selectedProject?.id === projectId
          ? selectedProject
          : {}),
        id: projectId,
        name:
          existing?.name ||
          selectedProject?.name ||
          draft.title ||
          t('projectCreateHeading'),
        goal:
          existing?.goal ||
          selectedProject?.goal ||
          draft.goal ||
          '',
        brandId:
          existing?.brandId ||
          selectedProject?.brandId ||
          draft.brandId ||
          null,
        videoDraftId: projectId,
        videoDraft: {
          ...draft,
          projectId,
        },
        updatedAt: new Date().toISOString(),
      };

      return {
        ...current,
        projects: existing
          ? current.projects.map(project =>
              project.id === projectId
                ? savedProject
                : project
            )
          : [savedProject, ...current.projects],
      };
    });

    setSelectedProject(current =>
      current?.id === projectId
        ? {
            ...current,
            videoDraft: {
              ...draft,
              projectId,
            },
          }
        : current
    );
  };
    if (!ready) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={{
          flex: 1,
          backgroundColor: C.background,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <StatusBar
          barStyle={C.barStyle}
          backgroundColor={C.background}
        />

        <Text style={{ color: C.text }}>
          {t('loadingApp')}
        </Text>
      </SafeAreaView>
    );
  }

  if (tab === 'video') {
    return (
      <>
        <StatusBar
          barStyle={C.barStyle}
          backgroundColor={C.background}
        />

        <VideoStudioScreen
          initialProject={selectedProject}
          onBack={() => {
            setSelectedProject(null);
            setTab('projects');
          }}
          onSave={handleSaveVideoDraft}
        />
      </>
    );
  }

  if (tab === 'renderer-test') {
    return (
      <>
        <StatusBar
          barStyle={C.barStyle}
          backgroundColor={C.background}
        />

        <VideoRendererTestScreen
          onBack={() => setTab('video')}
        />
      </>
    );
  }

  if (tab === 'ai') {
    return (
      <>
        <StatusBar
          barStyle={C.barStyle}
          backgroundColor={C.background}
        />

        <AISettingsScreen
          onBack={() => setTab('home')}
        />
      </>
    );
  }

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{
        flex: 1,
        backgroundColor: C.background,
      }}
    >
      <StatusBar
        barStyle={C.barStyle}
        backgroundColor={C.background}
      />

      <View
        style={{
          paddingHorizontal: 18,
          paddingTop: 10,
          paddingBottom: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Image
          source={require('./assets/logo.png')}
          style={{
            width: 48,
            height: 48,
            resizeMode: 'contain',
          }}
        />

        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: C.textMuted,
              fontSize: 11,
              fontWeight: '800',
              letterSpacing: 2,
            }}
          >
            LINGUAFLOW AI
          </Text>

          <Text
            style={{
              color: C.text,
              fontSize: 23,
              fontWeight: '900',
            }}
          >
            MarketingOS AI
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingTop: 8,
          paddingBottom: 24,
        }}
      >
        {tab === 'home' && (
          <>
            <Card>
              <Text
                style={{
                  color: C.accent,
                  fontWeight: '800',
                  letterSpacing: 1,
                }}
              >
                {t('heroEyebrow')}
              </Text>

              <Text
                style={{
                  color: C.text,
                  fontSize: 27,
                  fontWeight: '900',
                  marginTop: 10,
                }}
              >
                {t('heroTitle')}
              </Text>

              <Text
                style={{
                  color: C.textMuted,
                  lineHeight: 22,
                  marginTop: 8,
                }}
              >
                {t('heroSubtitle')}
              </Text>

              <View style={{ marginTop: 18 }}>
                <Btn
                  title={t('newProjectBtn')}
                  onPress={startNewProject}
                />
              </View>
            </Card>

            <View
              style={{
                flexDirection: 'row',
                gap: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Card>
                  <Text style={{ color: C.textMuted }}>
                    {t('statBrands')}
                  </Text>

                  <Text
                    style={{
                      color: C.text,
                      fontSize: 27,
                      fontWeight: '900',
                    }}
                  >
                    {data.brands.length}
                  </Text>
                </Card>
              </View>

              <View style={{ flex: 1 }}>
                <Card>
                  <Text style={{ color: C.textMuted }}>
                    {t('statProjects')}
                  </Text>

                  <Text
                    style={{
                      color: C.text,
                      fontSize: 27,
                      fontWeight: '900',
                    }}
                  >
                    {data.projects.length}
                  </Text>
                </Card>
              </View>
            </View>

            <Text
              style={{
                color: C.text,
                fontSize: 20,
                fontWeight: '800',
                marginBottom: 12,
              }}
            >
              {t('workspacesTitle')}
            </Text>

            <Pressable onPress={() => setTab('brands')}>
              <Card>
                <Text style={{ color: C.text, fontWeight: '700' }}>
                  {t('ws01Title')}
                </Text>
                <Text style={{ color: C.textMuted, marginTop: 6 }}>
                  {t('ws01Desc')}
                </Text>
              </Card>
            </Pressable>

            <Pressable onPress={() => setTab('projects')}>
              <Card>
                <Text style={{ color: C.text, fontWeight: '700' }}>
                  {t('ws02Title')}
                </Text>
                <Text style={{ color: C.textMuted, marginTop: 6 }}>
                  {t('ws02Desc')}
                </Text>
              </Card>
            </Pressable>

            <Card>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                {t('ws03Title')}
              </Text>

              <View style={{ marginTop: 14 }}>
                <Btn
                  title={t('ws03Btn')}
                  onPress={() => {
                    setSelectedProject(null);
                    setTab('video');
                  }}
                />
              </View>
            </Card>

            <Pressable onPress={() => setTab('renderer-test')}>
              <Card>
                <Text style={{ color: C.text, fontWeight: '700' }}>
                  {t('ws04Title')}
                </Text>
                <Text style={{ color: C.textMuted, marginTop: 6 }}>
                  {t('ws04Desc')}
                </Text>
              </Card>
            </Pressable>

            <Card>
              <ThemeSelector />
              <LanguageSelector />
            </Card>
          </>
        )}
        {tab === 'projects' && (
          <>
            <Text
              style={{
                color: C.text,
                fontSize: 21,
                fontWeight: '900',
                marginBottom: 12,
              }}
            >
              {t('projectsHeading')}
            </Text>

            <View style={{ marginBottom: 12 }}>
              <Btn
                title={t('newProjectBtn')}
                onPress={startNewProject}
              />
            </View>

            {data.projects.length === 0 ? (
              <Card>
                <Text style={{ color: C.textMuted }}>
                  {t('projectsEmpty')}
                </Text>
              </Card>
            ) : (
              data.projects.map(project => (
                <Card key={project.id}>
                  <Text
                    style={{
                      color: C.text,
                      fontSize: 17,
                      fontWeight: '800',
                    }}
                  >
                    {project.name}
                  </Text>

                  <Text
                    style={{
                      color: C.textMuted,
                      marginTop: 6,
                    }}
                  >
                    {project.goal || t('projectGoalEmpty')}
                  </Text>

                  <Text
                    style={{
                      color: C.accent,
                      marginTop: 6,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {t('projectBrandLabel')}:{' '}
                    {data.brands.find(
                      item => item.id === project.brandId
                    )?.name || t('projectNoBrand')}
                  </Text>

                  <View style={{ marginTop: 14, gap: 9 }}>
                    <Btn
                      title={t('projectOpenStudioBtn')}
                      onPress={() => openProject(project)}
                    />
                    <Btn
                      title={t('projectEditBtn')}
                      secondary
                      onPress={() => editProject(project)}
                    />

                    <Pressable
                      onPress={() => deleteProject(project)}
                      style={{
                        padding: 12,
                        borderRadius: 11,
                        borderWidth: 1,
                        borderColor: C.danger || '#B94A48',
                        alignItems: 'center',
                      }}
                    >
                      <Text
                        style={{
                          color: C.danger || '#E06B68',
                          fontWeight: '800',
                        }}
                      >
                        {t('projectDeleteBtn')}
                      </Text>
                    </Pressable>
                  </View>
                </Card>
              ))
            )}
          </>
        )}

        {tab === 'brands' && (
          <>
            <Text
              style={{
                color: C.text,
                fontSize: 21,
                fontWeight: '900',
                marginBottom: 12,
              }}
            >
              {t('brandsHeading')}
            </Text>

            <Card>
              <Text style={{ color: C.text, fontWeight: '800' }}>
                {editingBrandId
                  ? t('brandEditTitle')
                  : t('brandNewTitle')}
              </Text>

              <Field
                value={brand}
                onChangeText={setBrand}
                placeholder={t('brandNamePlaceholder')}
              />

              <Field
                value={brandDescription}
                onChangeText={setBrandDescription}
                placeholder={t('brandDescPlaceholder')}
              />

              <View style={{ marginTop: 12, gap: 9 }}>
                <Btn
                  title={
                    editingBrandId
                      ? t('brandSaveChangesBtn')
                      : t('brandSaveBtn')
                  }
                  onPress={saveBrand}
                />

                {editingBrandId && (
                  <Btn
                    title={t('brandCancelEditBtn')}
                    secondary
                    onPress={cancelEditBrand}
                  />
                )}
              </View>
            </Card>

            {data.brands.map(item => {
              const brandProjects = data.projects.filter(
                project => project.brandId === item.id
              );

              const displayDesc =
                item.id === 'lingua' &&
                (!item.description || item.description === 'Sprachlern-App')
                  ? t('defaultBrandDesc')
                  : item.description;

              return (
                <Card key={item.id}>
                  <Text
                    style={{
                      color: C.text,
                      fontSize: 17,
                      fontWeight: '800',
                    }}
                  >
                    {item.name}
                  </Text>

                  {displayDesc ? (
                    <Text
                      style={{
                        color: C.textMuted,
                        marginTop: 5,
                      }}
                    >
                      {displayDesc}
                    </Text>
                  ) : null}

                  <View style={{ marginTop: 12, gap: 9 }}>
                    <Btn
                      title={t('brandEditBtn')}
                      secondary
                      onPress={() => editBrand(item)}
                    />

                    <Pressable
                      onPress={() => deleteBrand(item)}
                      style={{
                        padding: 12,
                        borderRadius: 11,
                        borderWidth: 1,
                        borderColor: C.danger || '#B94A48',
                        alignItems: 'center',
                      }}
                    >
                      <Text
                        style={{
                          color: C.danger || '#E06B68',
                          fontWeight: '800',
                        }}
                      >
                        {t('brandDeleteBtn')}
                      </Text>
                    </Pressable>
                  </View>

                  <Text
                    style={{
                      color: C.accent,
                      fontWeight: '800',
                      marginTop: 14,
                      marginBottom: 8,
                    }}
                  >
                    {t('brandLinkedProjects')} ({brandProjects.length})
                  </Text>

                  {brandProjects.length === 0 ? (
                    <Text style={{ color: C.textMuted }}>
                      {t('brandNoProjects')}
                    </Text>
                  ) : (
                    brandProjects.map(project => (
                      <View
                        key={project.id}
                        style={{
                          paddingVertical: 10,
                          borderTopWidth: 1,
                          borderTopColor: C.cardBorder,
                        }}
                      >
                        <Text
                          style={{
                            color: C.text,
                            fontWeight: '800',
                          }}
                        >
                          {project.name}
                        </Text>
                        <Text
                          style={{
                            color: C.textMuted,
                            marginTop: 3,
                          }}
                        >
                          {project.goal || t('projectGoalEmpty')}
                        </Text>
                        <View style={{ marginTop: 9, gap: 8 }}>
                          <Btn
                            title={t('projectOpenStudioBtn')}
                            onPress={() => openProject(project)}
                          />
                          <Btn
                            title={t('projectEditBtn')}
                            secondary
                            onPress={() => editProject(project)}
                          />
                        </View>
                      </View>
                    ))
                  )}
                </Card>
              );
            })}
            {data.projects.some(
              project =>
                !project.brandId ||
                !data.brands.some(
                  item => item.id === project.brandId
                )
            ) && (
              <Card>
                <Text
                  style={{ color: C.text, fontWeight: '800' }}
                >
                  {t('brandUnassignedTitle')}
                </Text>
                {data.projects
                  .filter(
                    project =>
                      !project.brandId ||
                      !data.brands.some(
                        item => item.id === project.brandId
                      )
                  )
                  .map(project => (
                    <View
                      key={project.id}
                      style={{ marginTop: 10 }}
                    >
                      <Text
                        style={{
                          color: C.text,
                          fontWeight: '700',
                        }}
                      >
                        {project.name}
                      </Text>
                      <View style={{ marginTop: 8, gap: 8 }}>
                        <Btn
                          title={t('projectOpenStudioBtn')}
                          onPress={() => openProject(project)}
                        />
                        <Btn
                          title={t('projectEditBtn')}
                          secondary
                          onPress={() => editProject(project)}
                        />
                      </View>
                    </View>
                  ))}
              </Card>
            )}
          </>
        )}

        {tab === 'create' && (
          <>
            <Text
              style={{
                color: C.text,
                fontSize: 21,
                fontWeight: '900',
                marginBottom: 12,
              }}
            >
              {editingProjectId
                ? t('projectEditHeading')
                : t('projectCreateHeading')}
            </Text>

            <Card>
              <Text style={{ color: C.text, fontWeight: '800' }}>
                {t('projectNameLabel')}
              </Text>

              <Field
                value={name}
                onChangeText={setName}
                placeholder={t('projectNamePlaceholder')}
              />

              <Text
                style={{
                  color: C.text,
                  fontWeight: '800',
                  marginTop: 17,
                }}
              >
                {t('projectBrandAssignLabel')}
              </Text>

              <View style={{ marginTop: 9, gap: 8 }}>
                <Pressable
                  onPress={() => setProjectBrandId('')}
                  style={{
                    padding: 12,
                    borderRadius: 11,
                    borderWidth: 1,
                    borderColor: !projectBrandId ? C.accent : C.cardBorder,
                    backgroundColor: !projectBrandId ? C.accentSoft : C.background,
                  }}
                >
                  <Text style={{ color: !projectBrandId ? C.accentText : C.text }}>
                    {t('projectNoBrandOption')}
                  </Text>
                </Pressable>
                {data.brands.map(item => {
                  const active = projectBrandId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setProjectBrandId(item.id)}
                      style={{
                        padding: 12,
                        borderRadius: 11,
                        borderWidth: 1,
                        borderColor: active ? C.accent : C.cardBorder,
                        backgroundColor: active ? C.accentSoft : C.background,
                      }}
                    >
                      <Text style={{ color: active ? C.accentText : C.text, fontWeight: '700' }}>
                        {item.name}{active ? '  ✓' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text
                style={{
                  color: C.text,
                  fontWeight: '800',
                  marginTop: 17,
                }}
              >
                {t('projectGoalLabel')}
              </Text>

              <Field
                value={goal}
                onChangeText={setGoal}
                placeholder={t('projectGoalPlaceholder')}
              />

              <View style={{ marginTop: 17 }}>
                <Btn
                  title={
                    editingProjectId
                      ? t('brandSaveChangesBtn')
                      : t('projectCreateBtn')
                  }
                  onPress={addProject}
                />

                {editingProjectId && (
                  <View style={{ marginTop: 10 }}>
                    <Btn
                      title={t('brandCancelEditBtn')}
                      secondary
                      onPress={() => {
                        setEditingProjectId(null);
                        setName('');
                        setGoal('');
                        setProjectBrandId('');
                        setTab('projects');
                      }}
                    />
                  </View>
                )}
              </View>
            </Card>
          </>
        )}
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          backgroundColor: C.card,
          borderTopColor: C.cardBorder,
          borderTopWidth: 1,
          paddingTop: 9,
          paddingBottom: 8,
          paddingHorizontal: 3,
        }}
      >
        {tabs.map(item => (
          <Pressable
            key={item[0]}
            onPress={() => setTab(item[0])}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 5,
            }}
          >
            <Text
              style={{
                fontSize: 19,
                color: tab === item[0] ? C.accent : C.textMuted,
              }}
            >
              {item[2]}
            </Text>

            <Text
              style={{
                fontSize: 9,
                color: tab === item[0] ? C.text : C.textMuted,
                marginTop: 3,
              }}
            >
              {item[1]}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <I18nProvider>
          <MarketingApp />
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
