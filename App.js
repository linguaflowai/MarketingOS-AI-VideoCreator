
import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  StatusBar,
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import VideoStudioScreen from './src/screens/VideoStudioScreen';

const C = {
  bg: '#0B1020',
  panel: '#141C31',
  panel2: '#1B2741',
  line: '#293653',
  text: '#F4F7FF',
  muted: '#9AA8C2',
  accent: '#8B7CFF',
  cyan: '#42D6C5',
  orange: '#FFB86B',
};

const tabs = [
  ['home', 'Übersicht', '⌂'],
  ['projects', 'Projekte', '▣'],
  ['brands', 'Marken', '◇'],
  ['create', 'Erstellen', '＋'],
  ['video', 'Video Studio', '▶'],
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
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: secondary ? C.panel2 : C.accent,
        padding: 14,
        borderRadius: 13,
        alignItems: 'center',
        borderWidth: secondary ? 1 : 0,
        borderColor: C.line,
      }}
    >
      <Text style={{ color: C.text, fontWeight: '800' }}>
        {title}
      </Text>
    </Pressable>
  );
}

function Field({ value, onChangeText, placeholder }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={C.muted}
      style={{
        backgroundColor: '#0E1629',
        borderColor: C.line,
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
  return (
    <View
      style={{
        backgroundColor: C.panel,
        borderColor: C.line,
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

function App() {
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

    Alert.alert(
      'Gespeichert',
      'Das Markenprofil wurde angelegt.'
    );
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
        style={{
          flex: 1,
          backgroundColor: C.bg,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <StatusBar barStyle="light-content" />
        <Text style={{ color: C.text }}>
          MarketingOS AI wird geladen...
        </Text>
      </SafeAreaView>
    );
  }

  if (tab === 'video') {
    return (
      <VideoStudioScreen
        onBack={() => setTab('home')}
        onSave={() => {}}
      />
    );
  }

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: C.bg,
      }}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={C.bg}
      />

      <View style={{ padding: 20, paddingBottom: 12 }}>
        <Text
          style={{
            color: C.muted,
            fontSize: 11,
            fontWeight: '800',
            letterSpacing: 2,
          }}
        >
          MARKETINGOS
        </Text>

        <Text
          style={{
            color: C.text,
            fontSize: 24,
            fontWeight: '900',
          }}
        >
          AI <Text style={{ color: C.accent }}>Studio</Text>
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingBottom: 25,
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
                  color: C.muted,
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
              <Card>
                <Text style={{ color: C.muted }}>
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

              <Card>
                <Text style={{ color: C.muted }}>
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
              <Text
                style={{
                  color: C.text,
                  fontWeight: '700',
                }}
              >
                01  Projekt- und Markenverwaltung
              </Text>
            </Card>

            <Card>
              <Text
                style={{
                  color: C.text,
                  fontWeight: '700',
                }}
              >
                02  Social-Media-Inhaltsplanung
              </Text>
            </Card>

            <Card>
              <Text
                style={{
                  color: C.text,
                  fontWeight: '700',
                }}
              >
                03  Video-Skripte und Szenen
              </Text>

              <View style={{ marginTop: 14 }}>
                <Btn
                  title="Video Studio öffnen"
                  onPress={() => setTab('video')}
                />
              </View>
            </Card>

            <Card>
              <Text
                style={{
                  color: C.text,
                  fontWeight: '700',
                }}
              >
                04  Vorschau und Bearbeitung
              </Text>
            </Card>

            <Card>
              <Text
                style={{
                  color: C.text,
                  fontWeight: '700',
                }}
              >
                05  Videoexport
              </Text>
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
                <Text style={{ color: C.muted }}>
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
                      color: C.muted,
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
              <Text
                style={{
                  color: C.text,
                  fontWeight: '800',
                }}
              >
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
                    color: C.muted,
                    marginTop: 5,
                  }}
                >
                  {item.description}
                </Text>
              </Card>
            ))}

            <Text
              style={{
                color: C.muted,
                fontSize: 12,
              }}
            >
              Deine eigenen Logos und Markenfarben fügen
              wir später ein.
            </Text>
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
              <Text
                style={{
                  color: C.text,
                  fontWeight: '800',
                }}
              >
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
                  color: C.orange,
                  fontWeight: '800',
                }}
              >
                Entwicklungsstand
              </Text>

              <Text
                style={{
                  color: C.muted,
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
          backgroundColor: '#0E1629',
          borderTopColor: C.line,
          borderTopWidth: 1,
          paddingVertical: 8,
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
                color: tab === item[0] ? C.accent : C.muted,
              }}
            >
              {item[2]}
            </Text>

            <Text
              style={{
                fontSize: 9,
                color: tab === item[0] ? C.text : C.muted,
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

export default App;
