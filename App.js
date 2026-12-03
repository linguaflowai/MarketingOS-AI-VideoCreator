import React, { useEffect, useState } from 'react';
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
  useColors,
  useThemeMode,
} from './src/theme/ThemeContext';

const tabs = [
  ['home', 'Übersicht', '⌂'],
  ['brands', 'Marken', '◇'],
  ['projects', 'Projekte', '▣'],
  ['create', 'Erstellen', '＋'],
  ['video', 'Video Studio', '▶'],
  ['ai', 'KI', '⚙'],
];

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
          color: secondary ? C.text : '#050914',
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

  const options = [
    ['dark', 'Dunkel'],
    ['light', 'Hell'],
    ['system', 'System'],
  ];

  return (
    <View style={{ marginTop: 12 }}>
      <Text
        style={{
          color: C.text,
          fontWeight: '800',
          marginBottom: 9,
        }}
      >
        Erscheinungsbild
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
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MarketingApp() {
  const C = useColors();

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
      Alert.alert('Hinweis', 'Bitte gib einen Markennamen ein.');
      return;
    }

    const cleanDescription =
      brandDescription.trim() || 'Eigene Marke';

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
      Alert.alert('Gespeichert', 'Die Änderungen an der Marke wurden gespeichert.');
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
    Alert.alert('Gespeichert', 'Das Markenprofil wurde angelegt.');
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
    const linkedProjects = data.projects.filter(
      project => project.brandId === item.id
    );

    const message =
      linkedProjects.length > 0
        ? `Möchtest du die Marke „${item.name}“ wirklich löschen? Die ${linkedProjects.length} verknüpften Projekte bleiben erhalten und werden keiner Marke mehr zugeordnet.`
        : `Möchtest du die Marke „${item.name}“ wirklich löschen?`;

    Alert.alert('Marke löschen', message, [
      {
        text: 'Abbrechen',
        style: 'cancel',
      },
      {
        text: 'Löschen',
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
      Alert.alert('Hinweis', 'Bitte gib einen Projektnamen ein.');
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
    Alert.alert(
      'Projekt löschen',
      'Möchtest du dieses Projekt einschließlich des gespeicherten Video-Entwurfs wirklich löschen?',
      [
        {
          text: 'Abbrechen',
          style: 'cancel',
        },
        {
          text: 'Löschen',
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
      ]
    );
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
          'Video-Projekt',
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
          MarketingOS AI wird geladen...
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
                DEIN MARKETING-ARBEITSPLATZ
              </Text>

              <Text
                style={{
                  color: C.text,
                  fontSize: 27,
                  fontWeight: '900',
                  marginTop: 10,
                }}
              >
                Ideen. Inhalte. Videos.
              </Text>

              <Text
                style={{
                  color: C.textMuted,
                  lineHeight: 22,
                  marginTop: 8,
                }}
              >
                Eine zentrale native App, um deine Apps und
                Projekte für Social Media vorzubereiten.
              </Text>

              <View style={{ marginTop: 18 }}>
                <Btn
                  title="Neues Projekt anlegen"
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
                    MARKEN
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
                    PROJEKTE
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
              Arbeitsbereiche
            </Text>

            <Pressable onPress={() => setTab('brands')}>
              <Card>
                <Text style={{ color: C.text, fontWeight: '700' }}>
                  01  Markenverwaltung
                </Text>
                <Text style={{ color: C.textMuted, marginTop: 6 }}>
                  Deine gespeicherten Markenprofile verwalten.
                </Text>
              </Card>
            </Pressable>

            <Pressable onPress={() => setTab('projects')}>
              <Card>
                <Text style={{ color: C.text, fontWeight: '700' }}>
                  02  Projekt- und Markenverwaltung
                </Text>
                <Text style={{ color: C.textMuted, marginTop: 6 }}>
                  Projekte öffnen, bearbeiten oder löschen.
                </Text>
              </Card>
            </Pressable>

            <Card>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                03  Video-Skripte und Szenen
              </Text>

              <View style={{ marginTop: 14 }}>
                <Btn
                  title="Video Studio öffnen"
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
                  04  Vorschau und Bearbeitung
                </Text>
                <Text style={{ color: C.textMuted, marginTop: 6 }}>
                  Renderer und Szenenbearbeitung öffnen.
                </Text>
              </Card>
            </Pressable>

            <Card>
              <ThemeSelector />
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
              Deine Projekte
            </Text>

            <View style={{ marginBottom: 12 }}>
              <Btn
                title="Neues Projekt anlegen"
                onPress={startNewProject}
              />
            </View>

            {data.projects.length === 0 ? (
              <Card>
                <Text style={{ color: C.textMuted }}>
                  Noch keine Projekte angelegt.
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
                    {project.goal || 'Keine Beschreibung'}
                  </Text>

                  <Text
                    style={{
                      color: C.accent,
                      marginTop: 6,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    Marke:{' '}
                    {data.brands.find(
                      item => item.id === project.brandId
                    )?.name || 'Noch keiner Marke zugeordnet'}
                  </Text>

                  <View style={{ marginTop: 14, gap: 9 }}>
                    <Btn
                      title="Projekt im Video Studio öffnen"
                      onPress={() => openProject(project)}
                    />
                    <Btn
                      title="Projekt bearbeiten"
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
                        Projekt löschen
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
              Markenprofile
            </Text>

            <Card>
              <Text style={{ color: C.text, fontWeight: '800' }}>
                {editingBrandId
                  ? 'Marke bearbeiten'
                  : 'Neue Marke hinzufügen'}
              </Text>

              <Field
                value={brand}
                onChangeText={setBrand}
                placeholder="Name deiner App oder Marke"
              />

              <Field
                value={brandDescription}
                onChangeText={setBrandDescription}
                placeholder="Kurze Beschreibung (optional)"
              />

              <View style={{ marginTop: 12, gap: 9 }}>
                <Btn
                  title={
                    editingBrandId
                      ? 'Änderungen speichern'
                      : 'Marke speichern'
                  }
                  onPress={saveBrand}
                />

                {editingBrandId && (
                  <Btn
                    title="Bearbeitung abbrechen"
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

                  <Text
                    style={{
                      color: C.textMuted,
                      marginTop: 5,
                    }}
                  >
                    {item.description}
                  </Text>

                  <View style={{ marginTop: 12, gap: 9 }}>
                    <Btn
                      title="Marke bearbeiten"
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
                        Marke löschen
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
                    Zugehörige Projekte ({brandProjects.length})
                  </Text>

                  {brandProjects.length === 0 ? (
                    <Text style={{ color: C.textMuted }}>
                      Dieser Marke sind noch keine Projekte zugeordnet.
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
                          {project.goal || 'Keine Beschreibung'}
                        </Text>
                        <View style={{ marginTop: 9, gap: 8 }}>
                          <Btn
                            title="Projekt öffnen"
                            onPress={() => openProject(project)}
                          />
                          <Btn
                            title="Projekt bearbeiten"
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
                  Noch keiner Marke zugeordnet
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
                          title="Projekt öffnen"
                          onPress={() => openProject(project)}
                        />
                        <Btn
                          title="Projekt bearbeiten"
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
                ? 'Projekt bearbeiten'
                : 'Neues Projekt'}
            </Text>

            <Card>
              <Text style={{ color: C.text, fontWeight: '800' }}>
                Projektname
              </Text>

              <Field
                value={name}
                onChangeText={setName}
                placeholder="z. B. Linguaflow Social Media"
              />

              <Text
                style={{
                  color: C.text,
                  fontWeight: '800',
                  marginTop: 17,
                }}
              >
                Zugehörige Marke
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
                    Keine Marke zuordnen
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
                Ziel / Beschreibung
              </Text>

              <Field
                value={goal}
                onChangeText={setGoal}
                placeholder="Was möchtest du bewerben?"
              />

              <View style={{ marginTop: 17 }}>
                <Btn
                  title={
                    editingProjectId
                      ? 'Änderungen speichern'
                      : 'Projekt anlegen'
                  }
                  onPress={addProject}
                />

                {editingProjectId && (
                  <View style={{ marginTop: 10 }}>
                    <Btn
                      title="Bearbeitung abbrechen"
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
        <MarketingApp />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
