package com.linguaflowai.marketingosai.videorenderer

import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import java.io.File

/**
 * Baut eine eigenständige Media3-Audiospur für den Szenen-Voiceover.
 *
 * Jede Sprachdatei beginnt an der Startposition ihrer Szene.
 * Längere Sprachdateien werden auf die Szenendauer begrenzt.
 * Nicht besprochene Bereiche werden mit Stille aufgefüllt.
 */
@UnstableApi
internal object VoiceoverTimeline {

    data class SceneAudio(
        val sceneIndex: Int,
        val file: File
    )

    fun createSequence(
        sceneAudios: List<SceneAudio>,
        sceneCount: Int,
        secondsPerScene: Int
    ): EditedMediaItemSequence {

        require(sceneCount in 1..8) {
            "Die Szenenanzahl muss zwischen 1 und 8 liegen."
        }

        require(secondsPerScene in 2..15) {
            "Die Szenendauer muss zwischen 2 und 15 Sekunden liegen."
        }

        require(
            sceneAudios.map { it.sceneIndex }.distinct().size ==
                sceneAudios.size
        ) {
            "Für eine Szene wurde mehr als eine Sprachdatei angegeben."
        }

        require(
            sceneAudios.all {
                it.sceneIndex in 0 until sceneCount &&
                    it.file.exists() &&
                    it.file.isFile &&
                    it.file.length() > 0L
            }
        ) {
            "Mindestens eine Sprachdatei ist ungültig oder fehlt."
        }

        val audioByScene = sceneAudios.associateBy {
            it.sceneIndex
        }

        val builder = EditedMediaItemSequence.Builder(
            setOf(C.TRACK_TYPE_AUDIO)
        )

        // Media3 muss auch bei einer stillen ersten Szene eine Audiospur
        // erzeugen können. Die Methode ist in dieser Media3-Version
        // gegebenenfalls als veraltet markiert.
        builder.experimentalSetForceAudioTrack(true)

        val sceneDurationUs = secondsPerScene * 1_000_000L

        for (sceneIndex in 0 until sceneCount) {
            val sceneAudio = audioByScene[sceneIndex]

            if (sceneAudio == null) {
                builder.addGap(sceneDurationUs)
                continue
            }

            val audioDurationMs = readDurationMs(sceneAudio.file)

            require(audioDurationMs > 0L) {
                "Die Sprachdatei für Szene ${sceneIndex + 1} hat keine lesbare Dauer."
            }

            val sceneDurationMs = secondsPerScene * 1000L
            val usableDurationMs = minOf(
                audioDurationMs,
                sceneDurationMs
            )

            val mediaItem = MediaItem.Builder()
                .setUri(Uri.fromFile(sceneAudio.file))
                .setClippingConfiguration(
                    MediaItem.ClippingConfiguration.Builder()
                        .setStartPositionMs(0L)
                        .setEndPositionMs(usableDurationMs)
                        .build()
                )
                .build()

            builder.addItem(
                EditedMediaItem.Builder(mediaItem)
                    .build()
            )

            val remainingDurationMs =
                sceneDurationMs - usableDurationMs

            if (remainingDurationMs > 0L) {
                builder.addGap(remainingDurationMs * 1000L)
            }
        }

        return builder.build()
    }

    private fun readDurationMs(file: File): Long {
        val retriever = MediaMetadataRetriever()

        return try {
            retriever.setDataSource(file.absolutePath)

            retriever.extractMetadata(
                MediaMetadataRetriever.METADATA_KEY_DURATION
            )?.toLongOrNull() ?: 0L

        } catch (error: Exception) {
            throw IllegalStateException(
                "Die Dauer der Sprachdatei '${file.name}' konnte nicht gelesen werden.",
                error
            )
        } finally {
            retriever.release()
        }
    }
}
