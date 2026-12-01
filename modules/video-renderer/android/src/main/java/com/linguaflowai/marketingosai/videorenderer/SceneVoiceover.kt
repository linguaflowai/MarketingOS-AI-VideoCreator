package com.linguaflowai.marketingosai.videorenderer

import android.content.Context
import android.media.AudioAttributes
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.os.Bundle
import java.io.File
import java.util.Locale
import java.util.UUID
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

internal object SceneVoiceover {

    data class SceneText(
        val sceneIndex: Int,
        val text: String
    )

    data class AudioFile(
        val sceneIndex: Int,
        val file: File
    )

    suspend fun synthesize(
        context: Context,
        scenes: List<SceneText>,
        languageTag: String,
        speechRate: Float = 1.0f,
        pitch: Float = 1.0f
    ): List<AudioFile> {
        require(scenes.isNotEmpty()) {
            "Es wurden keine Szenentexte übergeben."
        }
        require(languageTag.isNotBlank()) {
            "Die Sprache für die Sprachaufnahme fehlt."
        }
        require(speechRate in 0.75f..1.25f) {
            "Die Sprechgeschwindigkeit muss zwischen 0,75 und 1,25 liegen."
        }
        require(pitch in 0.8f..1.2f) {
            "Die Stimmhöhe muss zwischen 0,8 und 1,2 liegen."
        }

        val validScenes = scenes.filter { it.text.isNotBlank() }
        if (validScenes.isEmpty()) return emptyList()

        val locale = Locale.forLanguageTag(languageTag)
        require(locale.language.isNotBlank() && locale.language != "und") {
            "Der Sprachcode '$languageTag' ist ungültig."
        }

        val outputDirectory = File(
            context.cacheDir,
            "marketingos_voiceovers/${UUID.randomUUID()}"
        )

        if (!outputDirectory.mkdirs() && !outputDirectory.isDirectory) {
            throw IllegalStateException(
                "Der temporäre Ordner für Sprachdateien konnte nicht angelegt werden."
            )
        }

        val engine = createEngine(context)
        val generatedFiles = mutableListOf<AudioFile>()

        try {
            val languageStatus = engine.setLanguage(locale)
            if (
                languageStatus == TextToSpeech.LANG_MISSING_DATA ||
                languageStatus == TextToSpeech.LANG_NOT_SUPPORTED
            ) {
                throw IllegalStateException(
                    "Die Android-TTS-Stimme für '$languageTag' ist nicht installiert oder nicht verfügbar."
                )
            }

            engine.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
            )
            engine.setSpeechRate(speechRate)
            engine.setPitch(pitch)

            validScenes.forEachIndexed { index, scene ->
                val outputFile = File(
                    outputDirectory,
                    "scene_${scene.sceneIndex.toString().padStart(2, '0')}.wav"
                )

                synthesizeOne(
                    engine = engine,
                    text = scene.text.trim(),
                    outputFile = outputFile,
                    utteranceId = "marketingos_${index}_${UUID.randomUUID()}"
                )

                if (!outputFile.exists() || outputFile.length() <= 44L) {
                    throw IllegalStateException(
                        "Android-TTS hat für Szene ${scene.sceneIndex + 1} keine gültige Audiodatei erzeugt."
                    )
                }

                generatedFiles.add(
                    AudioFile(
                        sceneIndex = scene.sceneIndex,
                        file = outputFile
                    )
                )
            }

            return generatedFiles
        } catch (error: Exception) {
            outputDirectory.deleteRecursively()
            throw error
        } finally {
            engine.stop()
            engine.shutdown()
        }
    }

    private suspend fun createEngine(
        context: Context
    ): TextToSpeech {
        return suspendCancellableCoroutine { continuation ->
            var engine: TextToSpeech? = null

            engine = TextToSpeech(context.applicationContext) { status ->
                if (!continuation.isActive) {
                    engine?.shutdown()
                    return@TextToSpeech
                }

                if (status == TextToSpeech.SUCCESS) {
                    continuation.resume(engine!!)
                } else {
                    engine?.shutdown()
                    continuation.resumeWithException(
                        IllegalStateException(
                            "Die Android-Sprachausgabe konnte nicht initialisiert werden."
                        )
                    )
                }
            }

            continuation.invokeOnCancellation {
                engine?.shutdown()
            }
        }
    }

    private suspend fun synthesizeOne(
        engine: TextToSpeech,
        text: String,
        outputFile: File,
        utteranceId: String
    ) {
        suspendCancellableCoroutine<Unit> { continuation ->
            engine.setOnUtteranceProgressListener(
                object : UtteranceProgressListener() {
                    override fun onStart(id: String?) = Unit

                    override fun onDone(id: String?) {
                        if (id == utteranceId && continuation.isActive) {
                            continuation.resume(Unit)
                        }
                    }

                    @Deprecated("Deprecated in Android API")
                    override fun onError(id: String?) {
                        if (id == utteranceId && continuation.isActive) {
                            continuation.resumeWithException(
                                IllegalStateException(
                                    "Android-TTS konnte eine Szene nicht synthetisieren."
                                )
                            )
                        }
                    }

                    override fun onError(id: String?, errorCode: Int) {
                        if (id == utteranceId && continuation.isActive) {
                            continuation.resumeWithException(
                                IllegalStateException(
                                    "Android-TTS-Fehler bei der Sprachsynthese (Code $errorCode)."
                                )
                            )
                        }
                    }
                }
            )

            val result = engine.synthesizeToFile(
                text,
                Bundle(),
                outputFile,
                utteranceId
            )

            if (result == TextToSpeech.ERROR && continuation.isActive) {
                continuation.resumeWithException(
                    IllegalStateException(
                        "Android hat die Sprachsynthese für eine Szene abgelehnt."
                    )
                )
            }

            continuation.invokeOnCancellation {
                outputFile.delete()
            }
        }
    }
}
