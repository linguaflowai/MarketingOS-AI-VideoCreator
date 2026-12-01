
package com.linguaflowai.marketingosai.videorenderer

import android.net.Uri
import android.util.Log
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import java.io.File
import java.io.RandomAccessFile

/**
 * Baut eine eigenständige Media3-Audiospur für den Szenen-Voiceover.
 *
 * Jede Sprachdatei beginnt an der Startposition ihrer Szene.
 * Längere Sprachdateien werden auf die Szenendauer begrenzt.
 * Nicht besprochene Bereiche werden mit Stille aufgefüllt.
 */
@UnstableApi
internal object VoiceoverTimeline {

    private const val TAG = "VoiceoverTimeline"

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

        require(sceneAudios.isNotEmpty()) {
            "Es wurden keine erzeugten Sprachdateien übergeben."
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
                    it.file.length() > 44L
            }
        ) {
            "Mindestens eine Sprachdatei ist ungültig, fehlt oder ist zu klein."
        }

        val audioByScene = sceneAudios.associateBy {
            it.sceneIndex
        }

        /*
         * Wichtig:
         * Der Audiotrack wird ausschließlich über den Konstruktor
         * festgelegt. Der veraltete Aufruf
         * experimentalSetForceAudioTrack(true) entfällt.
         */
        val builder = try {
            EditedMediaItemSequence.Builder(
                setOf(C.TRACK_TYPE_AUDIO)
            )
        } catch (error: Exception) {
            throw stageError(
                "AUDIO-BUILDER-KONSTRUKTOR",
                error
            )
        }

        val sceneDurationUs = secondsPerScene * 1_000_000L
        val sceneDurationMs = secondsPerScene * 1000L

        var addedMediaItems = 0

        for (sceneIndex in 0 until sceneCount) {

            val sceneNumber = sceneIndex + 1
            val sceneAudio = audioByScene[sceneIndex]

            if (sceneAudio == null) {

                try {
                    builder.addGap(sceneDurationUs)
                } catch (error: Exception) {
                    throw stageError(
                        "STILLE FÜR SZENE $sceneNumber HINZUFÜGEN",
                        error
                    )
                }

                continue
            }

            val audioDurationMs = try {
                readWavDurationMs(sceneAudio.file)
            } catch (error: Exception) {
                throw stageError(
                    "WAV-DAUER LESEN – SZENE $sceneNumber – " +
                        sceneAudio.file.name,
                    error
                )
            }

            if (audioDurationMs <= 0L) {
                throw IllegalStateException(
                    "WAV-DAUER UNGÜLTIG – SZENE $sceneNumber – " +
                        "Ermittelte Dauer: $audioDurationMs ms"
                )
            }

            val usableDurationMs = minOf(
                audioDurationMs,
                sceneDurationMs
            )

            val mediaItem = try {

                MediaItem.Builder()
                    .setUri(Uri.fromFile(sceneAudio.file))
                    .setClippingConfiguration(
                        MediaItem.ClippingConfiguration.Builder()
                            .setStartPositionMs(0L)
                            .setEndPositionMs(usableDurationMs)
                            .build()
                    )
                    .build()

            } catch (error: Exception) {
                throw stageError(
                    "MEDIA ITEM ERSTELLEN – SZENE $sceneNumber",
                    error
                )
            }

            val editedMediaItem = try {

                EditedMediaItem.Builder(mediaItem)
                    .build()

            } catch (error: Exception) {
                throw stageError(
                    "EDITED MEDIA ITEM ERSTELLEN – SZENE $sceneNumber",
                    error
                )
            }

            try {

                builder.addItem(editedMediaItem)
                addedMediaItems++

            } catch (error: Exception) {
                throw stageError(
                    "AUDIO-ELEMENT HINZUFÜGEN – SZENE $sceneNumber",
                    error
                )
            }

            val remainingDurationMs =
                sceneDurationMs - usableDurationMs

            if (remainingDurationMs > 0L) {

                try {

                    builder.addGap(
                        remainingDurationMs * 1000L
                    )

                } catch (error: Exception) {
                    throw stageError(
                        "RESTSTILLE HINZUFÜGEN – SZENE $sceneNumber",
                        error
                    )
                }
            }
        }

        if (addedMediaItems == 0) {
            throw IllegalStateException(
                "AUDIO-SEQUENZ ENTHÄLT KEIN MEDIENELEMENT. " +
                    "Szenen: $sceneCount, Sprachdateien: ${sceneAudios.size}"
            )
        }

        return try {

            builder.build()

        } catch (error: Exception) {
            throw stageError(
                "MEDIA3 AUDIO-SEQUENZ BUILD – " +
                    "Medienelemente: $addedMediaItems, " +
                    "Sprachdateien: ${sceneAudios.size}, " +
                    "Szenen: $sceneCount",
                error
            )
        }
    }

    /**
     * Liest die Dauer einer PCM-WAV-Datei direkt aus dem RIFF-Header.
     */
    private fun readWavDurationMs(file: File): Long {

        if (!file.exists() || !file.isFile) {
            throw IllegalStateException(
                "Die WAV-Datei existiert nicht."
            )
        }

        if (file.length() < 44L) {
            throw IllegalStateException(
                "Die WAV-Datei ist kleiner als ein gültiger WAV-Header."
            )
        }

        RandomAccessFile(file, "r").use { input ->

            val riff = readFourCC(input)

            if (riff != "RIFF") {
                throw IllegalStateException(
                    "Ungültiger WAV-Header: RIFF-Kennung fehlt."
                )
            }

            readUInt32LE(input)

            val wave = readFourCC(input)

            if (wave != "WAVE") {
                throw IllegalStateException(
                    "Ungültiges WAV-Format: WAVE-Kennung fehlt."
                )
            }

            var byteRate = 0L
            var dataSize = 0L

            while (input.filePointer + 8L <= input.length()) {

                val chunkId = readFourCC(input)
                val chunkSize = readUInt32LE(input)

                val chunkStart = input.filePointer
                val chunkEnd = chunkStart + chunkSize

                if (chunkEnd > input.length()) {
                    throw IllegalStateException(
                        "Der WAV-Chunk '$chunkId' ist unvollständig."
                    )
                }

                when (chunkId) {

                    "fmt " -> {

                        if (chunkSize < 16L) {
                            throw IllegalStateException(
                                "Der WAV-Format-Chunk ist ungültig."
                            )
                        }

                        input.seek(chunkStart + 8L)
                        byteRate = readUInt32LE(input)
                    }

                    "data" -> {
                        dataSize = chunkSize
                    }
                }

                if (byteRate > 0L && dataSize > 0L) {
                    break
                }

                input.seek(
                    chunkEnd + (chunkSize % 2L)
                )
            }

            if (byteRate <= 0L) {
                throw IllegalStateException(
                    "Die WAV-Datei enthält keine gültige Byte-Rate."
                )
            }

            if (dataSize <= 0L) {
                throw IllegalStateException(
                    "Die WAV-Datei enthält keinen Audio-Datenblock."
                )
            }

            return (dataSize * 1000L) / byteRate
        }
    }

    private fun stageError(
        stage: String,
        error: Exception
    ): IllegalStateException {

        val originalMessage = error.message
            ?: error.javaClass.name

        Log.e(
            TAG,
            "$stage: $originalMessage",
            error
        )

        return IllegalStateException(
            "$stage: $originalMessage",
            error
        )
    }

    private fun readFourCC(
        input: RandomAccessFile
    ): String {

        val bytes = ByteArray(4)
        input.readFully(bytes)

        return String(
            bytes,
            Charsets.US_ASCII
        )
    }

    private fun readUInt32LE(
        input: RandomAccessFile
    ): Long {

        val b0 = input.readUnsignedByte().toLong()
        val b1 = input.readUnsignedByte().toLong()
        val b2 = input.readUnsignedByte().toLong()
        val b3 = input.readUnsignedByte().toLong()

        return b0 or
            (b1 shl 8) or
            (b2 shl 16) or
            (b3 shl 24)
    }
}
