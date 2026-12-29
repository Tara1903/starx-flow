package com.starxflow.designsystem.motion

import androidx.compose.animation.core.AnimationSpec
import androidx.compose.animation.core.SpringSpec
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import com.starxflow.designsystem.tokens.StarXMotionParams

/**
 * StarX Liquid vNext — Calibrated, Interruptible, Velocity-Preserving Motion System.
 * Owner normalized parameters: speed 65%, elasticity 25%, spatialDepth 75%, liquidMorph 85%.
 * Under `reducedMotion`, all springs degrade cleanly to crisp `<= 120ms` crossfades or `snap()`.
 */
object StarXMotion {
    const val TOP_BAR_REVEAL_DELAY_MS = 100L
    const val TOP_BAR_HIDE_DELAY_MS = 350L
    const val REDUCED_MOTION_FADE_MS = 110
    const val DOCK_MAGNIFICATION_CAP = 1.12f
    const val HOVER_SCALE_CAP = 1.025f
    const val TV_FOCUS_SCALE_CAP = 1.03f
    const val PARALLAX_MAX_DP = 6f
    const val TILT_MAX_DEG = 2f

    private fun speedScale(params: StarXMotionParams): Float =
        0.55f + (1.55f - 0.55f) * params.speed.coerceIn(0f, 1f)

    private fun damping(base: Float, params: StarXMotionParams): Float {
        // elasticity 0 -> ζ=1.00 (critically damped); elasticity 1 -> ζ=0.80 (subtle organic give)
        val userZeta = 1.00f - 0.20f * params.elasticity.coerceIn(0f, 1f)
        return ((base + userZeta) * 0.5f).coerceIn(0.80f, 1.00f)
    }

    fun <T> micro(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): AnimationSpec<T> =
        if (reduced) snap() else spring(dampingRatio = damping(0.90f, params), stiffness = 520f * speedScale(params))

    fun <T> hover(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): AnimationSpec<T> =
        if (reduced) snap() else spring(dampingRatio = damping(0.92f, params), stiffness = 380f * speedScale(params))

    fun <T> selection(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): AnimationSpec<T> =
        if (reduced) snap() else spring(dampingRatio = damping(0.86f, params), stiffness = 320f * speedScale(params))

    fun <T> menu(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): AnimationSpec<T> =
        if (reduced) tween(REDUCED_MOTION_FADE_MS) else spring(dampingRatio = damping(0.85f, params), stiffness = 290f * speedScale(params))

    fun <T> sheet(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): AnimationSpec<T> =
        if (reduced) tween(REDUCED_MOTION_FADE_MS) else spring(dampingRatio = damping(0.84f, params), stiffness = 240f * speedScale(params))

    fun <T> module(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): AnimationSpec<T> =
        if (reduced) tween(REDUCED_MOTION_FADE_MS) else spring(dampingRatio = damping(0.86f, params), stiffness = 220f * speedScale(params))

    fun <T> workspace(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): AnimationSpec<T> =
        if (reduced) tween(REDUCED_MOTION_FADE_MS) else spring(dampingRatio = damping(0.92f, params), stiffness = 160f * speedScale(params))

    fun chartFloat(reduced: Boolean, params: StarXMotionParams = StarXMotionParams()): SpringSpec<Float> =
        if (reduced) spring(stiffness = 10_000f) else spring(dampingRatio = damping(0.94f, params), stiffness = 260f * speedScale(params))

    /**
     * Gaussian dock icon magnification capped strictly at `1.0 -> 1.12`.
     */
    fun dockIconScale(distancePx: Float, sigmaPx: Float = 88f, enabled: Boolean): Float {
        if (!enabled) return 1f
        val d = distancePx / sigmaPx.coerceAtLeast(1f)
        val bell = kotlin.math.exp(-(d * d) * 1.4f)
        return (1f + (DOCK_MAGNIFICATION_CAP - 1f) * bell).coerceIn(1f, DOCK_MAGNIFICATION_CAP)
    }
}
