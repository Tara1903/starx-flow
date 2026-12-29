package com.starxflow.designsystem

import androidx.compose.ui.graphics.Color
import com.starxflow.designsystem.glass.StarXAdaptiveQualityController
import com.starxflow.designsystem.motion.StarXMotion
import com.starxflow.designsystem.tokens.StarXAccentPreset
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.designsystem.tokens.StarXHighContrastDarkColors
import com.starxflow.designsystem.tokens.StarXHighContrastLightColors
import com.starxflow.designsystem.tokens.StarXLightColors
import com.starxflow.designsystem.tokens.StarXOledColors
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXSemanticColors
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

    private fun assertPaletteMeetsWcag(name: String, p: StarXSemanticColors, minText: Double = 4.5) {
        val surfaces = listOf(p.canvas, p.contentSurface, p.elevatedSurface)
        surfaces.forEachIndexed { idx, bg ->
            assertTrue(contrast(p.textPrimary, bg) >= 7.0, "$name textPrimary on surface[$idx]")
            assertTrue(contrast(p.textSecondary, bg) >= minText, "$name textSecondary on surface[$idx]")
            assertTrue(contrast(p.textMuted, bg) >= minText, "$name textMuted on surface[$idx]")
            assertTrue(contrast(p.accentOnSurface, bg) >= minText, "$name accentOnSurface on surface[$idx]")
            assertTrue(contrast(p.statusSuccess, bg) >= minText, "$name statusSuccess on surface[$idx]")
            assertTrue(contrast(p.statusWarning, bg) >= minText, "$name statusWarning on surface[$idx]")
            assertTrue(contrast(p.statusError, bg) >= minText, "$name statusError on surface[$idx]")
            assertTrue(contrast(p.statusInfo, bg) >= minText, "$name statusInfo on surface[$idx]")
        }
        assertTrue(contrast(p.onAccent, p.accent) >= minText, "$name onAccent on accent = ${contrast(p.onAccent, p.accent)}")
        assertTrue(contrast(p.onError, p.statusErrorButton) >= minText, "$name onError on statusErrorButton = ${contrast(p.onError, p.statusErrorButton)}")
    }

    @Test
    fun allFiveConcretePalettesMeetWcagAAOrBetter() {
        assertPaletteMeetsWcag("Dark", StarXDarkColors)
        assertPaletteMeetsWcag("Light", StarXLightColors)
        assertPaletteMeetsWcag("OLED", StarXOledColors)
        assertPaletteMeetsWcag("HC Dark", StarXHighContrastDarkColors, 7.0)
        assertPaletteMeetsWcag("HC Light", StarXHighContrastLightColors, 7.0)
    }

    @Test
    fun ownerApprovedCtaAndAdaptiveVioletRetained() {
        assertEquals(Color(0xFF4ADEA5), StarXDarkColors.accent)
        assertEquals(Color(0xFF04110B), StarXDarkColors.onAccent)
        assertEquals(Color(0xFF067659), StarXLightColors.accent)
        assertEquals(Color(0xFFFFFFFF), StarXLightColors.onAccent)
        // D-L07: Verify ALL 6 personal accent presets meet AA contrast in both Obsidian Dark & Porcelain Light
        StarXAccentPreset.entries.forEach { preset ->
            val d = StarXDarkColors.withAccent(preset)
            val l = StarXLightColors.withAccent(preset)
            assertTrue(contrast(d.onAccent, d.accent) >= 4.5, "${preset.label} Dark onAccent/accent")
            assertTrue(contrast(l.onAccent, l.accent) >= 4.5, "${preset.label} Light onAccent/accent")
        }
        assertEquals(com.starxflow.designsystem.tokens.StarXOrbIdentity.PRISM, com.starxflow.designsystem.tokens.StarXOrbIdentity.entries.first())
        assertEquals(11, com.starxflow.designsystem.tokens.StarXIntelligenceState.coreV31States.size)
    }

    @Test
    fun adaptiveWidthClassesAndMotionCapsHold() {
        assertEquals(StarXWidthClass.ULTRA_COMPACT, StarXWidthClass.fromWidthDp(320))
        assertEquals(StarXWidthClass.COMPACT, StarXWidthClass.fromWidthDp(390))
        assertEquals(StarXWidthClass.MEDIUM, StarXWidthClass.fromWidthDp(700))
        assertEquals(StarXWidthClass.DUAL_PANE, StarXWidthClass.fromWidthDp(960))
        assertEquals(StarXWidthClass.EXPANDED, StarXWidthClass.fromWidthDp(1440))
        assertEquals(StarXWidthClass.DESKTOP_PRO, StarXWidthClass.fromWidthDp(1920))
        assertEquals(1f, StarXMotion.dockIconScale(0f, enabled = false))
        assertTrue(StarXMotion.dockIconScale(0f, enabled = true) <= 1.1201f)
    }

    @Test
    fun adaptiveQualityControllerStepsDownUnderPressureAndRecoversWithinUserCap() {
        val controller = StarXAdaptiveQualityController(initialCap = StarXQualityTier.ULTRA, targetFrameBudgetMs = 16.67f)
        assertTrue(controller.idleSuspended)
        assertEquals(StarXQualityTier.ULTRA, controller.effectiveTier)

        repeat(18) { controller.recordFrameMs(32f) }
        assertEquals(StarXQualityTier.HIGH, controller.effectiveTier)
        assertEquals(1, controller.stepDownCount)

        repeat(18) { controller.recordFrameMs(32f) }
        assertEquals(StarXQualityTier.BALANCED, controller.effectiveTier)

        repeat(18) { controller.recordFrameMs(6f) }
        assertEquals(StarXQualityTier.HIGH, controller.effectiveTier)

        controller.setUserCap(StarXQualityTier.EFFICIENCY)
        assertEquals(StarXQualityTier.EFFICIENCY, controller.effectiveTier)
        repeat(18) { controller.recordFrameMs(4f) }
        assertEquals(StarXQualityTier.EFFICIENCY, controller.effectiveTier)
    }

    @Test
    fun adaptiveQualityControllerHonorsStepUpCooldownToPreventFlicker() {
        val controller = StarXAdaptiveQualityController(
            initialCap = StarXQualityTier.HIGH,
            targetFrameBudgetMs = 16.67f,
            minStepUpCooldownFrames = 60
        )
        repeat(18) { controller.recordFrameMs(32f) }
        assertEquals(StarXQualityTier.BALANCED, controller.effectiveTier)
        // Only 20 fast frames (< 60 cooldown): MUST stay BALANCED (no flicker!)
        repeat(20) { controller.recordFrameMs(6f) }
        assertEquals(StarXQualityTier.BALANCED, controller.effectiveTier)
        // After reaching 60 fast frames: recovers cleanly back to HIGH
        repeat(40) { controller.recordFrameMs(6f) }
        assertEquals(StarXQualityTier.HIGH, controller.effectiveTier)
    }
}
