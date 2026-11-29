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
  ['projects', 'Projekte', '▣'],
  ['brands', 'Marken', '◇'],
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
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [ready, setReady] = useState(false);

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

  const addBrand = () => {
    if (!brand.trim()) {
      Alert.alert('Hinweis', 'Bitte gib einen Markennamen ein.');
      return;
    }

    setData(current => ({
      ...current,
      brands: [
        ...current.brands,
        {
          id: String(Date.now()),
          name: brand.trim(),
          description: 'Eigene Marke',
        },
      ],
    }));

    setBrand('');

    Alert.alert('Gespeichert', 'Das Markenprofil wurde angelegt.');
  };

  const addProject = () => {
    if (!name.trim()) {
      Alert.alert('Hinweis', 'Bitte gib einen Projektnamen ein.');
      return;
    }

    setData(current => ({
      ...current,
      projects: [
        {
          id: String(Date.now()),
          name: name.trim(),
          goal: goal.trim(),
        },
        ...current.projects,
      ],
    }));

    setName('');
    setGoal('');
    setTab('projects');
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
          onBack={() => setTab('home')}
          onSave={() => {}}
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
                  onPress={() => setTab('create')}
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

            <Card>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                01  Projekt- und Markenverwaltung
              </Text>
            </Card>

            <Card>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                02  Social-Media-Inhaltsplanung
              </Text>
            </Card>

            <Card>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                03  Video-Skripte und Szenen
              </Text>

              <View style={{ marginTop: 14 }}>
                <Btn
                  title="Video Studio öffnen"
                  onPress={() => setTab('video')}
                />
              </View>

              <View style={{ marginTop: 10 }}>
                <Btn
                  title="Video-Renderer testen"
                  secondary
                  onPress={() => setTab('renderer-test')}
                />
              </View>
            </Card>

            <Card>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                04  Vorschau und Bearbeitung
              </Text>
            </Card>

            <Card>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                05  Videoexport
              </Text>
            </Card>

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

            {data.projects.length === 0 ? (
              <Card>
                <Text style={{ color: C.textMuted }}>
                  Noch keine Projekte angelegt.
                </Text>

                <View style={{ marginTop: 14 }}>
                  <Btn
                    title="Projekt erstellen"
                    onPress={() => setTab('create')}
                  />
                </View>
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
                Neue Marke hinzufügen
              </Text>

              <Field
                value={brand}
                onChangeText={setBrand}
                placeholder="Name deiner App oder Marke"
              />

              <View style={{ marginTop: 12 }}>
                <Btn
                  title="Marke speichern"
                  onPress={addBrand}
                />
              </View>
            </Card>

            {data.brands.map(item => (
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
              </Card>
            ))}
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
              Neues Projekt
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
                Ziel / Beschreibung
              </Text>

              <Field
                value={goal}
                onChangeText={setGoal}
                placeholder="Was möchtest du bewerben?"
              />

              <View style={{ marginTop: 17 }}>
                <Btn
                  title="Projekt anlegen"
                  onPress={addProject}
                />
              </View>
            </Card>

            <Card>
              <Text
                style={{
                  color: C.warnText,
                  fontWeight: '800',
                }}
              >
                Entwicklungsstand
              </Text>

              <Text
                style={{
                  color: C.textMuted,
                  lineHeight: 21,
                  marginTop: 7,
                }}
              >
                Dies ist das native Expo-/React-Native-Grundgerüst.
                KI-Generierung, Voiceover, Videoschnitt und
                Veröffentlichung werden schrittweise ergänzt.
              </Text>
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
