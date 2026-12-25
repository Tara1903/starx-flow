package com.starxflow.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import com.starxflow.designsystem.glass.StarXGlassSurface
import com.starxflow.designsystem.glass.currentOpticalBackendInfo
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.StarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXBrandPalette
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXWidthClass
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXEnvConfig
import com.starxflow.shared.core.StarXEnvironment
import java.io.File
import kotlin.system.exitProcess
import org.jetbrains.skia.Color as SkColor
import org.jetbrains.skia.Font
import org.jetbrains.skia.FontMgr
import org.jetbrains.skia.FontStyle
import org.jetbrains.skia.ImageFilter
import org.jetbrains.skia.Paint
import org.jetbrains.skia.RRect
import org.jetbrains.skia.Rect
import org.jetbrains.skia.RuntimeEffect
import org.jetbrains.skia.RuntimeShaderBuilder
import org.jetbrains.skia.Surface
import org.jetbrains.skia.EncodedImageFormat
import org.jetbrains.skia.Typeface

/**
 * Skia SKSL volumetric refraction shader that genuinely warps a live rasterized backdrop image
 * (`uniform shader backdrop`) with radial lens displacement, chromatic RGB separation,
 * directional specular sheen, and Fresnel rim glow.
 * Used directly by the M03 live optical refraction vs blur-only baseline prototype!
 */
private const val M03_REFRACTION_BACKDROP_SKSL = """
    uniform shader backdrop;
    uniform shader backdropSoft;
    uniform float2 rectOrigin;
    uniform float2 rectSize;
    uniform float cornerRadius;
    uniform float2 lightPos;
    uniform float strength;

    float sdRoundBox(float2 p, float2 b, float r) {
        float2 q = abs(p) - b + float2(r);
        return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
    }

    half4 main(float2 fragCoord) {
        float2 halfSize = rectSize * 0.5;
        float2 center = rectOrigin + halfSize;
        float2 p = fragCoord - center;
        float d = sdRoundBox(p, halfSize, cornerRadius); // negative inside
        float bezelWidth = 54.0;
        float bezel = smoothstep(-bezelWidth, 0.0, d); // 0 in core, 1 at rim
        float2 grad = normalize(p + float2(0.0001));

        // Chromatic RGB refraction displacement smoothly following rounded-rect SDF bezel
        float shift = pow(bezel, 1.45) * 12.0 * strength;
        float2 pR = fragCoord + grad * shift * 1.16;
        float2 pG = fragCoord + grad * shift * 0.94;
        float2 pB = fragCoord + grad * shift * 0.72;

        half4 coreR = backdropSoft.eval(pR);
        half4 coreG = backdropSoft.eval(pG);
        half4 coreB = backdropSoft.eval(pB);
        half4 edgeR = backdrop.eval(pR);
        half4 edgeG = backdrop.eval(pG);
        half4 edgeB = backdrop.eval(pB);

        half3 softRefract = half3(coreR.r, coreG.g, coreB.b);
        half3 crispRim = half3(edgeR.r, edgeG.g, edgeB.b);
        half3 refracted = mix(softRefract, crispRim, pow(bezel, 1.2) * 0.78);

        // Frosted emerald-obsidian interior scrim keeps text above WCAG AA contrast
        float2 local = (fragCoord - rectOrigin) / max(rectSize, float2(1.0));
        float dLight = length(local - lightPos);
        float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.4);
        float fresnel = pow(bezel, 2.2);

        half3 darkGlass = half3(0.055, 0.09, 0.075);
        half3 result = mix(refracted, darkGlass, mix(0.62, 0.24, bezel));
        result += half3(0.84, 1.0, 0.93) * (spec * 0.16 + fresnel * 0.26);
        return half4(clamp(result, 0.0, 1.0), 1.0);
    }
"""

/**
 * Headless Skia rasterizer proving REAL optical refraction vs blur-only baseline vs solid surface.
 * Writes PNG evidence + measured frame times JSON under `--capture-m03 <dir>`.
 */
private fun captureM03OpticalPrototype(outDir: File) {
    outDir.mkdirs()
    val w = 1280
    val h = 720
    val backdropSurface = Surface.makeRasterN32Premul(w, h)
    val bc = backdropSurface.canvas

    // Rich high-contrast backdrop with emerald/cyan geometric fields + crisp text for refraction proof
    bc.clear(SkColor.makeRGB(7, 12, 10))
    val p = Paint()
    val stripes = listOf(
        SkColor.makeRGB(16, 185, 129),
        SkColor.makeRGB(14, 165, 233),
        SkColor.makeRGB(245, 158, 11),
        SkColor.makeRGB(20, 184, 166)
    )
    for (i in 0..14) {
        p.color = stripes[i % stripes.size]
        p.alpha = 185
        bc.drawRect(Rect.makeXYWH(i * 96f - 40f, 0f, 38f, h.toFloat()), p)
    }
    p.color = SkColor.makeRGB(236, 253, 245)
    p.alpha = 235
    val typeface = FontMgr.default.matchFamilyStyle("Segoe UI", FontStyle.NORMAL)
        ?: FontMgr.default.matchFamilyStyle("Inter", FontStyle.NORMAL)
        ?: FontMgr.default.matchFamilyStyle(null, FontStyle.NORMAL)
    val titleFont = Font(typeface, 34f)
    val smallFont = Font(typeface, 18f)
    for (row in 0..6) {
        bc.drawString(
            "StarX Flow  •  Live Business OS  •  12,480 Conversations  •  €84,200 MRR  •  AI Workforce",
            36f,
            95f + row * 94f,
            titleFont,
            p
        )
    }
    val backdropImage = backdropSurface.makeImageSnapshot()
    val softSurface = Surface.makeRasterN32Premul(w, h)
    val softBlurPaint = Paint().apply {
        imageFilter = ImageFilter.makeBlur(11f, 11f, org.jetbrains.skia.FilterTileMode.CLAMP)
    }
    softSurface.canvas.drawImage(backdropImage, 0f, 0f, softBlurPaint)
    val backdropSoftImage = softSurface.makeImageSnapshot()
    val effect = RuntimeEffect.makeForShader(M03_REFRACTION_BACKDROP_SKSL)

    // Render 3-panel comparison: Refracted SKSL | Blur-Only Baseline | Reduced-Transparency Solid
    val frames = 20
    val refractTimesMs = mutableListOf<Double>()
    val blurTimesMs = mutableListOf<Double>()

    var finalPng: ByteArray? = null
    for (frame in 0 until frames) {
        val out = Surface.makeRasterN32Premul(w, h)
        val c = out.canvas
        c.drawImage(backdropImage, 0f, 0f)

        // Panel 1: Real SKSL Volumetric Refraction (SDF rounded-rect bezel + frosted core)
        val t0 = System.nanoTime()
        val rect1 = RRect.makeXYWH(48f, 150f, 360f, 420f, 28f)
        c.save()
        c.clipRRect(rect1, true)
        val builder = RuntimeShaderBuilder(effect).apply {
            child("backdrop", backdropImage.makeShader())
            child("backdropSoft", backdropSoftImage.makeShader())
            uniform("rectOrigin", 48f, 150f)
            uniform("rectSize", 360f, 420f)
            uniform("cornerRadius", 28f)
            uniform("lightPos", 0.25f + (frame % 10) * 0.05f, 0.22f)
            uniform("strength", 1.25f)
        }
        val shaderPaint = Paint().apply { shader = builder.makeShader() }
        c.drawRRect(rect1, shaderPaint)
        c.restore()
        val t1 = System.nanoTime()
        refractTimesMs.add((t1 - t0) / 1_000_000.0)

        // Panel 2: Blur-Only Baseline
        val t2 = System.nanoTime()
        val rect2 = RRect.makeXYWH(460f, 150f, 360f, 420f, 28f)
        c.save()
        c.clipRRect(rect2, true)
        val blurPaint = Paint().apply {
            imageFilter = ImageFilter.makeBlur(16f, 16f, org.jetbrains.skia.FilterTileMode.CLAMP)
        }
        c.drawImage(backdropImage, 0f, 0f, blurPaint)
        val overlayPaint = Paint().apply { color = SkColor.makeARGB(130, 15, 24, 20) }
        c.drawRRect(rect2, overlayPaint)
        c.restore()
        val t3 = System.nanoTime()
        blurTimesMs.add((t3 - t2) / 1_000_000.0)

        // Panel 3: Reduced-Transparency Solid Accessible Surface
        val rect3 = RRect.makeXYWH(872f, 150f, 360f, 420f, 28f)
        val solidPaint = Paint().apply { color = SkColor.makeARGB(255, 23, 30, 27) }
        c.drawRRect(rect3, solidPaint)

        // Crisp hairline rims & labels
        val borderPaint = Paint().apply {
            color = SkColor.makeARGB(160, 110, 231, 183)
            mode = org.jetbrains.skia.PaintMode.STROKE
            strokeWidth = 2f
        }
        c.drawRRect(rect1, borderPaint)
        c.drawRRect(rect2, borderPaint)
        c.drawRRect(rect3, borderPaint)

        val labelPaint = Paint().apply { color = SkColor.makeRGB(242, 246, 244) }
        val accentPaint = Paint().apply { color = SkColor.makeRGB(52, 211, 153) }
        c.drawString("1. StarX Liquid (SKSL Refraction)", 76f, 205f, smallFont, accentPaint)
        c.drawString("Radial lens displacement + dispersion", 76f, 235f, smallFont, labelPaint)
        c.drawString("2. Blur-Only Baseline", 488f, 205f, smallFont, accentPaint)
        c.drawString("Gaussian blur only (no refraction)", 488f, 235f, smallFont, labelPaint)
        c.drawString("3. Efficiency / Reduced Transparency", 900f, 205f, smallFont, accentPaint)
        c.drawString("Opaque readable high-contrast fallback", 900f, 235f, smallFont, labelPaint)

        val hdrPaint = Paint().apply { color = SkColor.makeARGB(235, 7, 10, 9) }
        c.drawRect(Rect.makeXYWH(0f, 0f, w.toFloat(), 66f), hdrPaint)
        c.drawString("StarX Flow Phase 7 — M03 Optical Prototype Gate (Desktop Skia SKSL, 1280x720)", 48f, 42f, smallFont, labelPaint)

        if (frame == frames - 1) {
            finalPng = out.makeImageSnapshot().encodeToData(EncodedImageFormat.PNG)?.bytes
        }
    }

    if (finalPng != null) {
        File(outDir, "desktop-m03-refraction-comparison.png").writeBytes(finalPng)
    }
    val avgRefract = refractTimesMs.average()
    val p95Refract = refractTimesMs.sorted()[((frames * 0.95).toInt()).coerceAtMost(frames - 1)]
    val avgBlur = blurTimesMs.average()
    val p95Blur = blurTimesMs.sorted()[((frames * 0.95).toInt()).coerceAtMost(frames - 1)]
    File(outDir, "desktop-m03-timings.json").writeText(
        """
        {
          "platform": "Windows JVM Compose Desktop (Skia SKSL raster surface)",
          "resolution": "1280x720",
          "frames": $frames,
          "refractionAvgMs": ${"%.3f".format(avgRefract)},
          "refractionP95Ms": ${"%.3f".format(p95Refract)},
          "blurBaselineAvgMs": ${"%.3f".format(avgBlur)},
          "blurBaselineP95Ms": ${"%.3f".format(p95Blur)},
          "liveRefractionShaderCompiled": true,
          "outputImage": "desktop-m03-refraction-comparison.png"
        }
        """.trimIndent()
    )
    println("M03 Desktop optical prototype captured to ${outDir.absolutePath}")
}

fun main(args: Array<String>) {
    val env = StarXEnvironment.fromKey(System.getProperty("starx.env") ?: System.getenv("STARX_ENV"))
    EnvironmentConfig.configure(
        StarXEnvConfig(
            environment = env,
            apiBaseUrl = System.getProperty("starx.apiBaseUrl") ?: "https://starx-flow.runs-on.dev",
            supabaseUrl = System.getProperty("starx.supabaseUrl") ?: "",
            supabaseAnonKey = System.getProperty("starx.supabaseAnonKey") ?: "",
            allowDesignLab = env != StarXEnvironment.PROD
        )
    )

    val captureIdx = args.indexOf("--capture-m03")
    if (captureIdx >= 0 && captureIdx + 1 < args.size) {
        captureM03OpticalPrototype(File(args[captureIdx + 1]))
        exitProcess(0)
    }

    application {
        val state = rememberWindowState(width = 1440.dp, height = 900.dp)
        Window(
            onCloseRequest = ::exitApplication,
            title = "StarX Flow — Business Operating System",
            state = state
        ) {
            StarXDesktopShell(widthDp = state.size.width.value.toInt())
        }
    }
}

@Composable
fun StarXDesktopShell(widthDp: Int) {
    var themeMode by remember { mutableStateOf(StarXLiquidThemeMode.DARK) }
    var reducedTransparency by remember { mutableStateOf(false) }
    var qualityTier by remember { mutableStateOf(StarXQualityTier.HIGH) }
    var selectedSection by remember { mutableStateOf("Business OS") }

    val widthClass = StarXWidthClass.fromWidthDp(widthDp)
    val sections = listOf(
        "Business OS", "Inbox", "CRM", "Calendar", "Orders",
        "AI Workforce", "Autopilot", "Knowledge", "Automation",
        "Connect", "Analytics", "Settings"
    ) + if (EnvironmentConfig.current.allowDesignLab) listOf("Design Lab") else emptyList()

    StarXLiquidTheme(
        themeMode = themeMode,
        environment = StarXLiquidEnvironment(
            qualityTier = qualityTier,
            reducedTransparency = reducedTransparency
        )
    ) {
        val colors = LocalStarXLiquidColors.current
        val backend = remember { currentOpticalBackendInfo() }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.linearGradient(
                        listOf(colors.canvas, StarXBrandPalette.Emerald800.copy(alpha = if (colors.isDark) 0.18f else 0.08f), colors.canvas)
                    )
                )
        ) {
            Row(modifier = Modifier.fillMaxSize().padding(14.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                // Functional Layer: StarX Liquid Sidebar
                StarXGlassSurface(
                    variant = StarXLiquidVariant.FROSTED,
                    shape = RoundedCornerShape(StarXRadii.xl),
                    lightAngle = Offset(0.22f, 0.14f),
                    modifier = Modifier.width(236.dp).fillMaxHeight().padding(0.dp)
                ) {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text("StarX Flow", color = colors.accentOnSurface, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                        Text("Adaptive: ${widthClass.name}", color = colors.textMuted, fontSize = 11.sp)
                        Spacer(Modifier.height(8.dp))
                        sections.forEach { item ->
                            val active = selectedSection == item
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) colors.accent.copy(alpha = 0.2f) else Color.Transparent)
                                    .clickable { selectedSection = item }
                                    .padding(horizontal = 12.dp, vertical = 8.dp)
                            ) {
                                Text(
                                    text = item,
                                    color = if (active) colors.accentOnSurface else colors.textSecondary,
                                    fontSize = 13.sp,
                                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal
                                )
                            }
                        }
                    }
                }

                // Content Layer: Opaque crisp business workspace surface
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .clip(RoundedCornerShape(StarXRadii.xl))
                        .background(colors.contentSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.xl))
                        .padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(selectedSection, color = colors.textPrimary, fontSize = 24.sp, fontWeight = FontWeight.Bold)
                            Text("Backend: ${backend.backendName} • ${backend.minApiNote}", color = colors.textMuted, fontSize = 12.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("Reduced Transparency", color = colors.textSecondary, fontSize = 12.sp)
                            Switch(checked = reducedTransparency, onCheckedChange = { reducedTransparency = it })
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StarXQualityTier.entries.forEach { tier ->
                            val selected = qualityTier == tier
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(if (selected) colors.accent else colors.elevatedSurface)
                                    .clickable { qualityTier = tier }
                                    .padding(horizontal = 14.dp, vertical = 7.dp)
                            ) {
                                Text(tier.label, color = if (selected) colors.onAccent else colors.textPrimary, fontSize = 12.sp)
                            }
                        }
                    }
                    Text(
                        text = if (selectedSection == "Design Lab")
                            "Non-production StarX Design Lab active. Run with --capture-m03 <dir> for reproducible SKSL refraction vs blur-only baseline raster proof."
                        else
                            "Connected to authoritative Next.js + Supabase backend (${EnvironmentConfig.current.apiBaseUrl}). Creem billing checkout opens in system browser only.",
                        color = colors.textSecondary,
                        fontSize = 14.sp
                    )
                }
            }
        }
    }
}
