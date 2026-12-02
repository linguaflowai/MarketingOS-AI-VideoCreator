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
 * Zentrierte, adaptive Textebene für eine Videoszene.
 *
 * Die Darstellung passt sich an die Helligkeit des Original-Screenshots an.
 * Lange Texte werden automatisch umgebrochen und die Schriftgröße wird
 * bei Bedarf reduziert.
 *
 * Das Originalbild wird nicht verändert.
 */
internal class AnimatedSceneTextOverlay(
    private val title: String,
    private val subtitle: String,
    private val durationSeconds: Int,
    private val isLightScreenshot: Boolean
) : CanvasOverlay(true) {

    private val backgroundPaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
        }

    private val borderPaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
        }

    private val dividerPaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
        }

    private val titlePaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(
                "sans-serif",
                Typeface.BOLD
            )
            textAlign = Paint.Align.CENTER
        }

    private val subtitlePaint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(
                "sans-serif",
                Typeface.NORMAL
            )
            textAlign = Paint.Align.CENTER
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

        val localTimeUs =
            presentationTimeUs.coerceAtLeast(0L) % durationUs

        val fadeIn = smoothStep(
            (localTimeUs / 450_000f).coerceIn(0f, 1f)
        )

        val fadeOut = smoothStep(
            (
                (durationUs - localTimeUs).toFloat() /
                    550_000f
                ).coerceIn(0f, 1f)
        )

        val alpha = min(fadeIn, fadeOut)
            .coerceIn(0f, 1f)

        val scaleFactor = min(
            width / 1080f,
            height / 1920f
        ).coerceAtLeast(0.45f)

        val horizontalMargin = width * 0.075f
        val panelWidth = width - horizontalMargin * 2f
        val innerPadding = 44f * scaleFactor
        val textMaxWidth = panelWidth - innerPadding * 2f
        val maxPanelHeight = height * 0.46f

        val baseTitleSize = 68f * scaleFactor
        val baseSubtitleSize = 50f * scaleFactor

        var titleSize = baseTitleSize
        var subtitleSize = baseSubtitleSize

        var titleLines: List<String> = emptyList()
        var subtitleLines: List<String> = emptyList()

        var titleLineHeight = 0f
        var subtitleLineHeight = 0f
        var contentHeight = 0f

        var attempts = 0

        while (true) {
            titlePaint.textSize = titleSize
            subtitlePaint.textSize = subtitleSize

            val currentTitleLines = wrapText(
                title,
                titlePaint,
                textMaxWidth,
                8
            )

            val currentSubtitleLines = wrapText(
                subtitle,
                subtitlePaint,
                textMaxWidth,
                12
            )

            titleLineHeight =
                titlePaint.fontMetrics.run {
                    descent - ascent
                } * 1.12f

            subtitleLineHeight =
                subtitlePaint.fontMetrics.run {
                    descent - ascent
                } * 1.15f

            val currentTitleHeight =
                currentTitleLines.size * titleLineHeight

            val currentSubtitleHeight =
                currentSubtitleLines.size * subtitleLineHeight

            val spacing =
                if (
                    currentTitleLines.isNotEmpty() &&
                    currentSubtitleLines.isNotEmpty()
                ) {
                    22f * scaleFactor
                } else {
                    0f
                }

            contentHeight =
                currentTitleHeight +
                    currentSubtitleHeight +
                    spacing

            val requiredHeight =
                contentHeight + innerPadding * 2f

            if (
                requiredHeight <= maxPanelHeight ||
                attempts >= 10
            ) {
                titleLines = currentTitleLines
                subtitleLines = currentSubtitleLines
                break
            }

            titleSize *= 0.90f
            subtitleSize *= 0.90f
            attempts++
        }

        val panelColor =
            if (isLightScreenshot) {
                Color.rgb(255, 255, 255)
            } else {
                Color.rgb(10, 18, 34)
            }

        val borderColor =
            if (isLightScreenshot) {
                Color.rgb(214, 224, 238)
            } else {
                Color.rgb(56, 82, 118)
            }

        val accentColor =
            if (isLightScreenshot) {
                Color.rgb(14, 165, 233)
            } else {
                Color.rgb(56, 189, 248)
            }

        val textColor =
            if (isLightScreenshot) {
                Color.rgb(15, 23, 42)
            } else {
                Color.rgb(255, 255, 255)
            }

        val subtitleColor =
            if (isLightScreenshot) {
                Color.rgb(58, 72, 92)
            } else {
                Color.rgb(218, 229, 245)
            }

        backgroundPaint.color = panelColor
        backgroundPaint.alpha =
            (242f * alpha).toInt().coerceIn(0, 255)
        backgroundPaint.setShadowLayer(
            26f * scaleFactor,
            0f,
            10f * scaleFactor,
            Color.argb(
                (90f * alpha).toInt().coerceIn(0, 255),
                0,
                0,
                0
            )
        )

        borderPaint.color = borderColor
        borderPaint.strokeWidth = 2.5f * scaleFactor
        borderPaint.alpha =
            (190f * alpha).toInt().coerceIn(0, 255)

        dividerPaint.color = accentColor
        dividerPaint.alpha =
            (230f * alpha).toInt().coerceIn(0, 255)

        titlePaint.color = textColor
        titlePaint.alpha =
            (255f * alpha).toInt().coerceIn(0, 255)

        subtitlePaint.color = subtitleColor
        subtitlePaint.alpha =
            (255f * alpha).toInt().coerceIn(0, 255)

        val hasBoth =
            titleLines.isNotEmpty() &&
            subtitleLines.isNotEmpty()

        val spacing =
            if (hasBoth) 22f * scaleFactor else 0f

        contentHeight =
            (titleLines.size * titleLineHeight) +
            (subtitleLines.size * subtitleLineHeight) +
            spacing

        val panelHeight =
            contentHeight + innerPadding * 2f

        val left = horizontalMargin
        val right = width - horizontalMargin

        val centerY = height * 0.56f
        val top = centerY - panelHeight / 2f
        val bottom = centerY + panelHeight / 2f
        val cornerRadius = 32f * scaleFactor

        val slideOffset =
            24f * scaleFactor * (1f - fadeIn)

        val saveCount = canvas.save()

        canvas.translate(0f, slideOffset)

        val panelRect = RectF(left, top, right, bottom)

        canvas.drawRoundRect(
            panelRect,
            cornerRadius,
            cornerRadius,
            backgroundPaint
        )

        canvas.drawRoundRect(
            panelRect,
            cornerRadius,
            cornerRadius,
            borderPaint
        )
                var baseline =
            top + innerPadding - titlePaint.fontMetrics.ascent

        titleLines.forEach { line ->
            canvas.drawText(
                line,
                width / 2f,
                baseline,
                titlePaint
            )

            baseline += titleLineHeight
        }

        if (subtitleLines.isNotEmpty()) {
            if (hasBoth) {
                val dividerWidth = 96f * scaleFactor
                val dividerHeight = 5f * scaleFactor
                val dividerTop =
                    baseline + titlePaint.fontMetrics.ascent + (spacing * 0.38f)

                canvas.drawRoundRect(
                    RectF(
                        (width - dividerWidth) / 2f,
                        dividerTop,
                        (width + dividerWidth) / 2f,
                        dividerTop + dividerHeight
                    ),
                    dividerHeight / 2f,
                    dividerHeight / 2f,
                    dividerPaint
                )

                baseline += spacing
            }

            subtitleLines.forEach { line ->
                canvas.drawText(
                    line,
                    width / 2f,
                    baseline,
                    subtitlePaint
                )

                baseline += subtitleLineHeight
            }
        }

        canvas.restoreToCount(saveCount)
    }

    /**
     * Bricht Text anhand der tatsächlichen Pixelbreite um.
     * Auch einzelne lange Wörter werden bei Bedarf aufgeteilt.
     */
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
        var truncated = false

        for (word in words) {
            val candidate =
                if (currentLine.isEmpty()) {
                    word
                } else {
                    "$currentLine $word"
                }

            if (paint.measureText(candidate) <= maxWidth) {
                currentLine = candidate
                continue
            }

            if (currentLine.isNotEmpty()) {
                lines.add(currentLine)
                currentLine = ""
            }

            if (lines.size >= maxLines) {
                truncated = true
                break
            }

            if (paint.measureText(word) <= maxWidth) {
                currentLine = word
                continue
            }

            var fragment = ""

            for (character in word) {
                val candidateFragment = fragment + character

                if (
                    fragment.isNotEmpty() &&
                    paint.measureText(candidateFragment) > maxWidth
                ) {
                    lines.add(fragment)
                    fragment = character.toString()

                    if (lines.size >= maxLines) {
                        truncated = true
                        break
                    }
                } else {
                    fragment = candidateFragment
                }
            }

            if (lines.size >= maxLines) {
                truncated = true
                break
            }

            currentLine = fragment
        }

        if (currentLine.isNotEmpty()) {
            if (lines.size < maxLines) {
                lines.add(currentLine)
            } else {
                truncated = true
            }
        }

        if (truncated && lines.isNotEmpty()) {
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
