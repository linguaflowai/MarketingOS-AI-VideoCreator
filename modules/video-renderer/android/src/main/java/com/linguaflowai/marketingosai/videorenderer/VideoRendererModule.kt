package com.linguaflowai.marketingosai.videorenderer

import android.content.ContentValues
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.MatrixTransformation
import androidx.media3.effect.OverlayEffect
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
            "VideoRenderer Cinematic Text Engine mit Szenen-Voiceover bereit"
        }

        // Einzelbild-Test ohne Textebene.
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
                        durationSeconds,
                        0
                    )
                )
            )

            val editedMediaItem =
                EditedMediaItem.Builder(mediaItem)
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

        // Bisherige Mehrbild-Funktion ohne Texte bleibt erhalten.
        AsyncFunction("createVideoFromImages") Coroutine {
            imageUris: List<String>,
            secondsPerImage: Int,
            format: String ->

            createMultiImageVideo(
                imageUris = imageUris,
                secondsPerImage = secondsPerImage,
                format = format,
                titles = emptyList(),
                subtitles = emptyList(),
                withText = false
            )
        }

        // Bisherige Mehrbild-Funktion mit animierten Textkarten bleibt erhalten.
        AsyncFunction("createVideoFromImagesWithText") Coroutine {
            imageUris: List<String>,
            secondsPerImage: Int,
            format: String,
            titles: List<String>,
            subtitles: List<String> ->

            require(titles.size == imageUris.size) {
                "Die Anzahl der Überschriften passt nicht zur Bildanzahl."
            }

            require(subtitles.size == imageUris.size) {
                "Die Anzahl der Untertitel passt nicht zur Bildanzahl."
            }

            createMultiImageVideo(
                imageUris = imageUris,
                secondsPerImage = secondsPerImage,
                format = format,
                titles = titles,
                subtitles = subtitles,
                withText = true
            )
        }

        // Animierte Szenen plus vier Sekunden Banner-Endkarte.
        AsyncFunction("createVideoFromImagesWithTextAndBanner") Coroutine {
            imageUris: List<String>,
            secondsPerImage: Int,
            format: String,
            titles: List<String>,
            subtitles: List<String>,
            bannerUri: String ->

            require(titles.size == imageUris.size) {
                "Die Anzahl der Überschriften passt nicht zur Bildanzahl."
            }

            require(subtitles.size == imageUris.size) {
                "Die Anzahl der Untertitel passt nicht zur Bildanzahl."
            }

            require(bannerUri.isNotBlank()) {
                "Die Banner-Adresse fehlt."
            }

            createMultiImageVideo(
                imageUris = imageUris,
                secondsPerImage = secondsPerImage,
                format = format,
                titles = titles,
                subtitles = subtitles,
                withText = true,
                bannerUri = bannerUri
            )
        }

        // Animierte Szenen, Banner und synchronisiertes TTS.
        AsyncFunction("createVideoFromImagesWithTextBannerAndVoiceover") Coroutine {
            imageUris: List<String>,
            secondsPerImage: Int,
            format: String,
            titles: List<String>,
            subtitles: List<String>,
            bannerUri: String,
            voiceTexts: List<String>,
            languageTag: String ->

            require(titles.size == imageUris.size) {
                "Die Anzahl der Überschriften passt nicht zur Bildanzahl."
            }

            require(subtitles.size == imageUris.size) {
                "Die Anzahl der Untertitel passt nicht zur Bildanzahl."
            }

            require(voiceTexts.size == imageUris.size) {
                "Für jeden Screenshot muss ein Sprechtext-Feld vorhanden sein."
            }

            require(bannerUri.isNotBlank()) {
                "Die Banner-Adresse fehlt."
            }

            require(languageTag.isNotBlank()) {
                "Der Sprachcode für die Sprachausgabe fehlt."
            }

            createMultiImageVideo(
                imageUris = imageUris,
                secondsPerImage = secondsPerImage,
                format = format,
                titles = titles,
                subtitles = subtitles,
                withText = true,
                bannerUri = bannerUri,
                voiceTexts = voiceTexts,
                languageTag = languageTag
            )
        }

        // Animierte Szenen und synchronisiertes TTS ohne Banner.
        AsyncFunction("createVideoFromImagesWithTextAndVoiceover") Coroutine {
            imageUris: List<String>,
            secondsPerImage: Int,
            format: String,
            titles: List<String>,
            subtitles: List<String>,
            voiceTexts: List<String>,
            languageTag: String ->

            require(titles.size == imageUris.size) {
                "Die Anzahl der Überschriften passt nicht zur Bildanzahl."
            }

            require(subtitles.size == imageUris.size) {
                "Die Anzahl der Untertitel passt nicht zur Bildanzahl."
            }

            require(voiceTexts.size == imageUris.size) {
                "Für jeden Screenshot muss ein Sprechtext-Feld vorhanden sein."
            }

            require(languageTag.isNotBlank()) {
                "Der Sprachcode für die Sprachausgabe fehlt."
            }

            createMultiImageVideo(
                imageUris = imageUris,
                secondsPerImage = secondsPerImage,
                format = format,
                titles = titles,
                subtitles = subtitles,
                withText = true,
                voiceTexts = voiceTexts,
                languageTag = languageTag
            )
        }

        // Export in den Android-Downloads-Ordner.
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
     * Gemeinsame Verarbeitung für Mehrbild-Videos.
     * Die Reihenfolge der Bilder bleibt unverändert.
     * Ein optionales Banner wird als letztes Element angehängt.
     *
     * voiceTexts und languageTag sind optional, damit die bisherigen
     * Renderfunktionen weiterhin unverändert funktionieren.
     */
    private suspend fun createMultiImageVideo(
        imageUris: List<String>,
        secondsPerImage: Int,
        format: String,
        titles: List<String>,
        subtitles: List<String>,
        withText: Boolean,
        bannerUri: String? = null,
        voiceTexts: List<String>? = null,
        languageTag: String? = null
    ): String {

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

        if (withText) {
            require(titles.size == imageUris.size) {
                "Die Anzahl der Überschriften passt nicht zur Bildanzahl."
            }

            require(subtitles.size == imageUris.size) {
                "Die Anzahl der Untertitel passt nicht zur Bildanzahl."
            }
        }

        if (voiceTexts != null) {
            require(voiceTexts.size == imageUris.size) {
                "Die Anzahl der Sprechtexte passt nicht zur Bildanzahl."
            }

            require(!languageTag.isNullOrBlank()) {
                "Der Sprachcode für die Sprachausgabe fehlt."
            }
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

            val videoEffects = mutableListOf<Effect>(
                presentation,
                cameraEffect
            )

            if (withText) {
                val lightScreenshot = isLightScreenshot(
                    context,
                    Uri.parse(imageUri)
                )

                val overlay = AnimatedSceneTextOverlay(
                    title = titles[index],
                    subtitle = subtitles[index],
                    durationSeconds = secondsPerImage,
                    isLightScreenshot = lightScreenshot
                )

                videoEffects.add(
                    OverlayEffect(listOf(overlay))
                )
            }

            val effects = Effects(
                emptyList(),
                videoEffects
            )

            EditedMediaItem.Builder(mediaItem)
                .setFrameRate(30)
                .setEffects(effects)
                .build()
        }
                // Die Banner-Endkarte wird nach allen Screenshots angehängt.
        val sequenceItems = editedItems.toMutableList()

        if (!bannerUri.isNullOrBlank()) {
            val bannerMediaItem = MediaItem.Builder()
                .setUri(Uri.parse(bannerUri))
                .setImageDurationMs(4_000L)
                .build()

            val bannerEffects = Effects(
                emptyList(),
                listOf(presentation)
            )

            val editedBanner = EditedMediaItem.Builder(bannerMediaItem)
                .setFrameRate(30)
                .setEffects(bannerEffects)
                .build()

            sequenceItems.add(editedBanner)
        }

        // Die Bildsequenz enthält ausschließlich Videodaten.
        // Die separate Voiceover-Sequenz liefert den Ton.
        val videoSequence =
            EditedMediaItemSequence.withVideoFrom(
                sequenceItems
            )

        // Ohne Sprechtexte bleibt das bisherige Renderverhalten erhalten.
        if (voiceTexts == null) {
            val composition = Composition.Builder(
                listOf(videoSequence)
            ).build()

            return exportComposition(context, composition)
        }

        val sceneTexts = voiceTexts.mapIndexedNotNull { index, text ->
            if (text.isBlank()) {
                null
            } else {
                SceneVoiceover.SceneText(
                    sceneIndex = index,
                    text = text.trim()
                )
            }
        }

        if (sceneTexts.isEmpty()) {
            val composition = Composition.Builder(
                listOf(videoSequence)
            ).build()

            return exportComposition(context, composition)
        }

        // STUFE 1: Sprachdateien mit Android TTS erzeugen.
        val voiceFiles = try {
            SceneVoiceover.synthesize(
                context = context,
                scenes = sceneTexts,
                languageTag = languageTag!!
            )
        } catch (error: Exception) {
            throw IllegalStateException(
                "STUFE 1 – TTS-SPRACHDATEIEN: " +
                    (error.message ?: error.javaClass.simpleName),
                error
            )
        }

        // STUFE 2: Sprachdateien zeitlich den Szenen zuordnen.
        val voiceSequence = try {
            VoiceoverTimeline.createSequence(
                sceneAudios = voiceFiles.map { audioFile ->
                    VoiceoverTimeline.SceneAudio(
                        sceneIndex = audioFile.sceneIndex,
                        file = audioFile.file
                    )
                },
                sceneCount = imageUris.size,
                secondsPerScene = secondsPerImage
            )
        } catch (error: Exception) {
            voiceFiles.firstOrNull()?.file?.parentFile
                ?.deleteRecursively()

            throw IllegalStateException(
                "STUFE 2 – AUDIO-ZEITLEISTE: " +
                    (error.message ?: error.javaClass.simpleName),
                error
            )
        }

        // STUFE 3: Video und Audiospur zu einer Komposition verbinden.
        val composition = try {
            Composition.Builder(
                listOf(
                    videoSequence,
                    voiceSequence
                )
            ).build()
        } catch (error: Exception) {
            voiceFiles.firstOrNull()?.file?.parentFile
                ?.deleteRecursively()

            throw IllegalStateException(
                "STUFE 3 – VIDEO/AUDIO-KOMPOSITION: " +
                    (error.message ?: error.javaClass.simpleName),
                error
            )
        }

        val voiceDirectory = voiceFiles
            .firstOrNull()
            ?.file
            ?.parentFile

        return try {
            exportComposition(context, composition)
        } catch (error: Exception) {
            throw IllegalStateException(
                "STUFE 4 – VIDEOEXPORT MIT SPRACHAUSGABE: " +
                    (error.message ?: error.javaClass.simpleName),
                error
            )
        } finally {
            voiceDirectory?.deleteRecursively()
        }
    }

    /**
     * Erkennt die durchschnittliche Helligkeit eines Screenshots.
     *
     * Das Bild wird dafür verkleinert eingelesen. Es wird nicht verändert
     * und nicht als zusätzliche Videoebene verwendet.
     *
     * Rückgabe:
     * true  = heller Screenshot
     * false = dunkler Screenshot oder Erkennungsfehler
     */
    private fun isLightScreenshot(
        context: android.content.Context,
        uri: Uri
    ): Boolean {

        return try {

            val bounds = BitmapFactory.Options().apply {
                inJustDecodeBounds = true
            }

            context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, bounds)
            }

            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                return false
            }

            var sampleSize = 1

            while (
                bounds.outWidth / sampleSize > 64 ||
                bounds.outHeight / sampleSize > 64
            ) {
                sampleSize *= 2
            }

            val options = BitmapFactory.Options().apply {
                inSampleSize = sampleSize
                inPreferredConfig = Bitmap.Config.RGB_565
            }

            val bitmap = context.contentResolver
                .openInputStream(uri)
                ?.use {
                    BitmapFactory.decodeStream(it, null, options)
                } ?: return false

            try {

                var totalBrightness = 0.0
                var pixelCount = 0

                val stepX = maxOf(1, bitmap.width / 32)
                val stepY = maxOf(1, bitmap.height / 32)

                for (y in 0 until bitmap.height step stepY) {
                    for (x in 0 until bitmap.width step stepX) {

                        val pixel = bitmap.getPixel(x, y)

                        val red = Color.red(pixel)
                        val green = Color.green(pixel)
                        val blue = Color.blue(pixel)

                        val brightness = (
                            0.2126 * red +
                                0.7152 * green +
                                0.0722 * blue
                            ) / 255.0

                        totalBrightness += brightness
                        pixelCount++
                    }
                }

                pixelCount > 0 &&
                    totalBrightness / pixelCount > 0.58

            } finally {
                bitmap.recycle()
            }

        } catch (error: Exception) {

            android.util.Log.w(
                "VideoRenderer",
                "Screenshot-Helligkeit konnte nicht erkannt werden.",
                error
            )

            false
        }
    }

    /**
     * Wechselt zwischen acht unterschiedlichen Kamerabewegungen.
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

            val progress =
                rawProgress * rawProgress *
                    (3f - 2f * rawProgress)

            val movement = when (sceneIndex % 8) {

                0 -> CameraMotion(
                    1.02f, 1.12f,
                    -0.015f, 0.015f,
                    0f, 0f
                )

                1 -> CameraMotion(
                    1.12f, 1.04f,
                    0.025f, -0.025f,
                    0f, 0f
                )

                2 -> CameraMotion(
                    1.09f, 1.09f,
                    -0.045f, 0.045f,
                    0f, 0f
                )

                3 -> CameraMotion(
                    1.10f, 1.10f,
                    0f, 0f,
                    0.035f, -0.035f
                )

                4 -> CameraMotion(
                    1.03f, 1.13f,
                    -0.025f, 0.025f,
                    0.025f, -0.025f
                )

                5 -> CameraMotion(
                    1.13f, 1.05f,
                    0.025f, -0.025f,
                    -0.025f, 0.025f
                )

                6 -> CameraMotion(
                    1.07f, 1.11f,
                    0.04f, -0.035f,
                    0f, 0.015f
                )

                else -> CameraMotion(
                    1.04f, 1.14f,
                    0f, 0f,
                    0f, 0f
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
                                            IllegalStateException(
                                                "Media3-Exportfehler: " +
                                                    (
                                                        exportException.message
                                                            ?: exportException.javaClass.simpleName
                                                        ),
                                                exportException
                                            )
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

                    try {

                        transformer.start(
                            composition,
                            outputFile.absolutePath
                        )

                    } catch (error: Exception) {

                        outputFile.delete()

                        if (continuation.isActive) {
                            continuation.resumeWithException(
                                IllegalStateException(
                                    "Media3 konnte den Videoexport nicht starten: " +
                                        (
                                            error.message
                                                ?: error.javaClass.simpleName
                                            ),
                                    error
                                )
                            )
                        }
                    }
                }

            } catch (error: Exception) {

                outputFile.delete()

                throw IllegalStateException(
                    "VIDEOEXPORT FEHLGESCHLAGEN: " +
                        (error.message ?: error.javaClass.simpleName),
                    error
                )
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

            // Downloads-Collection: nicht Video.Media verwenden.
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
