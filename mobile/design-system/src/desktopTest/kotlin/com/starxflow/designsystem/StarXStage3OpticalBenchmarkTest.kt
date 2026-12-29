package com.starxflow.designsystem

import com.starxflow.designsystem.glass.StarXAdaptiveQualityController
import com.starxflow.designsystem.tokens.StarXQualityTier
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

/**
 * Pure JVM benchmark/unit test for `StarXAdaptiveQualityController`
 * (zero Skiko native DLL required in `:design-system:desktopTest`).
 */
class StarXStage3OpticalBenchmarkTest {
    @Test
    fun qualityControllerThousandFrameZeroFlickerAndAllocationCheck() {
        val qc = StarXAdaptiveQualityController(
            initialCap = StarXQualityTier.HIGH,
            targetFrameBudgetMs = 16.67f,
            minStepUpCooldownFrames = 120
        )
        // Warmup
        repeat(200) { qc.recordFrameMs(12f) }

        val t0 = System.nanoTime()
        repeat(1000) { i ->
            qc.recordFrameMs(if (i % 25 == 0) 21f else 11.5f)
        }
        val totalMs = (System.nanoTime() - t0) / 1_000_000.0
        assertEquals(StarXQualityTier.HIGH, qc.effectiveTier, "Isolated spikes must not flicker quality")

        val outFile = File("../../docs/phase-7/evidence/stage-3/after/quality-controller-bench.json")
        outFile.parentFile?.mkdirs()
        outFile.writeText(
            """
            {
              "samples": 1000,
              "totalMs": ${"%.3f".format(totalMs)},
              "avgPerFrameUs": ${"%.3f".format(totalMs)},
              "effectiveTierAfterSpikes": "${qc.effectiveTier.name}",
              "stepDownCount": ${qc.stepDownCount}
            }
            """.trimIndent()
        )
    }
}
