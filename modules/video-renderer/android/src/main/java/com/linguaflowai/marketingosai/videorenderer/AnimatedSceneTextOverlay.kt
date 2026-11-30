package com.linguaflowai.marketingosai.videorenderer

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.RectF
import android.graphics.Typeface
import androidx.media3.effect.CanvasOverlay
import kotlin.math.min

/**
 * Animierte Textebene für eine einzelne Videoszene.
 *
 * Die Animation wird anhand der Szenendauer zyklisch berechnet.
 * Dadurch beginnt sie auch dann für jede Szene neu,
 * wenn Media3 fortlaufende Zeitstempel übergibt.
 *
 * Das ursprüngliche Screenshot-Bild bleibt unverändert.
 */
internal class AnimatedSceneTextOverlay(
    private val title: String,
    private val subtitle: String,
    private val durationSeconds: Int
) : CanvasOverlay(true) {

    private val backgroundPaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(5, 9, 20)
            alpha = 235
            style = Paint.Style.FILL
        }

    private val titlePaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 78f
            typeface = Typeface.create(
                "sans-serif",
                Typeface.BOLD
            )
            setShadowLayer(
                3f,
                0f,
                2f,
                Color.BLACK
            )
        }

    private val subtitlePaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(235, 242, 252)
            textSize = 48f
            typeface = Typeface.create(
                "sans-serif",
                Typeface.NORMAL
            )
            setShadowLayer(
                2f,
                0f,
                1f,
                Color.BLACK
            )
        }

    private val accentPaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(75, 151, 255)
            style = Paint.Style.FILL
        }

    private val durationUs =
        durationSeconds.coerceAtLeast(1) * 1_000_000L

    override fun onDraw(
        canvas: Canvas,
        presentationTimeUs: Long
    ) {
        canvas.drawColor(
            Color.TRANSPARENT,
            PorterDuff.Mode.CLEAR
        )

        if (title.isBlank() && subtitle.isBlank()) {
            return
        }

        val width = canvas.width.toFloat()
        val height = canvas.height.toFloat()

        if (width <= 0f || height <= 0f) {
            return
        }

        /*
         * Wichtig:
         * Der Zeitstempel wird auf die Szenendauer begrenzt.
         * So startet die Animation bei jeder Szene erneut,
         * auch bei fortlaufenden Zeitstempeln.
         */
        val localTimeUs =
            presentationTimeUs
                .coerceAtLeast(0L) % durationUs

        val fadeIn = smoothStep(
            (localTimeUs / 450_000f)
                .coerceIn(0f, 1f)
        )

        val fadeOutDurationUs = 550_000L

        val remainingUs =
            durationUs - localTimeUs

        val fadeOut = smoothStep(
            (
                remainingUs.toFloat() /
                    fadeOutDurationUs.toFloat()
                ).coerceIn(0f, 1f)
        )

        val alpha = min(fadeIn, fadeOut)
            .coerceIn(0f, 1f)

        val scaleFactor = min(
            width / 1080f,
            height / 1350f
        ).coerceAtLeast(0.5f)

        val horizontalPadding =
            48f * scaleFactor

        val verticalPadding =
            34f * scaleFactor

        val panelWidth =
            width - horizontalPadding * 2f

        val textMaxWidth =
            panelWidth - verticalPadding * 2f

        titlePaint.textSize =
            76f * scaleFactor

        subtitlePaint.textSize =
            48f * scaleFactor

        accentPaint.strokeWidth =
            7f * scaleFactor

        val titleLines = wrapText(
            title,
            titlePaint,
            textMaxWidth,
            2
        )

        val subtitleLines = wrapText(
            subtitle,
            subtitlePaint,
            textMaxWidth,
            3
        )

        val titleLineHeight =
            titlePaint.fontMetrics.run {
                descent - ascent
            } * 1.12f

        val subtitleLineHeight =
            subtitlePaint.fontMetrics.run {
                descent - ascent
            } * 1.20f

        val titleHeight =
            titleLines.size * titleLineHeight

        val subtitleHeight =
            subtitleLines.size * subtitleLineHeight

        val spacing =
            if (
                titleLines.isNotEmpty() &&
                subtitleLines.isNotEmpty()
            ) {
                18f * scaleFactor
            } else {
                0f
            }

        val contentHeight =
            titleHeight +
                spacing +
                subtitleHeight

        val panelHeight =
            contentHeight +
                verticalPadding * 2f

        val left = horizontalPadding
        val right = width - horizontalPadding

        val bottom =
            height - height * 0.065f

        val top =
            bottom - panelHeight

        val slideOffset =
            42f * scaleFactor * (1f - fadeIn)

        val saveCount = canvas.save()

        canvas.translate(
            0f,
            slideOffset
        )

        backgroundPaint.alpha =
            (235f * alpha)
                .toInt()
                .coerceIn(0, 255)

        canvas.drawRoundRect(
            RectF(
                left,
                top,
                right,
                bottom
            ),
            28f * scaleFactor,
            28f * scaleFactor,
            backgroundPaint
        )

        accentPaint.alpha =
            (255f * alpha)
                .toInt()
                .coerceIn(0, 255)

        canvas.drawRoundRect(
            RectF(
                left,
                top + 18f * scaleFactor,
                left + 7f * scaleFactor,
                bottom - 18f * scaleFactor
            ),
            4f * scaleFactor,
            4f * scaleFactor,
            accentPaint
        )

        var baseline =
            top +
                verticalPadding -
                titlePaint.fontMetrics.ascent

        titlePaint.alpha =
            (255f * alpha)
                .toInt()
                .coerceIn(0, 255)

        titleLines.forEach { line ->
            canvas.drawText(
                line,
                left + verticalPadding,
                baseline,
                titlePaint
            )

            baseline += titleLineHeight
        }

        if (subtitleLines.isNotEmpty()) {
            baseline += spacing

            baseline +=
                -subtitlePaint.fontMetrics.ascent

            subtitlePaint.alpha =
                (255f * alpha)
                    .toInt()
                    .coerceIn(0, 255)

            subtitleLines.forEach { line ->
                canvas.drawText(
                    line,
                    left + verticalPadding,
                    baseline,
                    subtitlePaint
                )

                baseline += subtitleLineHeight
            }
        }

        canvas.restoreToCount(saveCount)
    }

    private fun wrapText(
        text: String,
        paint: Paint,
        maxWidth: Float,
        maxLines: Int
    ): List<String> {

        if (text.isBlank() || maxLines <= 0) {
            return emptyList()
        }

        val words = text.trim()
            .split(Regex("\\s+"))

        val lines = mutableListOf<String>()
        var currentLine = ""

        for (word in words) {
            val candidate =
                if (currentLine.isEmpty()) {
                    word
                } else {
                    "$currentLine $word"
                }

            if (
                currentLine.isEmpty() ||
                paint.measureText(candidate) <= maxWidth
            ) {
                currentLine = candidate
            } else {
                lines.add(currentLine)
                currentLine = word

                if (lines.size >= maxLines) {
                    break
                }
            }
        }

        if (
            currentLine.isNotEmpty() &&
            lines.size < maxLines
        ) {
            lines.add(currentLine)
        }

        if (
            lines.size == maxLines &&
            lines.isNotEmpty()
        ) {
            val lastIndex = lines.lastIndex
            var lastLine = lines[lastIndex]

            while (
                lastLine.isNotEmpty() &&
                paint.measureText("$lastLine…") > maxWidth
            ) {
                lastLine = lastLine.dropLast(1)
            }

            lines[lastIndex] = "$lastLine…"
        }

        return lines
    }

    private fun smoothStep(value: Float): Float {
        val x = value.coerceIn(0f, 1f)

        return x * x * (3f - 2f * x)
    }
}
