import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import * as FileSystem from 'expo-file-system/legacy';
import { createVideoFromImage } from '../services/video/videoRenderer';

const SAF = FileSystem.StorageAccessFramework;

const IMAGE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
];

function getName(uri) {
  try {
    const decoded = decodeURIComponent(uri);
    return decoded.split('/').pop()?.split(':').pop() || 'Datei';
  } catch {
    return 'Datei';
  }
}

export default function VideoRendererTestScreen({ onBack }) {
  const [folderStack, setFolderStack] = useState([]);
  const [entries, setEntries] = useState([]);
  const [selectedImages, setSelectedImages] = useState([]);
  const [duration, setDuration] = useState('5');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [outputPath, setOutputPath] = useState('');

  const currentFolder = folderStack[folderStack.length - 1];

  async function loadFolder(uri, name) {
    setLoading(true);
    setEntries([]);
    setSelectedImages([]);
    setOutputPath('');

    try {
      const fileUris = await SAF.readDirectoryAsync(uri);

      const results = await Promise.all(
        fileUris.map(async (fileUri) => {
          try {
            const info = await FileSystem.getInfoAsync(fileUri);
            const fileName = getName(fileUri);

            if (info.isDirectory) {
              return {
                uri: fileUri,
                name: fileName,
                isDirectory: true,
              };
            }

            const lowerName = fileName.toLowerCase();
            const isImage = IMAGE_EXTENSIONS.some(
              extension => lowerName.endsWith(extension)
            );

            if (isImage) {
              return {
                uri: fileUri,
                name: fileName,
                isDirectory: false,
              };
            }

            return null;
          } catch {
            return null;
          }
        })
      );

      const validEntries = results
        .filter(Boolean)
        .sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) {
            return a.isDirectory ? -1 : 1;
          }

          return a.name.localeCompare(b.name);
        });

      setEntries(validEntries);

      setFolderStack(previous => [
        ...previous,
        { uri, name },
      ]);
    } catch (error) {
      Alert.alert(
        'Ordner konnte nicht geöffnet werden',
        error?.message || 'Bitte überprüfe den Ordnerzugriff.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function chooseRootFolder() {
    if (Platform.OS !== 'android') {
      Alert.alert(
        'Nicht verfügbar',
        'Der Ordnerzugriff ist derzeit für Android vorgesehen.'
      );
      return;
    }

    try {
      const permission =
        await SAF.requestDirectoryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Kein Zugriff',
          'Du hast keinen Ordner freigegeben.'
        );
        return;
      }

      setFolderStack([]);

      await loadFolder(
        permission.directoryUri,
        'Ausgewählter Hauptordner'
      );
    } catch (error) {
      Alert.alert(
        'Fehler',
        error?.message || 'Der Ordner konnte nicht ausgewählt werden.'
      );
    }
  }

  async function openFolder(entry) {
    if (!entry.isDirectory) return;

    await loadFolder(entry.uri, entry.name);
  }

  function goBackFolder() {
    if (folderStack.length <= 1) return;

    const newStack = folderStack.slice(0, -1);
    const previousFolder = newStack[newStack.length - 1];

    setFolderStack(newStack);
    setSelectedImages([]);
    setOutputPath([]);
    loadExistingFolder(previousFolder.uri);
  }

  async function loadExistingFolder(uri) {
    setLoading(true);
    setEntries([]);

    try {
      const fileUris = await SAF.readDirectoryAsync(uri);

      const results = await Promise.all(
        fileUris.map(async (fileUri) => {
          try {
            const info = await FileSystem.getInfoAsync(fileUri);
            const fileName = getName(fileUri);

            if (info.isDirectory) {
              return {
                uri: fileUri,
                name: fileName,
                isDirectory: true,
              };
            }

            const lowerName = fileName.toLowerCase();

            if (
              IMAGE_EXTENSIONS.some(extension =>
                lowerName.endsWith(extension)
              )
            ) {
              return {
                uri: fileUri,
                name: fileName,
                isDirectory: false,
              };
            }

            return null;
          } catch {
            return null;
          }
        })
      );

      setEntries(
        results.filter(Boolean).sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) {
            return a.isDirectory ? -1 : 1;
          }

          return a.name.localeCompare(b.name);
        })
      );
    } catch (error) {
      Alert.alert('Fehler', error?.message || 'Ordner nicht lesbar.');
    } finally {
      setLoading(false);
    }
  }

  function toggleImage(entry) {
    setOutputPath('');

    setSelectedImages(previous => {
      const exists = previous.some(item => item.uri === entry.uri);

      if (exists) {
        return previous.filter(item => item.uri !== entry.uri);
      }

      if (previous.length >= 8) {
        Alert.alert(
          'Maximal 8 Bilder',
          'Für ein Video kannst du bis zu acht Screenshots auswählen.'
        );
        return previous;
      }

      return [...previous, entry];
    });
  }

  async function createTestVideo() {
    if (selectedImages.length === 0) {
      Alert.alert('Hinweis', 'Bitte wähle zuerst ein Bild aus.');
      return;
    }

    const seconds = Number(duration);

    if (
      !Number.isInteger(seconds) ||
      seconds < 1 ||
      seconds > 60
    ) {
      Alert.alert(
        'Ungültige Dauer',
        'Bitte gib eine Dauer zwischen 1 und 60 Sekunden ein.'
      );
      return;
    }

    setCreating(true);
    setOutputPath('');

    try {
      const result = await createVideoFromImage(
        selectedImages[0].uri,
        seconds
      );

      setOutputPath(result);

      Alert.alert(
        'MP4 erstellt',
        'Der Einzelbild-Test wurde erfolgreich abgeschlossen.'
      );
    } catch (error) {
      Alert.alert(
        'Videoerstellung fehlgeschlagen',
        error?.message || 'Unbekannter Fehler'
      );
    } finally {
      setCreating(false);
    }
  }

  function renderEntry(entry) {
    const selected = selectedImages.some(
      item => item.uri === entry.uri
    );

    return (
      <Pressable
        key={entry.uri}
        style={[
          styles.entry,
          selected && styles.selectedEntry,
        ]}
        onPress={() =>
          entry.isDirectory
            ? openFolder(entry)
            : toggleImage(entry)
        }
      >
        {entry.isDirectory ? (
          <View style={styles.folderIcon}>
            <Text style={styles.folderEmoji}>Ordner</Text>
          </View>
        ) : (
          <Image
            source={{ uri: entry.uri }}
            style={styles.thumbnail}
            resizeMode="cover"
          />
        )}

        <View style={styles.entryText}>
          <Text style={styles.entryName} numberOfLines={2}>
            {entry.name}
          </Text>

          <Text style={styles.entryType}>
            {entry.isDirectory
              ? 'Ordner öffnen'
              : selected
                ? 'Ausgewählt'
                : 'Bild auswählen'}
          </Text>
        </View>

        <Text style={styles.entryAction}>
          {entry.isDirectory ? '›' : selected ? '✓' : '+'}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={onBack}
          >
            <Text style={styles.backText}>‹ Zurück</Text>
          </Pressable>

          <Text style={styles.title}>
            Video-Renderer Test
          </Text>

          <Text style={styles.subtitle}>
            Screenshots direkt aus deinen Android-Ordnern auswählen
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            1. Screenshot-Ordner öffnen
          </Text>

          <Text style={styles.description}>
            Wähle deinen Hauptordner im internen Speicher aus.
            Danach kannst du darin zu den einzelnen Sprachordnern
            navigieren.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={chooseRootFolder}
            disabled={loading || creating}
          >
            <Text style={styles.primaryButtonText}>
              Android-Dateimanager öffnen
            </Text>
          </Pressable>

          {currentFolder && (
            <View style={styles.folderInfo}>
              <Text style={styles.folderLabel}>
                Aktueller Ordner
              </Text>
              <Text style={styles.folderName}>
                {currentFolder.name}
              </Text>
            </View>
          )}
        </View>

        {folderStack.length > 0 && (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                2. Ordner und Bilder
              </Text>

              {folderStack.length > 1 && (
                <Pressable onPress={goBackFolder}>
                  <Text style={styles.linkText}>
                    Zurück zum Ordner
                  </Text>
                </Pressable>
              )}
            </View>

            <Text style={styles.description}>
              Öffne deinen Sprachordner und markiere bis zu
              acht Screenshots.
            </Text>

            {loading ? (
              <ActivityIndicator
                size="large"
                color="#58A6FF"
                style={styles.loader}
              />
            ) : entries.length === 0 ? (
              <Text style={styles.emptyText}>
                Keine Unterordner oder unterstützten Bilder
                in diesem Ordner gefunden.
              </Text>
            ) : (
              entries.map(renderEntry)
            )}

            <Text style={styles.selectionCount}>
              {selectedImages.length} von 8 Bildern ausgewählt
            </Text>
          </View>
        )}

        {selectedImages.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              3. MP4-Einzelbild-Test
            </Text>

            <Text style={styles.description}>
              Für den ersten technischen Test wird das zuerst
              ausgewählte Bild als Videoclip verwendet.
              Die weiteren Bilder bleiben für den späteren
              Mehrbild-Export ausgewählt.
            </Text>

            <Text style={styles.inputLabel}>
              Videodauer in Sekunden
            </Text>

            <TextInput
              style={styles.input}
              value={duration}
              onChangeText={setDuration}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="5"
              placeholderTextColor="#8B95A7"
            />

            <Pressable
              style={[
                styles.primaryButton,
                creating && styles.disabledButton,
              ]}
              onPress={createTestVideo}
              disabled={creating}
            >
              {creating ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  MP4-Test erstellen
                </Text>
              )}
            </Pressable>

            {outputPath !== '' && (
              <View style={styles.resultBox}>
                <Text style={styles.resultTitle}>
                  MP4 erfolgreich erstellt
                </Text>
                <Text style={styles.resultPath}>
                  {outputPath}
                </Text>
                <Text style={styles.resultNote}>
                  Die Datei liegt zunächst im internen
                  App-Cache. Der Export in deine Downloads
                  folgt in einem späteren Schritt.
                </Text>
              </View>
            )}
          </View>
        )}

        <Text style={styles.footer}>
          Der Zugriff gilt nur für den Ordner, den du Android
          ausdrücklich freigegeben hast.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050914',
  },
  content: {
    padding: 18,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 22,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#17243A',
    borderRadius: 10,
    marginBottom: 18,
  },
  backText: {
    color: '#A9CFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
  },
  subtitle: {
    color: '#A3AEC1',
    fontSize: 14,
    marginTop: 7,
    lineHeight: 21,
  },
  card: {
    backgroundColor: '#101B2D',
    borderColor: '#253650',
    borderWidth: 1,
    borderRadius: 17,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  description: {
    color: '#A3AEC1',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 15,
  },
  primaryButton: {
    minHeight: 49,
    backgroundColor: '#2878E5',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.6,
  },
  folderInfo: {
    marginTop: 15,
    padding: 12,
    backgroundColor: '#17243A',
    borderRadius: 10,
  },
  folderLabel: {
    color: '#8FA4C1',
    fontSize: 12,
  },
  folderName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  linkText: {
    color: '#65A8FF',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  loader: {
    marginVertical: 25,
  },
  emptyText: {
    color: '#A3AEC1',
    paddingVertical: 20,
    lineHeight: 21,
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17243A',
    borderRadius: 11,
    padding: 9,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#263750',
  },
  selectedEntry: {
    borderColor: '#3995FF',
    backgroundColor: '#193456',
  },
  folderIcon: {
    width: 58,
    height: 58,
    borderRadius: 9,
    backgroundColor: '#263B5B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderEmoji: {
    color: '#D5E5FF',
    fontSize: 11,
    fontWeight: '700',
  },
  thumbnail: {
    width: 58,
    height: 58,
    borderRadius: 9,
    backgroundColor: '#263750',
  },
  entryText: {
    flex: 1,
    marginLeft: 12,
  },
  entryName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  entryType: {
    color: '#8FA4C1',
    fontSize: 11,
    marginTop: 5,
  },
  entryAction: {
    color: '#65A8FF',
    fontSize: 24,
    fontWeight: '700',
    paddingHorizontal: 8,
  },
  selectionCount: {
    color: '#65A8FF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
  },
  inputLabel: {
    color: '#D6E0EF',
    fontSize: 13,
    marginBottom: 7,
  },
  input: {
    color: '#FFFFFF',
    backgroundColor: '#17243A',
    borderColor: '#344967',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 16,
    marginBottom: 8,
  },
  resultBox: {
    backgroundColor: '#153629',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#286348',
    padding: 13,
    marginTop: 15,
  },
  resultTitle: {
    color: '#9CE7BD',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 7,
  },
  resultPath: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 17,
  },
  resultNote: {
    color: '#B8D7C6',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 9,
  },
  footer: {
    color: '#7889A3',
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 5,
  },
});
