package com.starxflow.designsystem

import androidx.compose.ui.graphics.Color
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.designsystem.tokens.StarXLightColors
import com.starxflow.designsystem.tokens.StarXWidthClass
import kotlin.math.pow
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class StarXLiquidTokensTest {
    private fun relLuminance(c: Color): Double {
        fun ch(v: Float): Double {
            val d = v.toDouble()
            return if (d <= 0.03928) d / 12.92 else ((d + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * ch(c.red) + 0.7152 * ch(c.green) + 0.0722 * ch(c.blue)
    }

    private fun contrast(fg: Color, bg: Color): Double {
        val l1 = maxOf(relLuminance(fg), relLuminance(bg))
        val l2 = minOf(relLuminance(fg), relLuminance(bg))
        return (l1 + 0.05) / (l2 + 0.05)
    }

    @Test
    fun darkModeTextTokensMeetWcagAA() {
        assertTrue(contrast(StarXDarkColors.textPrimary, StarXDarkColors.contentSurface) >= 7.0)
        assertTrue(contrast(StarXDarkColors.textSecondary, StarXDarkColors.contentSurface) >= 4.5)
        assertTrue(contrast(StarXDarkColors.textMuted, StarXDarkColors.contentSurface) >= 4.5)
        assertTrue(contrast(StarXDarkColors.accentOnSurface, StarXDarkColors.contentSurface) >= 4.5)
        assertTrue(contrast(StarXDarkColors.onAccent, StarXDarkColors.accent) >= 4.5)
    }

    @Test
    fun lightModeTextTokensMeetWcagAA() {
        assertTrue(contrast(StarXLightColors.textPrimary, StarXLightColors.contentSurface) >= 7.0)
        assertTrue(contrast(StarXLightColors.textSecondary, StarXLightColors.contentSurface) >= 4.5)
        assertTrue(contrast(StarXLightColors.textMuted, StarXLightColors.contentSurface) >= 4.5)
        assertTrue(contrast(StarXLightColors.accentOnSurface, StarXLightColors.contentSurface) >= 4.5)
        assertTrue(contrast(StarXLightColors.onAccent, StarXLightColors.accent) >= 4.5)
    }

    @Test
    fun adaptiveWidthClassesCoverAllFiveTiers() {
        assertEquals(StarXWidthClass.COMPACT, StarXWidthClass.fromWidthDp(390))
        assertEquals(StarXWidthClass.MEDIUM, StarXWidthClass.fromWidthDp(700))
        assertEquals(StarXWidthClass.DUAL_PANE, StarXWidthClass.fromWidthDp(960))
        assertEquals(StarXWidthClass.EXPANDED, StarXWidthClass.fromWidthDp(1440))
        assertEquals(StarXWidthClass.DESKTOP_PRO, StarXWidthClass.fromWidthDp(1920))
    }
}
