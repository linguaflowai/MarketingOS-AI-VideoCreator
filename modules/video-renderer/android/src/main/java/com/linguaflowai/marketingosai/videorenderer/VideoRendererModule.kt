package com.linguaflowai.marketingosai.videorenderer

import android.content.ContentValues
import android.graphics.Matrix
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.MatrixTransformation
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Coroutine
import java.io.File
import java.io.FileInputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

@OptIn(UnstableApi::class)
class VideoRendererModule : Module() {

    override fun definition() = ModuleDefinition {
        Name("VideoRenderer")

        Function("getStatus") {
            "VideoRenderer Cinematic Motion Engine ready"
        }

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

            val effects = Effects(
                emptyList(),
                listOf(
                    createCameraMovement(
                        durationSeconds = durationSeconds,
                        sceneIndex = 0
                    )
                )
            )

            val editedMediaItem = EditedMediaItem.Builder(mediaItem)
                .setFrameRate(30)
                .setEffects(effects)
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

                val cameraEffect = createCameraMovement(
                    durationSeconds = secondsPerImage,
                    sceneIndex = index
                )

                val effects = Effects(
                    emptyList(),
                    listOf(presentation, cameraEffect)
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

        AsyncFunction("saveVideoToDownloads") Coroutine {
            videoPath: String ->

            require(videoPath.isNotBlank()) {
                "Der Pfad zur Videodatei fehlt."
            }

            val context = appContext.reactContext
                ?: throw IllegalStateException(
                    "Android-Kontext ist nicht verfügbar."
                )

            saveVideoToDownloads(context, videoPath)
        }
    }

    /**
     * Erstellt pro Szene eine eigene Kamerabewegung.
     *
     * Die Original-Screenshot-Pixel werden nicht verändert.
     * Die Bewegung wird ausschließlich beim Rendern angewendet.
     */
    private fun createCameraMovement(
        durationSeconds: Int,
        sceneIndex: Int
    ): MatrixTransformation {

        val durationUs = durationSeconds * 1_000_000L

        return MatrixTransformation { presentationTimeUs ->

            val rawProgress = (
                presentationTimeUs.toFloat() /
                    durationUs.toFloat()
            ).coerceIn(0f, 1f)

            // Smoothstep: weicher Start und weiches Ende.
            val progress =
                rawProgress * rawProgress *
                    (3f - 2f * rawProgress)

            val movement = when (sceneIndex % 8) {

                // Szene 1: Langsamer Zoom nach vorne.
                0 -> CameraMotion(
                    startScale = 1.02f,
                    endScale = 1.12f,
                    startX = -0.015f,
                    endX = 0.015f,
                    startY = 0f,
                    endY = 0f
                )

                // Szene 2: Zoom zurück mit seitlicher Fahrt.
                1 -> CameraMotion(
                    startScale = 1.12f,
                    endScale = 1.04f,
                    startX = 0.025f,
                    endX = -0.025f,
                    startY = 0f,
                    endY = 0f
                )

                // Szene 3: Kamerafahrt von links nach rechts.
                2 -> CameraMotion(
                    startScale = 1.09f,
                    endScale = 1.09f,
                    startX = -0.045f,
                    endX = 0.045f,
                    startY = 0f,
                    endY = 0f
                )

                // Szene 4: Vertikale Kamerafahrt.
                3 -> CameraMotion(
                    startScale = 1.10f,
                    endScale = 1.10f,
                    startX = 0f,
                    endX = 0f,
                    startY = 0.035f,
                    endY = -0.035f
                )

                // Szene 5: Diagonaler Zoom nach vorne.
                4 -> CameraMotion(
                    startScale = 1.03f,
                    endScale = 1.13f,
                    startX = -0.025f,
                    endX = 0.025f,
                    startY = 0.025f,
                    endY = -0.025f
                )

                // Szene 6: Diagonaler Zoom zurück.
                5 -> CameraMotion(
                    startScale = 1.13f,
                    endScale = 1.05f,
                    startX = 0.025f,
                    endX = -0.025f,
                    startY = -0.025f,
                    endY = 0.025f
                )

                // Szene 7: Langsame seitliche Fahrt.
                6 -> CameraMotion(
                    startScale = 1.07f,
                    endScale = 1.11f,
                    startX = 0.04f,
                    endX = -0.035f,
                    startY = 0f,
                    endY = 0.015f
                )

                // Szene 8: Ruhiger, zentraler Zoom.
                else -> CameraMotion(
                    startScale = 1.04f,
                    endScale = 1.14f,
                    startX = 0f,
                    endX = 0f,
                    startY = 0f,
                    endY = 0f
                )
            }

            val scale = interpolate(
                movement.startScale,
                movement.endScale,
                progress
            )

            val translateX = interpolate(
                movement.startX,
                movement.endX,
                progress
            )

            val translateY = interpolate(
                movement.startY,
                movement.endY,
                progress
            )

            Matrix().apply {
                postScale(scale, scale)
                postTranslate(translateX, translateY)
            }
        }
    }

    private fun interpolate(
        start: Float,
        end: Float,
        progress: Float
    ): Float {
        return start + (end - start) * progress
    }

    private data class CameraMotion(
        val startScale: Float,
        val endScale: Float,
        val startX: Float,
        val endX: Float,
        val startY: Float,
        val endY: Float
    )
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

    private suspend fun saveVideoToDownloads(
        context: android.content.Context,
        videoPath: String
    ): String {

        return withContext(Dispatchers.IO) {

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                throw IllegalStateException(
                    "Der automatische Downloads-Export benötigt Android 10 oder neuer."
                )
            }

            val sourceFile = File(videoPath)

            require(sourceFile.exists() && sourceFile.isFile) {
                "Die erzeugte MP4-Datei wurde im App-Cache nicht gefunden."
            }

            val resolver = context.contentResolver

            val fileName =
                "MarketingOS_${System.currentTimeMillis()}.mp4"

            val values = ContentValues().apply {
                put(
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    fileName
                )
                put(
                    MediaStore.MediaColumns.MIME_TYPE,
                    "video/mp4"
                )
                put(
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    "${Environment.DIRECTORY_DOWNLOADS}/MarketingOS AI"
                )
                put(
                    MediaStore.MediaColumns.IS_PENDING,
                    1
                )
            }

            val collection =
                MediaStore.Downloads.EXTERNAL_CONTENT_URI

            val destinationUri = resolver.insert(
                collection,
                values
            ) ?: throw IllegalStateException(
                "Android konnte die MP4-Datei nicht in Downloads anlegen."
            )

            try {
                FileInputStream(sourceFile).use { input ->
                    resolver.openOutputStream(
                        destinationUri,
                        "w"
                    )?.use { output ->
                        input.copyTo(output)
                    } ?: throw IllegalStateException(
                        "Die Zieldatei konnte nicht geöffnet werden."
                    )
                }

                val completedValues = ContentValues().apply {
                    put(
                        MediaStore.MediaColumns.IS_PENDING,
                        0
                    )
                }

                resolver.update(
                    destinationUri,
                    completedValues,
                    null,
                    null
                )

                destinationUri.toString()

            } catch (error: Exception) {
                resolver.delete(
                    destinationUri,
                    null,
                    null
                )
                throw error
            }
        }
    }
}
