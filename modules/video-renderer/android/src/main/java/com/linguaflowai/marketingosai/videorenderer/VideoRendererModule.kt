package com.linguaflowai.marketingosai.videorenderer

import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import androidx.media3.common.util.UnstableApi
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers

@OptIn(UnstableApi::class)
class VideoRendererModule : Module() {

    override fun definition() = ModuleDefinition {
        Name("VideoRenderer")

        Function("getStatus") {
            "VideoRenderer with Media3 is ready"
        }

        AsyncFunction("createVideoFromImage") {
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

            withContext(Dispatchers.Main.immediate) {
                val outputFile = File(
                    context.cacheDir,
                    "marketingos_${System.currentTimeMillis()}.mp4"
                )

                val mediaItem = MediaItem.Builder()
                    .setUri(Uri.parse(imageUri))
                    .setImageDurationMs(durationSeconds * 1000L)
                    .build()

                val editedMediaItem = EditedMediaItem.Builder(mediaItem)
                    .setFrameRate(30)
                    .build()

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

                    try {
                        transformer.start(
                            editedMediaItem,
                            outputFile.absolutePath
                        )
                    } catch (error: Exception) {
                        outputFile.delete()

                        if (continuation.isActive) {
                            continuation.resumeWithException(error)
                        }
                    }
                }
            }
        }
    }
}
