package com.linguaflowai.marketingosai.videorenderer

import android.net.Uri
import android.util.Log
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile

/**
 * Baut eine eigenständige Media3-Audiospur für den Szenen-Voiceover.
 *
 * Jede Sprachdatei beginnt an der Startposition ihrer Szene.
 * Längere Sprachdateien werden auf die Szenendauer begrenzt.
 * Nicht besprochene Bereiche werden mit echten WAV-Stilledateien aufgefüllt.
 *
 * Die Audiosequenz wird über EditedMediaItemSequence.withAudioFrom()
 * aufgebaut. Dadurch wird der problematische Builder-Konstruktor
 * für Audio-only-Sequenzen nicht mehr benötigt.
 */
@UnstableApi
internal object VoiceoverTimeline {

    private const val TAG = "VoiceoverTimeline"

    private const val SILENCE_SAMPLE_RATE = 16000
    private const val SILENCE_CHANNELS = 1
    private const val SILENCE_BITS_PER_SAMPLE = 16

    private const val BYTES_PER_SAMPLE =
        SILENCE_CHANNELS * SILENCE_BITS_PER_SAMPLE / 8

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

        val outputDirectory = sceneAudios.first().file.parentFile
            ?: throw IllegalStateException(
                "Der temporäre Audioordner konnte nicht ermittelt werden."
            )

        require(outputDirectory.exists() && outputDirectory.isDirectory) {
            "Der temporäre Audioordner existiert nicht."
        }

        val audioByScene = sceneAudios.associateBy {
            it.sceneIndex
        }

        val sceneDurationMs = secondsPerScene * 1000L
        val sequenceItems = mutableListOf<EditedMediaItem>()

        for (sceneIndex in 0 until sceneCount) {

            val sceneNumber = sceneIndex + 1
            val sceneAudio = audioByScene[sceneIndex]

            if (sceneAudio == null) {

                val silenceFile = createSilenceFile(
                    outputDirectory = outputDirectory,
                    sceneIndex = sceneIndex,
                    durationMs = sceneDurationMs
                )

                sequenceItems.add(
                    createAudioItem(silenceFile)
                )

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

            val voiceItem = try {

                val mediaItem = MediaItem.Builder()
                    .setUri(Uri.fromFile(sceneAudio.file))
                    .setClippingConfiguration(
                        MediaItem.ClippingConfiguration.Builder()
                            .setStartPositionMs(0L)
                            .setEndPositionMs(usableDurationMs)
                            .build()
                    )
                    .build()

                EditedMediaItem.Builder(mediaItem)
                    .build()

            } catch (error: Exception) {
                throw stageError(
                    "SPRACH-MEDIA-ITEM ERSTELLEN – SZENE $sceneNumber",
                    error
                )
            }

            sequenceItems.add(voiceItem)

            val remainingDurationMs =
                sceneDurationMs - usableDurationMs

            if (remainingDurationMs > 0L) {

                val silenceFile = createSilenceFile(
                    outputDirectory = outputDirectory,
                    sceneIndex = sceneIndex,
                    durationMs = remainingDurationMs
                )

                sequenceItems.add(
                    createAudioItem(silenceFile)
                )
            }
        }

        if (sequenceItems.isEmpty()) {
            throw IllegalStateException(
                "Die Audiosequenz enthält keine Medienelemente."
            )
        }

        return try {

            EditedMediaItemSequence.withAudioFrom(
                sequenceItems
            )

        } catch (error: Exception) {
            throw stageError(
                "AUDIO-SEQUENZ MIT withAudioFrom ERSTELLEN – " +
                    "Medienelemente: ${sequenceItems.size}, " +
                    "Szenen: $sceneCount",
                error
            )
        }
    }

    /**
     * Erstellt ein Audio-Medienelement aus einer WAV-Datei.
     */
    private fun createAudioItem(
        file: File
    ): EditedMediaItem {

        require(file.exists() && file.isFile && file.length() > 44L) {
            "Die Audio- oder Stilledatei ist ungültig: ${file.name}"
        }

        val mediaItem = MediaItem.Builder()
            .setUri(Uri.fromFile(file))
            .build()

        return EditedMediaItem.Builder(mediaItem)
            .build()
    }

    /**
     * Erzeugt eine echte PCM-WAV-Datei mit digitaler Stille.
     *
     * Die Datei liegt im selben temporären Ordner wie die TTS-Dateien.
     * VideoRendererModule löscht diesen Ordner nach dem Export.
     */
    private fun createSilenceFile(
        outputDirectory: File,
        sceneIndex: Int,
        durationMs: Long
    ): File {

        require(durationMs > 0L) {
            "Die Dauer der Stilledatei muss größer als null sein."
        }

        val outputFile = File(
            outputDirectory,
            "silence_scene_${sceneIndex.toString().padStart(2, '0')}.wav"
        )

        val sampleCount =
            SILENCE_SAMPLE_RATE.toLong() * durationMs / 1000L

        val dataSize =
            sampleCount * BYTES_PER_SAMPLE

        require(dataSize in 1L..0xFFFFFFFFL - 36L) {
            "Die Stilledatei hat eine ungültige Größe."
        }

        val byteRate =
            SILENCE_SAMPLE_RATE * BYTES_PER_SAMPLE

        val blockAlign =
            SILENCE_CHANNELS * SILENCE_BITS_PER_SAMPLE / 8

        try {

            FileOutputStream(outputFile).use { output ->

                writeAscii(output, "RIFF")
                writeUInt32LE(output, 36L + dataSize)

                writeAscii(output, "WAVE")

                writeAscii(output, "fmt ")
                writeUInt32LE(output, 16L)

                writeUInt16LE(output, 1)
                writeUInt16LE(output, SILENCE_CHANNELS)

                writeUInt32LE(
                    output,
                    SILENCE_SAMPLE_RATE.toLong()
                )

                writeUInt32LE(
                    output,
                    byteRate.toLong()
                )

                writeUInt16LE(output, blockAlign)
                writeUInt16LE(output, SILENCE_BITS_PER_SAMPLE)

                writeAscii(output, "data")
                writeUInt32LE(output, dataSize)

                val silenceBuffer = ByteArray(8192)
                var remainingBytes = dataSize

                while (remainingBytes > 0L) {

                    val bytesToWrite = minOf(
                        remainingBytes,
                        silenceBuffer.size.toLong()
                    ).toInt()

                    output.write(
                        silenceBuffer,
                        0,
                        bytesToWrite
                    )

                    remainingBytes -= bytesToWrite
                }

                output.flush()
            }

            if (
                !outputFile.exists() ||
                outputFile.length() != 44L + dataSize
            ) {
                throw IllegalStateException(
                    "Die erzeugte Stille-WAV-Datei ist unvollständig."
                )
            }

            return outputFile

        } catch (error: Exception) {

            outputFile.delete()

            throw stageError(
                "STILLE-WAV FÜR SZENE ${sceneIndex + 1} ERSTELLEN",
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

    private fun writeAscii(
        output: FileOutputStream,
        value: String
    ) {
        output.write(
            value.toByteArray(Charsets.US_ASCII)
        )
    }

    private fun writeUInt16LE(
        output: FileOutputStream,
        value: Int
    ) {
        output.write(value and 0xFF)
        output.write((value shr 8) and 0xFF)
    }

    private fun writeUInt32LE(
        output: FileOutputStream,
        value: Long
    ) {
        output.write((value and 0xFF).toInt())
        output.write(((value shr 8) and 0xFF).toInt())
        output.write(((value shr 16) and 0xFF).toInt())
        output.write(((value shr 24) and 0xFF).toInt())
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
}
