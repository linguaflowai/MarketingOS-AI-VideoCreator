package com.linguaflowai.marketingosai.videorenderer

import android.graphics.Matrix
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Effects
import androidx.media3.effect.MatrixTransformation
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Coroutine
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

@OptIn(UnstableApi::class)
class VideoRendererModule : Module() {

    override fun definition() = ModuleDefinition {
        Name("VideoRenderer")

        Function("getStatus") {
            "VideoRenderer with Media3 is ready"
        }

        // Bestehende Einzelbild-Funktion bleibt erhalten.
        AsyncFunction("createVideoFromImage") Coroutine {
            imageUri: String,
            durationSeconds: Int ->

            require(imageUri.isNotBlank()) {
                "Die Bildadresse fehlt."
            }

            require(durationSeconds in 1..60) {
                "Die Videodauer muss zwischen 1 und 60 Sekunden liegen."
            }

            val context = appContext.reactContext
                ?: throw IllegalStateException(
                    "Android-Kontext ist nicht verfügbar."
                )

            val mediaItem = MediaItem.Builder()
                .setUri(Uri.parse(imageUri))
                .setImageDurationMs(durationSeconds * 1000L)
                .build()

            val editedMediaItem = EditedMediaItem.Builder(mediaItem)
                .setFrameRate(30)
                .build()

            val sequence =
                EditedMediaItemSequence.withAudioAndVideoFrom(
                    listOf(editedMediaItem)
                )

            val composition = Composition.Builder(
                listOf(sequence)
            ).build()

            exportComposition(context, composition)
        }

        // Neue Funktion: mehrere Bilder mit animierter Kamerabewegung.
        AsyncFunction("createVideoFromImages") Coroutine {
            imageUris: List<String>,
            secondsPerImage: Int,
            format: String ->

            require(imageUris.isNotEmpty()) {
                "Bitte wähle mindestens ein Bild aus."
            }

            require(imageUris.size <= 8) {
                "Es können maximal acht Screenshots verarbeitet werden."
            }

            require(imageUris.all { it.isNotBlank() }) {
                "Mindestens eine Bildadresse ist ungültig."
            }

            require(secondsPerImage in 2..15) {
                "Die Anzeigedauer muss zwischen 2 und 15 Sekunden liegen."
            }

            val context = appContext.reactContext
                ?: throw IllegalStateException(
                    "Android-Kontext ist nicht verfügbar."
                )

            val dimensions = when (format) {
                "portrait" -> Pair(1080, 1920)
                "landscape" -> Pair(1920, 1080)
                "feed" -> Pair(1080, 1350)
                else -> throw IllegalArgumentException(
                    "Unbekanntes Videoformat: $format"
                )
            }

            val width = dimensions.first
            val height = dimensions.second

            val presentation = Presentation.createForWidthAndHeight(
                width,
                height,
                Presentation.LAYOUT_SCALE_TO_FIT
            )

            val editedItems = imageUris.mapIndexed { index, imageUri ->

                val mediaItem = MediaItem.Builder()
                    .setUri(Uri.parse(imageUri))
                    .setImageDurationMs(secondsPerImage * 1000L)
                    .build()

                val zoomEffect = createCameraMovement(
                    durationSeconds = secondsPerImage,
                    direction = if (index % 2 == 0) 1f else -1f
                )

                val effects = Effects(
                    emptyList(),
                    listOf(presentation, zoomEffect)
                )

                EditedMediaItem.Builder(mediaItem)
                    .setFrameRate(30)
                    .setEffects(effects)
                    .build()
            }

            val videoSequence =
                EditedMediaItemSequence.withAudioAndVideoFrom(
                    editedItems
                )

            val composition = Composition.Builder(
                listOf(videoSequence)
            ).build()

            exportComposition(context, composition)
        }
    }
        /**
     * Erzeugt eine langsame, gleichmäßige Kamerabewegung.
     * Die Originalbilddatei wird dabei nicht verändert.
     */
    private fun createCameraMovement(
        durationSeconds: Int,
        direction: Float
    ): MatrixTransformation {

        val durationUs = durationSeconds * 1_000_000L

        return MatrixTransformation { presentationTimeUs ->

            val progress = (
                presentationTimeUs.toFloat() / durationUs.toFloat()
            ).coerceIn(0f, 1f)

            // Dezenter Zoom von 1,00 auf 1,08.
            val scale = 1f + (0.08f * progress)

            // Abwechselnde horizontale Kamerabewegung.
            val horizontalMovement =
                direction * 0.025f * progress

            Matrix().apply {
                postScale(scale, scale)
                postTranslate(horizontalMovement, 0f)
            }
        }
    }

    /**
     * Exportiert eine vollständige Media3-Composition als MP4.
     */
    private suspend fun exportComposition(
        context: android.content.Context,
        composition: Composition
    ): String {

        return withContext(Dispatchers.Main.immediate) {

            val outputFile = File(
                context.cacheDir,
                "marketingos_${System.currentTimeMillis()}.mp4"
            )

            try {
                suspendCancellableCoroutine<String> { continuation ->

                    val transformer = Transformer.Builder(context)
                        .addListener(
                            object : Transformer.Listener {

                                override fun onCompleted(
                                    composition: Composition,
                                    exportResult: ExportResult
                                ) {
                                    if (continuation.isActive) {
                                        continuation.resume(
                                            outputFile.absolutePath
                                        )
                                    }
                                }

                                override fun onError(
                                    composition: Composition,
                                    exportResult: ExportResult,
                                    exportException: ExportException
                                ) {
                                    outputFile.delete()

                                    if (continuation.isActive) {
                                        continuation.resumeWithException(
                                            exportException
                                        )
                                    }
                                }
                            }
                        )
                        .build()

                    continuation.invokeOnCancellation {
                        transformer.cancel()
                        outputFile.delete()
                    }

                    transformer.start(
                        composition,
                        outputFile.absolutePath
                    )
                }
            } catch (error: Exception) {
                outputFile.delete()
                throw error
            }
        }
    }
}
