package com.starxflow.designsystem.glass

import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import com.starxflow.designsystem.tokens.StarXQualityTier

/**
 * Shared single-source-of-truth SKSL / AGSL volumetric optical shader math — StarX Liquid V3.
 *
 * Faithful port of `docs/phase-7/liquid-v3/shaders/starx-liquid-v3.frag.glsl`:
 * - Exact analytical `sdRoundBox` SDF + smooth-minimum (`smin`) meniscus fillet for satellite droplets.
 * - Convex dome height profile `h(d) = sqrt(1 - (1 - t)^2)` & finite-difference surface normal.
 * - Snell's Law `IOR 1.50` 3-tap RGB spectral dispersion (`R: 1.50-disp`, `G: 1.50`, `B: 1.50+disp`).
 * - Schlick grazing Fresnel + pointer-driven Blinn-Phong specular catch-light + bounded caustic bounce.
 * - Dual-texture pipeline: sharp `backdrop` for crisp Crystal refraction; smooth Gaussian `backdropSoft`
 *   for velvety Frost, Blur-Only, and V2 Approx (zero sparse-tap ghost letters!).
 * - Zero `shader` function parameters (100% compatible with both Skia SkSL and Android AGSL API 33+).
 */
object StarXLiquidShaderSource {
    const val DESKTOP_BACKDROP_REFRACTION_SKSL = """
        uniform shader backdrop;
        uniform shader backdropSoft;
        uniform float2 surfaceOrigin;
        uniform float2 surfaceSize;
        uniform float cornerRadius;
        uniform float2 lightPos;
        uniform float thickness;
        uniform float refraction;
        uniform float reflection;
        uniform float transparency;
        uniform float morphProgress;
        uniform float isDark;
        uniform float variantMode; // 0=frosted, 1=clear, 2=tinted, 3=spatial, 4=sculpted

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
        }

        float glassHeight(float d, float bevel) {
            float t = clamp(-d / max(bevel, 1.0), 0.0, 1.0);
            return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
        }

        float smin(float a, float b, float k) {
            float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
            return mix(b, a, h) - k * h * (1.0 - h);
        }

        half3 boostSat(half3 c, half amount) {
            half luma = dot(c, half3(0.299, 0.587, 0.114));
            return clamp(mix(half3(luma), c, amount), half3(0.0), half3(1.0));
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(surfaceSize, float2(2.0)) * 0.5;
            float2 p = fragCoord - halfSize;
            float minHalf = min(halfSize.x, halfSize.y);
            float effRadius = clamp(cornerRadius + morphProgress * 4.0, 2.0, minHalf);
            float d = sdRoundBox(p, halfSize, effRadius);
            if (morphProgress > 0.01) {
                float dBlob = length(p) - minHalf * 0.94;
                d = smin(d, dBlob, 8.0 * morphProgress);
            }

            float isFrost = (variantMode == 1.0 || variantMode == 4.0) ? 0.0 : (variantMode == 3.0 ? 0.72 : 1.0);
            float bev = clamp(mix(9.0, 26.0, thickness), 6.0, minHalf * 0.72);
            float h0 = glassHeight(d, bev);
            float hx = glassHeight(sdRoundBox(p + float2(1.5, 0.0), halfSize, effRadius), bev);
            float hy = glassHeight(sdRoundBox(p + float2(0.0, 1.5), halfSize, effRadius), bev);
            float2 gr = float2(hx - h0, hy - h0) / 1.5;
            float nz = sqrt(max(0.08, 1.0 - min(0.92, dot(gr, gr) * 28.0)));
            float3 N = normalize(float3(-gr * 10.0 * (0.65 + thickness), nz));
            float3 V = float3(0.0, 0.0, 1.0);

            float disp = 0.072 * refraction * transparency * (1.0 - 0.35 * isFrost);
            float3 Rr = refract(-V, N, 1.0 / (1.50 - disp));
            float3 Rg = refract(-V, N, 1.0 / 1.50);
            float3 Rb = refract(-V, N, 1.0 / (1.50 + disp));

            float str = (14.0 + 30.0 * refraction) * (0.5 + 0.5 * thickness) * transparency;
            float2 winCoord = surfaceOrigin + fragCoord;
            float2 cR = winCoord + Rr.xy * str;
            float2 cG = winCoord + Rg.xy * str;
            float2 cB = winCoord + Rb.xy * str;

            half3 sharpCol = half3(backdrop.eval(cR).r, backdrop.eval(cG).g, backdrop.eval(cB).b);
            half3 softCol = half3(backdropSoft.eval(cR).r, backdropSoft.eval(cG).g, backdropSoft.eval(cB).b);
            half3 refr = mix(sharpCol, softCol, half(isFrost * 0.80));
            refr = boostSat(refr, half(mix(1.24, 1.14, isFrost)));

            // Neutral V3 Obsidian Dark / Porcelain Light optical tint (zero green wash!)
            half3 neutralTint = mix(half3(0.978, 0.984, 0.992), half3(0.068, 0.076, 0.098), half(isDark));
            half3 accentTint = mix(half3(0.90, 0.96, 0.94), half3(0.04, 0.14, 0.12), half(isDark));
            half3 tint = mix(neutralTint, accentTint, variantMode == 2.0 ? half(0.28) : half(0.0));

            float coreMix;
            if (variantMode == 1.0) {
                coreMix = isDark > 0.5 ? 0.14 : 0.18;
            } else if (variantMode == 4.0) {
                coreMix = isDark > 0.5 ? 0.18 : 0.24;
            } else if (variantMode == 3.0) {
                coreMix = isDark > 0.5 ? 0.44 : 0.54;
            } else {
                coreMix = isDark > 0.5 ? 0.42 : 0.52;
            }
            half3 res = mix(refr, tint, half(coreMix * (0.70 + 0.30 * thickness)));

            // V3.1 calibrated satin-optical Fresnel (kills plastic/chrome glare bands!)
            float fres = pow(1.0 - max(0.0, dot(N, V)), 3.6);
            float3 L = normalize(float3((lightPos.x - 0.5) * 1.1, (lightPos.y - 0.5) * 0.9 - 0.72, 0.96));
            float3 H = normalize(L + V);
            float spec = pow(max(0.0, dot(N, H)), mix(38.0, 14.0, isFrost)) * reflection * (isDark > 0.5 ? 0.26 : 0.32);
            float broad = pow(max(0.0, dot(N, H)), 6.0) * reflection * 0.065;
            float band = smoothstep(bev * 0.92, 0.0, -d);
            half3 rimCol = isDark > 0.5 ? half3(0.90, 0.94, 0.99) : half3(1.0, 1.0, 1.0);
            half3 bounce = mix(half3(0.42, 0.94, 0.78), half3(0.56, 0.80, 1.0), half(fragCoord.x / max(surfaceSize.x, 1.0)));

            res += rimCol * half(fres * reflection * (isDark > 0.5 ? 0.28 : 0.36) + spec + broad);
            if (variantMode == 4.0 || variantMode == 1.0) {
                res += bounce * half(band * 0.045 * refraction * transparency);
            }
            res += rimCol * half(smoothstep(1.2, 0.0, abs(d)) * (isDark > 0.5 ? 0.11 : 0.24));

            return half4(clamp(res, half3(0.0), half3(1.0)), half(1.0));
        }
    """

    /**
     * V3.1 local-coordinate SKSL shader bound directly to Compose's real-content `GraphicsLayer`
     * via `ImageFilter.makeRuntimeShader(builder, arrayOf("backdrop", "backdropSoft"), ...)`.
     * Refracts AND smoothly blurs ACTUAL rendered dashboard cards, charts, and typography behind
     * floating Dock, Command Palette, App Launcher, and Reveal Toolbar with ZERO metallic glare!
     */
    const val DESKTOP_LIVE_CONTENT_GLASS_SKSL = """
        uniform shader backdrop;
        uniform shader backdropSoft;
        uniform float2 surfaceSize;
        uniform float cornerRadius;
        uniform float2 lightPos;
        uniform float thickness;
        uniform float refraction;
        uniform float reflection;
        uniform float transparency;
        uniform float isDark;
        uniform float variantMode; // 0=frosted, 1=clear, 2=tinted, 3=spatial, 4=sculpted

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
        }

        float glassHeight(float d, float bevel) {
            float t = clamp(-d / max(bevel, 1.0), 0.0, 1.0);
            return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(surfaceSize, float2(2.0)) * 0.5;
            float2 p = fragCoord - halfSize;
            float minHalf = min(halfSize.x, halfSize.y);
            float effRadius = clamp(cornerRadius, 2.0, minHalf);
            float d = sdRoundBox(p, halfSize, effRadius);

            float isFrost = (variantMode == 1.0 || variantMode == 4.0) ? 0.0 : 1.0;
            float bev = clamp(mix(10.0, 26.0, thickness), 6.0, minHalf * 0.65);
            float h0 = glassHeight(d, bev);
            float hx = glassHeight(sdRoundBox(p + float2(1.5, 0.0), halfSize, effRadius), bev);
            float hy = glassHeight(sdRoundBox(p + float2(0.0, 1.5), halfSize, effRadius), bev);
            float2 gr = float2(hx - h0, hy - h0) / 1.5;
            float nz = sqrt(max(0.10, 1.0 - min(0.90, dot(gr, gr) * 20.0)));
            float3 N = normalize(float3(-gr * 7.5 * (0.60 + thickness), nz));
            float3 V = float3(0.0, 0.0, 1.0);

            float disp = 0.055 * refraction * transparency * (1.0 - 0.45 * isFrost);
            float3 Rr = refract(-V, N, 1.0 / (1.50 - disp));
            float3 Rg = refract(-V, N, 1.0 / 1.50);
            float3 Rb = refract(-V, N, 1.0 / (1.50 + disp));

            float str = (10.0 + 22.0 * refraction) * (0.45 + 0.55 * thickness) * transparency;
            float2 mx = max(surfaceSize - float2(1.0), float2(1.0));
            float2 cR = clamp(fragCoord + Rr.xy * str, float2(0.0), mx);
            float2 cG = clamp(fragCoord + Rg.xy * str, float2(0.0), mx);
            float2 cB = clamp(fragCoord + Rb.xy * str, float2(0.0), mx);

            half3 sharpCol = half3(backdrop.eval(cR).r, backdrop.eval(cG).g, backdrop.eval(cB).b);
            half3 softCol = half3(backdropSoft.eval(cR).r, backdropSoft.eval(cG).g, backdropSoft.eval(cB).b);
            half3 refr = mix(sharpCol, softCol, half(isFrost * 0.90 + 0.10));

            // Subtle neutral color vibrancy matching modern frosted glass without neon tint
            half luma = dot(refr, half3(0.299, 0.587, 0.114));
            refr = clamp(mix(half3(luma), refr, half(isDark > 0.5 ? 1.12 : 1.06)), half3(0.0), half3(1.0));

            half3 tint = mix(half3(0.975, 0.980, 0.990), half3(0.064, 0.072, 0.094), half(isDark));
            float coreMix;
            if (variantMode == 1.0) {
                coreMix = isDark > 0.5 ? 0.22 : 0.28;
            } else if (variantMode == 3.0) {
                // SPATIAL overlays (Command Palette, Approval Sheet): unmistakable frosted real-content glass!
                coreMix = isDark > 0.5 ? 0.56 : 0.64;
            } else {
                coreMix = isDark > 0.5 ? 0.44 : 0.50;
            }
            half3 res = mix(refr, tint, half(coreMix));

            // Ultra-soft satin Fresnel edge light — zero chrome / plastic glare bands!
            float fres = pow(1.0 - max(0.0, dot(N, V)), 3.8);
            float3 L = normalize(float3((lightPos.x - 0.5) * 0.9, -0.78, 0.95));
            float3 H = normalize(L + V);
            float spec = pow(max(0.0, dot(N, H)), 14.0) * reflection * (isDark > 0.5 ? 0.20 : 0.26);
            half3 rimCol = isDark > 0.5 ? half3(0.92, 0.95, 1.0) : half3(1.0, 1.0, 1.0);
            res += rimCol * half(fres * reflection * (isDark > 0.5 ? 0.24 : 0.34) + spec);
            res += rimCol * half(smoothstep(1.25, 0.0, abs(d)) * (isDark > 0.5 ? 0.12 : 0.26));

            return half4(clamp(res, half3(0.0), half3(1.0)), half(1.0));
        }
    """

    /**
     * Exact faithful SKSL port of `docs/phase-7/liquid-v3/shaders/starx-liquid-v3.frag.glsl`
     * for the 5-Way Optical Compare Lab (`uMode`: 0=Solid, 1=Blur-Only, 2=V2 Approx, 3=V3 Crystal, 4=V3 Frost).
     */
    const val DESKTOP_OPTICAL_LAB_SKSL = """
        uniform shader uBackdrop;
        uniform shader uBackdropBlur;
        uniform float2 uRes;
        uniform float2 uPointer;
        uniform float uTime;
        uniform float uMode;
        uniform float uThickness;
        uniform float uRefraction;
        uniform float uReflection;
        uniform float uTransparency;
        uniform float uMerge;
        uniform float uDeform;
        uniform float uIsDark;

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return min(max(q.x, q.y), 0.0) + length(max(q, float2(0.0))) - r;
        }

        float smin(float a, float b, float k) {
            float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
            return mix(b, a, h) - k * h * (1.0 - h);
        }

        float sceneSDF(float2 p, float2 center, float2 halfSize, float radius) {
            float2 off = (uPointer - float2(0.5)) * uRes * 0.032 * uDeform;
            float2 lensCenter = center + float2(-uRes.x * 0.04 * uMerge, 0.0) + off;
            float mainLens = sdRoundBox(p - lensCenter, halfSize, radius);
            float dropR = min(halfSize.y * 0.56, min(uRes.x * 0.10, 26.0));
            float maxSep = max(halfSize.x * 0.35, uRes.x * 0.5 - dropR - 8.0);
            float rawSep = mix(halfSize.x * 0.34, halfSize.x + dropR * 1.18, uMerge);
            float sep = min(rawSep, maxSep);
            float bob = sin(uTime * 1.35) * (dropR * 0.16);
            float drop = sdRoundBox(p - (lensCenter + float2(sep, bob)), float2(dropR), dropR);
            return smin(mainLens, drop, mix(dropR * 1.10, 8.0, uMerge));
        }

        float glassHeight(float d, float bevel) {
            float t = clamp(-d / max(bevel, 1.0), 0.0, 1.0);
            return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
        }

        half3 sampleSharp5(float2 p, float rPx) {
            float2 mx = uRes - float2(1.0);
            half3 s = uBackdrop.eval(clamp(p, float2(1.0), mx)).rgb * half(0.40);
            s += uBackdrop.eval(clamp(p + float2(rPx, 0.0), float2(1.0), mx)).rgb * half(0.15);
            s += uBackdrop.eval(clamp(p - float2(rPx, 0.0), float2(1.0), mx)).rgb * half(0.15);
            s += uBackdrop.eval(clamp(p + float2(0.0, rPx), float2(1.0), mx)).rgb * half(0.15);
            s += uBackdrop.eval(clamp(p - float2(0.0, rPx), float2(1.0), mx)).rgb * half(0.15);
            return s;
        }

        half3 sampleBlur5(float2 p, float rPx) {
            float2 mx = uRes - float2(1.0);
            half3 s = uBackdropBlur.eval(clamp(p, float2(1.0), mx)).rgb * half(0.40);
            s += uBackdropBlur.eval(clamp(p + float2(rPx, 0.0), float2(1.0), mx)).rgb * half(0.15);
            s += uBackdropBlur.eval(clamp(p - float2(rPx, 0.0), float2(1.0), mx)).rgb * half(0.15);
            s += uBackdropBlur.eval(clamp(p + float2(0.0, rPx), float2(1.0), mx)).rgb * half(0.15);
            s += uBackdropBlur.eval(clamp(p - float2(0.0, rPx), float2(1.0), mx)).rgb * half(0.15);
            return s;
        }

        half4 main(float2 fragCoord) {
            float2 px = fragCoord;
            float2 center = uRes * 0.5;
            float maxW = uRes.x < 340.0 ? uRes.x * 0.24 : min(uRes.x * 0.26, 128.0);
            float2 halfSize = float2(maxW, min(uRes.y * 0.23, 58.0));
            float rad = min(halfSize.y, 38.0);

            float d = sceneSDF(px, center, halfSize, rad);
            float dSh = sceneSDF(px - float2(0.0, 12.0), center, halfSize, rad);

            half3 bg = uBackdrop.eval(clamp(px, float2(1.0), uRes - float2(1.0))).rgb;
            float sh = smoothstep(28.0, -8.0, dSh) * (uIsDark > 0.5 ? 0.56 : 0.16);
            float caust = exp(-pow((dSh - 5.0) / 14.0, 2.0)) * smoothstep(center.y - 36.0, center.y + 62.0, px.y);
            caust *= (uMode >= 2.5 ? (0.12 * uRefraction * uTransparency) : 0.0);
            half3 outCol = bg * half(1.0 - sh) + half3(0.36, 0.94, 0.78) * half(caust);

            float aa = smoothstep(1.2, -1.2, d);
            if (aa <= 0.001) return half4(outCol, half(1.0));

            half3 g;
            if (uMode < 0.5) {
                g = uIsDark > 0.5 ? half3(0.059, 0.067, 0.086) : half3(1.0);
                float bdr = smoothstep(1.5, 0.0, abs(d));
                g = mix(g, uIsDark > 0.5 ? half3(0.20, 0.22, 0.27) : half3(0.82, 0.85, 0.89), half(bdr * 0.85));
            } else if (uMode < 1.5) {
                half3 b = sampleBlur5(px, 1.5);
                half3 t = uIsDark > 0.5 ? half3(0.08, 0.09, 0.12) : half3(0.98, 0.99, 1.0);
                g = mix(b, t, half(uIsDark > 0.5 ? 0.34 : 0.42));
                g += half3(1.0) * half(smoothstep(1.4, 0.0, abs(d)) * 0.18);
            } else if (uMode < 2.5) {
                half3 b = sampleBlur5(px, 1.0);
                half lm = dot(b, half3(0.299, 0.587, 0.114));
                b = mix(half3(lm), b, half(1.25));
                half3 t = uIsDark > 0.5 ? half3(0.06, 0.08, 0.11) : half3(0.96, 0.97, 0.99);
                g = mix(b, t, half(0.22));
                float topRim = smoothstep(16.0, 0.0, abs(px.y - (center.y - halfSize.y))) * smoothstep(2.0, 0.0, abs(d));
                g += half3(1.0) * half(smoothstep(1.5, 0.0, abs(d)) * 0.16 + topRim * 0.46);
            } else {
                float isFrost = (uMode >= 3.5) ? 1.0 : 0.0;
                float bev = mix(17.0, 44.0, uThickness);
                float h0 = glassHeight(d, bev);
                float hx = glassHeight(sceneSDF(px + float2(1.5, 0.0), center, halfSize, rad), bev);
                float hy = glassHeight(sceneSDF(px + float2(0.0, 1.5), center, halfSize, rad), bev);
                float2 gr = float2(hx - h0, hy - h0) / 1.5;
                float nz = sqrt(max(0.06, 1.0 - min(0.94, dot(gr, gr) * 30.0)));
                float3 N = normalize(float3(-gr * 11.5 * (0.65 + uThickness), nz));
                float3 V = float3(0.0, 0.0, 1.0);

                float disp = 0.072 * uRefraction * uTransparency * (1.0 - 0.35 * isFrost);
                float3 Rr = refract(-V, N, 1.0 / (1.50 - disp));
                float3 Rg = refract(-V, N, 1.0 / 1.50);
                float3 Rb = refract(-V, N, 1.0 / (1.50 + disp));

                float str = (26.0 + 48.0 * uRefraction) * uThickness * uTransparency;
                float2 pR = px + Rr.xy * str;
                float2 pG = px + Rg.xy * str;
                float2 pB = px + Rb.xy * str;

                half3 ref;
                if (isFrost > 0.5) {
                    ref.r = mix(sampleBlur5(pR, 1.2).r, uBackdrop.eval(clamp(pR, float2(1.0), uRes - 1.0)).r, half(0.22));
                    ref.g = mix(sampleBlur5(pG, 1.2).g, uBackdrop.eval(clamp(pG, float2(1.0), uRes - 1.0)).g, half(0.22));
                    ref.b = mix(sampleBlur5(pB, 1.2).b, uBackdrop.eval(clamp(pB, float2(1.0), uRes - 1.0)).b, half(0.22));
                } else {
                    ref.r = sampleSharp5(pR, 0.75).r;
                    ref.g = sampleSharp5(pG, 0.75).g;
                    ref.b = sampleSharp5(pB, 0.75).b;
                }

                half lm = dot(ref, half3(0.299, 0.587, 0.114));
                ref = mix(half3(lm), ref, half(mix(1.26, 1.15, isFrost)));
                half3 tint = uIsDark > 0.5 ? half3(0.060, 0.068, 0.088) : half3(0.985, 0.992, 1.0);
                g = mix(ref, tint, half(mix(0.06, 0.19, isFrost) * (0.62 + 0.38 * uThickness)));

                float fres = pow(1.0 - max(0.0, dot(N, V)), 3.0);
                float3 L = normalize(float3((uPointer.x - 0.5) * 1.5, (uPointer.y - 0.5) * 1.2 - 0.55, 0.84));
                float3 H = normalize(L + V);
                float spec = pow(max(0.0, dot(N, H)), mix(64.0, 22.0, isFrost)) * uReflection * 1.55;
                float broad = pow(max(0.0, dot(N, H)), 12.0) * uReflection * 0.28;
                float band = smoothstep(bev * 0.88, 0.0, -d);
                half3 rimCol = uIsDark > 0.5 ? half3(0.88, 0.95, 1.0) : half3(1.0);
                half3 bounce = mix(half3(0.42, 0.94, 0.78), half3(0.56, 0.80, 1.0), half(px.x / max(uRes.x, 1.0)));

                g += rimCol * half(fres * uReflection * 1.20 + spec + broad);
                g += bounce * half(band * 0.080 * uRefraction * uTransparency);
                g += rimCol * half(smoothstep(1.3, 0.0, abs(d)) * (uIsDark > 0.5 ? 0.42 : 0.68));
            }
            return half4(clamp(mix(outCol, g, half(aa)), half3(0.0), half3(1.0)), half(1.0));
        }
    """

    /**
     * Android AGSL V3 live backdrop refraction shader (API 33+).
     */
    const val ANDROID_AGSL_BACKDROP_SHADER = """
        uniform shader content;
        uniform float2 resolution;
        uniform float2 lightPos;
        uniform float thickness;
        uniform float refraction;
        uniform float reflection;
        uniform float transparency;
        uniform float cornerRadius;
        uniform float isDark;

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
        }

        float glassHeight(float d, float bevel) {
            float t = clamp(-d / max(bevel, 1.0), 0.0, 1.0);
            return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(resolution, float2(2.0)) * 0.5;
            float2 p = fragCoord - halfSize;
            float minHalf = min(halfSize.x, halfSize.y);
            float r = clamp(cornerRadius, 2.0, minHalf);
            float d = sdRoundBox(p, halfSize, r);
            float bev = clamp(mix(8.0, 22.0, thickness), 6.0, minHalf * 0.72);
            float h0 = glassHeight(d, bev);
            float hx = glassHeight(sdRoundBox(p + float2(1.5, 0.0), halfSize, r), bev);
            float hy = glassHeight(sdRoundBox(p + float2(0.0, 1.5), halfSize, r), bev);
            float2 gr = float2(hx - h0, hy - h0) / 1.5;
            float nz = sqrt(max(0.08, 1.0 - min(0.92, dot(gr, gr) * 26.0)));
            float3 N = normalize(float3(-gr * 9.5 * (0.65 + thickness), nz));
            float3 V = float3(0.0, 0.0, 1.0);

            float disp = 0.068 * refraction * transparency;
            float3 Rr = refract(-V, N, 1.0 / (1.50 - disp));
            float3 Rg = refract(-V, N, 1.0 / 1.50);
            float3 Rb = refract(-V, N, 1.0 / (1.50 + disp));
            float str = (12.0 + 24.0 * refraction) * (0.5 + 0.5 * thickness) * transparency;

            half4 refracted = half4(
                content.eval(clamp(fragCoord + Rr.xy * str, float2(0.0), resolution)).r,
                content.eval(clamp(fragCoord + Rg.xy * str, float2(0.0), resolution)).g,
                content.eval(clamp(fragCoord + Rb.xy * str, float2(0.0), resolution)).b,
                1.0
            );
            half luma = dot(refracted.rgb, half3(0.299, 0.587, 0.114));
            half3 satRgb = clamp(mix(half3(luma), refracted.rgb, half(isDark > 0.5 ? 1.12 : 1.06)), half3(0.0), half3(1.0));

            half3 tint = mix(half3(0.975, 0.980, 0.990), half3(0.064, 0.072, 0.094), half(isDark));
            half coreMix = half(isDark > 0.5 ? 0.62 : 0.70);
            half3 res = mix(satRgb, tint, coreMix * half(0.80 + 0.20 * thickness));

            // V3.1 satin Fresnel sheen — zero plastic glare bands!
            float fres = pow(1.0 - max(0.0, dot(N, V)), 3.8);
            float3 L = normalize(float3((lightPos.x - 0.5) * 0.9, -0.78, 0.95));
            float3 H = normalize(L + V);
            float spec = pow(max(0.0, dot(N, H)), 16.0) * reflection * (isDark > 0.5 ? 0.20 : 0.26);
            res += half3(0.95, 0.97, 1.0) * half(fres * reflection * (isDark > 0.5 ? 0.24 : 0.32) + spec + smoothstep(1.3, 0.0, abs(d)) * (isDark > 0.5 ? 0.12 : 0.26));
            return half4(clamp(res, half3(0.0), half3(1.0)), half(1.0));
        }
    """

    /**
     * Android AGSL V3 5-Way Optical Compare Lab shader (`API 33+`) over live `content` GraphicsLayer.
     */
    const val ANDROID_AGSL_OPTICAL_LAB_SHADER = """
        uniform shader content;
        uniform float2 uRes;
        uniform float2 uPointer;
        uniform float uTime;
        uniform float uMode;
        uniform float uThickness;
        uniform float uRefraction;
        uniform float uReflection;
        uniform float uTransparency;
        uniform float uMerge;
        uniform float uDeform;
        uniform float uIsDark;

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return min(max(q.x, q.y), 0.0) + length(max(q, float2(0.0))) - r;
        }

        float smin(float a, float b, float k) {
            float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
            return mix(b, a, h) - k * h * (1.0 - h);
        }

        float sceneSDF(float2 p, float2 center, float2 halfSize, float radius) {
            float2 off = (uPointer - float2(0.5)) * uRes * 0.032 * uDeform;
            float2 lensCenter = center + float2(-uRes.x * 0.04 * uMerge, 0.0) + off;
            float mainLens = sdRoundBox(p - lensCenter, halfSize, radius);
            float dropR = min(halfSize.y * 0.58, uRes.x * 0.11);
            float maxSep = max(halfSize.x * 0.35, uRes.x * 0.5 - dropR - uRes.x * 0.04);
            float rawSep = mix(halfSize.x * 0.36, halfSize.x + dropR * 1.10, uMerge);
            float sep = min(rawSep, maxSep);
            float bob = sin(uTime * 1.35) * (dropR * 0.15);
            float drop = sdRoundBox(p - (lensCenter + float2(sep, bob)), float2(dropR), dropR);
            return smin(mainLens, drop, mix(dropR * 1.10, max(8.0, dropR * 0.18), uMerge));
        }

        float glassHeight(float d, float bevel) {
            float t = clamp(-d / max(bevel, 1.0), 0.0, 1.0);
            return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
        }

        half3 sampleSoft(float2 p, float rPx) {
            float2 mx = uRes - float2(1.0);
            half3 s = content.eval(clamp(p, float2(1.0), mx)).rgb * half(0.28);
            s += content.eval(clamp(p + float2(rPx, 0.0), float2(1.0), mx)).rgb * half(0.18);
            s += content.eval(clamp(p - float2(rPx, 0.0), float2(1.0), mx)).rgb * half(0.18);
            s += content.eval(clamp(p + float2(0.0, rPx), float2(1.0), mx)).rgb * half(0.18);
            s += content.eval(clamp(p - float2(0.0, rPx), float2(1.0), mx)).rgb * half(0.18);
            return s;
        }

        half4 main(float2 fragCoord) {
            float2 px = fragCoord;
            float2 center = uRes * 0.5;
            float2 halfSize = float2(uRes.x * 0.25, uRes.y * 0.21);
            float rad = min(halfSize.y, uRes.y * 0.18);
            float d = sceneSDF(px, center, halfSize, rad);
            float dSh = sceneSDF(px - float2(0.0, 10.0), center, halfSize, rad);
            half3 bg = content.eval(clamp(px, float2(1.0), uRes - 1.0)).rgb;
            float sh = smoothstep(26.0, -8.0, dSh) * (uIsDark > 0.5 ? 0.52 : 0.16);
            half3 outCol = bg * half(1.0 - sh);
            float aa = smoothstep(1.2, -1.2, d);
            if (aa <= 0.001) return half4(outCol, half(1.0));

            half3 g;
            if (uMode < 0.5) {
                g = uIsDark > 0.5 ? half3(0.059, 0.067, 0.086) : half3(1.0);
                g = mix(g, uIsDark > 0.5 ? half3(0.20, 0.22, 0.27) : half3(0.82, 0.85, 0.89), half(smoothstep(1.5, 0.0, abs(d)) * 0.85));
            } else if (uMode < 1.5) {
                half3 b = sampleSoft(px, 5.5);
                half3 t = uIsDark > 0.5 ? half3(0.08, 0.09, 0.12) : half3(0.98, 0.99, 1.0);
                g = mix(b, t, half(uIsDark > 0.5 ? 0.34 : 0.42));
            } else if (uMode < 2.5) {
                half3 b = sampleSoft(px, 4.0);
                half3 t = uIsDark > 0.5 ? half3(0.06, 0.08, 0.11) : half3(0.96, 0.97, 0.99);
                g = mix(b, t, half(0.22));
                g += half3(1.0) * half(smoothstep(1.8, 0.0, abs(d)) * 0.30);
            } else {
                float isFrost = (uMode >= 3.5) ? 1.0 : 0.0;
                float bev = mix(halfSize.y * 0.28, halfSize.y * 0.62, uThickness);
                float h0 = glassHeight(d, bev);
                float hx = glassHeight(sceneSDF(px + float2(1.5, 0.0), center, halfSize, rad), bev);
                float hy = glassHeight(sceneSDF(px + float2(0.0, 1.5), center, halfSize, rad), bev);
                float2 gr = float2(hx - h0, hy - h0) / 1.5;
                float nz = sqrt(max(0.06, 1.0 - min(0.94, dot(gr, gr) * 28.0)));
                float3 N = normalize(float3(-gr * 10.5 * (0.65 + uThickness), nz));
                float3 V = float3(0.0, 0.0, 1.0);
                float disp = 0.072 * uRefraction * uTransparency * (1.0 - 0.35 * isFrost);
                float3 Rr = refract(-V, N, 1.0 / (1.50 - disp));
                float3 Rg = refract(-V, N, 1.0 / 1.50);
                float3 Rb = refract(-V, N, 1.0 / (1.50 + disp));
                float str = (uRes.y * 0.09 + uRes.y * 0.14 * uRefraction) * uThickness * uTransparency;
                half3 ref = isFrost > 0.5
                    ? half3(sampleSoft(px + Rr.xy * str, 4.5).r, sampleSoft(px + Rg.xy * str, 4.5).g, sampleSoft(px + Rb.xy * str, 4.5).b)
                    : half3(content.eval(clamp(px + Rr.xy * str, float2(1.0), uRes - 1.0)).r, content.eval(clamp(px + Rg.xy * str, float2(1.0), uRes - 1.0)).g, content.eval(clamp(px + Rb.xy * str, float2(1.0), uRes - 1.0)).b);
                half3 tint = uIsDark > 0.5 ? half3(0.060, 0.068, 0.088) : half3(0.985, 0.992, 1.0);
                g = mix(ref, tint, half(mix(0.06, 0.19, isFrost)));
                float fres = pow(1.0 - max(0.0, dot(N, V)), 3.0);
                float3 L = normalize(float3((uPointer.x - 0.5) * 1.5, (uPointer.y - 0.5) * 1.2 - 0.55, 0.84));
                float3 H = normalize(L + V);
                float spec = pow(max(0.0, dot(N, H)), mix(64.0, 22.0, isFrost)) * uReflection * 1.5;
                g += half3(0.90, 0.96, 1.0) * half(fres * uReflection * 1.15 + spec + smoothstep(1.3, 0.0, abs(d)) * 0.44);
            }
            return half4(clamp(mix(outCol, g, half(aa)), half3(0.0), half3(1.0)), half(1.0));
        }
    """
}

/**
 * Tracks active concurrent focal optical surfaces (target cap: 2 per frame).
 */
object StarXOpticalBudgetTracker {
    @Volatile var activeFocalLayers: Int = 0
}

@Stable
class StarXAdaptiveQualityController(
    initialCap: StarXQualityTier = StarXQualityTier.HIGH,
    private val targetFrameBudgetMs: Float = 16.67f,
    private val minStepUpCooldownFrames: Int = 0,
    private val minStepDownSamples: Int = 18
) {
    private val samples = FloatArray(30)
    private val sortedScratch = FloatArray(30)
    private var sampleCount = 0
    private var cursor = 0
    private var totalFramesSinceTransition = 0
    private var runningSum = 0f

    var userCapTier by mutableStateOf(initialCap)
        private set
    var effectiveTier by mutableStateOf(initialCap)
        private set
    var avgFrameMs by mutableFloatStateOf(0f)
        private set
    var p95FrameMs by mutableFloatStateOf(0f)
        private set
    var stepDownCount by mutableIntStateOf(0)
        private set
    var idleSuspended by mutableStateOf(true)
        private set

    fun setUserCap(tier: StarXQualityTier) {
        userCapTier = tier
        effectiveTier = tier
        resetSamples()
    }

    fun setIdle(idle: Boolean) {
        idleSuspended = idle
    }

    fun recordFrameMs(frameMs: Float) {
        if (frameMs <= 0f || frameMs.isNaN() || frameMs.isInfinite()) return
        if (sampleCount == samples.size) {
            runningSum -= samples[cursor]
        } else {
            sampleCount++
        }
        samples[cursor] = frameMs
        runningSum += frameMs
        cursor = (cursor + 1) % samples.size
        totalFramesSinceTransition++

        // Zero-allocation insertion sort on preallocated scratch buffer (max 30 floats)
        for (i in 0 until sampleCount) sortedScratch[i] = samples[i]
        for (i in 1 until sampleCount) {
            val key = sortedScratch[i]
            var j = i - 1
            while (j >= 0 && sortedScratch[j] > key) {
                sortedScratch[j + 1] = sortedScratch[j]
                j--
            }
            sortedScratch[j + 1] = key
        }
        avgFrameMs = runningSum / sampleCount
        val p95Idx = (sampleCount * 0.95f).toInt().coerceIn(0, sampleCount - 1)
        p95FrameMs = sortedScratch[p95Idx]

        if (sampleCount >= minStepDownSamples) {
            when {
                p95FrameMs > targetFrameBudgetMs * 1.45f && effectiveTier != StarXQualityTier.EFFICIENCY -> {
                    effectiveTier = when (effectiveTier) {
                        StarXQualityTier.ULTRA -> StarXQualityTier.HIGH
                        StarXQualityTier.HIGH, StarXQualityTier.CUSTOM -> StarXQualityTier.BALANCED
                        StarXQualityTier.BALANCED -> StarXQualityTier.EFFICIENCY
                        StarXQualityTier.EFFICIENCY -> StarXQualityTier.EFFICIENCY
                    }
                    stepDownCount++
                    resetSamples()
                }
                totalFramesSinceTransition >= minStepUpCooldownFrames &&
                    p95FrameMs < targetFrameBudgetMs * 0.72f &&
                    effectiveTier.ordinal > userCapTier.ordinal -> {
                    val next = (effectiveTier.ordinal - 1).coerceAtLeast(userCapTier.ordinal)
                    effectiveTier = StarXQualityTier.entries[next]
                    resetSamples()
                }
            }
        }
    }

    val estimatedFps: Int
        get() = if (avgFrameMs <= 0.1f) 0 else (1000f / avgFrameMs).toInt().coerceAtMost(240)

    private fun resetSamples() {
        sampleCount = 0
        cursor = 0
        runningSum = 0f
        totalFramesSinceTransition = 0
    }
}

@Stable
class StarXPointerLightState(initial: Offset = Offset(0.24f, 0.16f)) {
    var value by mutableStateOf(initial)
}

val LocalStarXPointerLight = compositionLocalOf { Offset(0.25f, 0.18f) }
val LocalStarXPointerLightState = compositionLocalOf<StarXPointerLightState?> { null }
val LocalStarXQualityController = compositionLocalOf<StarXAdaptiveQualityController?> { null }
