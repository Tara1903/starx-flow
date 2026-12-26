package com.starxflow.designsystem

import com.starxflow.designsystem.glass.AndroidOpticalTierPolicy
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import kotlin.test.Test
import kotlin.test.assertEquals

class AndroidOpticalTierPolicyTest {
    @Test
    fun selectsAgslRenderEffectOrCanvasFallbackByApiAndA11yFlags() {
        // API 33+ with refraction supported -> AGSL live GraphicsLayer refraction
        assertEquals(
            AndroidOpticalTierPolicy.Tier.AGSL_LIVE_REFRACTION,
            AndroidOpticalTierPolicy.selectTier(33, true, true, false, false, StarXLiquidVariant.FROSTED)
        )
        assertEquals(
            AndroidOpticalTierPolicy.Tier.AGSL_LIVE_REFRACTION,
            AndroidOpticalTierPolicy.selectTier(35, true, true, false, false, StarXLiquidVariant.CLEAR)
        )
        // API 33+ Balanced tier (no refraction, blur ok) -> RenderEffect blur
        assertEquals(
            AndroidOpticalTierPolicy.Tier.RENDER_EFFECT_BLUR,
            AndroidOpticalTierPolicy.selectTier(34, false, true, false, false, StarXLiquidVariant.FROSTED)
        )
        // API 31–32 -> RenderEffect live blur
        assertEquals(
            AndroidOpticalTierPolicy.Tier.RENDER_EFFECT_BLUR,
            AndroidOpticalTierPolicy.selectTier(31, true, true, false, false, StarXLiquidVariant.FROSTED)
        )
        // API 29–30 -> layered Canvas fallback
        assertEquals(
            AndroidOpticalTierPolicy.Tier.LAYERED_CANVAS_FALLBACK,
            AndroidOpticalTierPolicy.selectTier(29, true, true, false, false, StarXLiquidVariant.FROSTED)
        )
        assertEquals(
            AndroidOpticalTierPolicy.Tier.LAYERED_CANVAS_FALLBACK,
            AndroidOpticalTierPolicy.selectTier(30, true, true, false, false, StarXLiquidVariant.TINTED)
        )
        // A11y / SOLID overrides always force opaque fallback even on API 35!
        assertEquals(
            AndroidOpticalTierPolicy.Tier.LAYERED_CANVAS_FALLBACK,
            AndroidOpticalTierPolicy.selectTier(35, true, true, true, false, StarXLiquidVariant.FROSTED)
        )
        assertEquals(
            AndroidOpticalTierPolicy.Tier.LAYERED_CANVAS_FALLBACK,
            AndroidOpticalTierPolicy.selectTier(35, true, true, false, true, StarXLiquidVariant.FROSTED)
        )
        assertEquals(
            AndroidOpticalTierPolicy.Tier.LAYERED_CANVAS_FALLBACK,
            AndroidOpticalTierPolicy.selectTier(35, true, true, false, false, StarXLiquidVariant.SOLID)
        )
    }
}
