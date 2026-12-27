precision highp float;
varying vec2 vUv;

// Dual-texture pipeline: sharp backdrop for Snell crystal refraction + pre-blurred
// Gaussian backdrop for silky Blur-Only, V2 Approx, and V3 Frost (zero sparse-tap ghosting!)
uniform sampler2D uBackdrop;
uniform sampler2D uBackdropBlur;
uniform vec2 uRes;
uniform vec2 uPointer;       // normalized [0..1]
uniform float uTime;
uniform int uMode;           // 0=Solid, 1=Blur-Only, 2=V2 Approx, 3=V3 Volumetric Crystal, 4=V3 Volumetric Frost
uniform float uThickness;    // owner default 0.57
uniform float uRefraction;   // owner default 0.70
uniform float uReflection;   // owner default 0.35
uniform float uTransparency; // owner default 1.00
uniform float uMerge;        // 0..1 smooth-min metaball merge separation
uniform float uDeform;       // pointer-reactive liquid pull intensity
uniform float uIsDark;       // 1.0 Obsidian Dark, 0.0 Porcelain Light

// Analytical rounded-box SDF (exact Euclidean distance + rounded corners)
float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Polynomial smooth minimum for surface-tension liquid merging/separation
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Scene SDF: primary optical capsule + one satellite liquid droplet clamped inside viewport bounds
float sceneSDF(vec2 p, vec2 center, vec2 halfSize, float radius) {
  vec2 off = (uPointer - 0.5) * uRes * 0.032 * uDeform;
  float mainLens = sdRoundBox(p - (center + off), halfSize, radius);

  // Satellite droplet: clamped strictly inside viewport margins so compare columns never clip!
  float dropR = min(halfSize.y * 0.62, min(uRes.x * 0.11, 42.0));
  float maxSep = max(halfSize.x * 0.35, uRes.x * 0.5 - dropR - 14.0);
  float rawSep = mix(halfSize.x * 0.30, halfSize.x * 1.15 + dropR * 0.55, uMerge);
  float sep = min(rawSep, maxSep);
  float bob = sin(uTime * 1.25) * (dropR * 0.10);
  float drop = sdRoundBox(p - (center + off * 0.6 + vec2(sep, bob)), vec2(dropR), dropR);

  // Smooth meniscus fillet when merging; crisp pinch when separating
  return smin(mainLens, drop, mix(dropR * 1.15, 7.0, uMerge));
}

// Smooth convex dome bevel height h(d)
float glassHeight(float d, float bevel) {
  float t = clamp(-d / max(bevel, 1.0), 0.0, 1.0);
  return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
}

// Smooth 5-tap micro-filter over pre-blurred Gaussian texture (zero duplicate ghost letters!)
vec3 sampleSmooth(sampler2D tex, vec2 uv, float radiusPx) {
  vec2 t = radiusPx / uRes;
  vec3 s = texture2D(tex, clamp(uv, 0.002, 0.998)).rgb * 0.40;
  s += texture2D(tex, clamp(uv + vec2( 1.0,  0.0) * t, 0.002, 0.998)).rgb * 0.15;
  s += texture2D(tex, clamp(uv + vec2(-1.0,  0.0) * t, 0.002, 0.998)).rgb * 0.15;
  s += texture2D(tex, clamp(uv + vec2( 0.0,  1.0) * t, 0.002, 0.998)).rgb * 0.15;
  s += texture2D(tex, clamp(uv + vec2( 0.0, -1.0) * t, 0.002, 0.998)).rgb * 0.15;
  return s;
}

void main() {
  vec2 px = vUv * uRes;
  vec2 center = uRes * 0.5;
  // Slightly inset horizontal half-size in narrow compare columns so satellite droplet has room!
  float maxW = uRes.x < 600.0 ? uRes.x * 0.29 : min(uRes.x * 0.31, 204.0);
  vec2 halfSize = vec2(maxW, min(uRes.y * 0.24, 108.0));
  float rad = min(halfSize.y, 60.0);

  float d = sceneSDF(px, center, halfSize, rad);
  float dSh = sceneSDF(px - vec2(0.0, -14.0), center, halfSize, rad);

  vec3 bg = texture2D(uBackdrop, vUv).rgb;
  float sh = smoothstep(32.0, -8.0, dSh) * (uIsDark > 0.5 ? 0.54 : 0.17);
  // Bounded stylized caustic bounce underneath lower meniscus edge (NOT photon tracing)
  float caust = exp(-pow((dSh - 5.0) / 15.0, 2.0)) * smoothstep(center.y + 40.0, center.y - 68.0, px.y);
  caust *= (uMode >= 3 ? (0.11 * uRefraction * uTransparency) : 0.0);
  vec3 outCol = bg * (1.0 - sh) + vec3(0.36, 0.94, 0.78) * caust;

  float aa = smoothstep(1.2, -1.2, d);
  if (aa <= 0.001) { gl_FragColor = vec4(outCol, 1.0); return; }

  vec3 g;
  if (uMode == 0) {
    // 0: Solid opaque matte reference surface
    g = uIsDark > 0.5 ? vec3(0.063, 0.071, 0.090) : vec3(1.0);
    float bdr = smoothstep(1.5, 0.0, abs(d));
    g = mix(g, uIsDark > 0.5 ? vec3(0.20, 0.22, 0.26) : vec3(0.82, 0.85, 0.89), bdr * 0.85);
  } else if (uMode == 1) {
    // 1: Honest smooth Blur-Only glassmorphism (Gaussian blur, ZERO Snell refraction)
    vec3 b = sampleSmooth(uBackdropBlur, vUv, 1.5);
    vec3 t = uIsDark > 0.5 ? vec3(0.08, 0.09, 0.12) : vec3(0.98, 0.99, 1.0);
    g = mix(b, t, uIsDark > 0.5 ? 0.34 : 0.40);
    g += vec3(1.0) * smoothstep(1.4, 0.0, abs(d)) * 0.18;
  } else if (uMode == 2) {
    // 2: V2 Approx (smooth Gaussian blur + saturation + top specular rim, zero Snell ray bend)
    vec3 b = sampleSmooth(uBackdropBlur, vUv, 1.0);
    float lm = dot(b, vec3(0.299, 0.587, 0.114));
    b = mix(vec3(lm), b, 1.25);
    vec3 t = uIsDark > 0.5 ? vec3(0.06, 0.08, 0.11) : vec3(0.96, 0.97, 0.99);
    g = mix(b, t, 0.22);
    float topRim = smoothstep(18.0, 0.0, abs(px.y - (center.y + halfSize.y))) * smoothstep(2.0, 0.0, abs(d));
    g += vec3(1.0) * (smoothstep(1.5, 0.0, abs(d)) * 0.16 + topRim * 0.46);
  } else {
    // 3: V3 Volumetric Crystal | 4: V3 Volumetric Frost (analytical SDF normal + Snell IOR 1.50 + Fresnel)
    float isFrost = (uMode == 4) ? 1.0 : 0.0;
    float bev = mix(19.0, 50.0, uThickness);
    float h0 = glassHeight(d, bev);
    float hx = glassHeight(sceneSDF(px + vec2(1.5, 0.0), center, halfSize, rad), bev);
    float hy = glassHeight(sceneSDF(px + vec2(0.0, 1.5), center, halfSize, rad), bev);
    vec2 gr = vec2(hx - h0, hy - h0) / 1.5;
    float nz = sqrt(max(0.06, 1.0 - min(0.94, dot(gr, gr) * 30.0)));
    vec3 N = normalize(vec3(-gr * 11.5 * (0.65 + uThickness), nz));
    vec3 V = vec3(0.0, 0.0, 1.0);

    float disp = 0.072 * uRefraction * uTransparency * (1.0 - 0.35 * isFrost);
    vec3 Rr = refract(-V, N, 1.0 / (1.50 - disp));
    vec3 Rg = refract(-V, N, 1.0 / 1.50);
    vec3 Rb = refract(-V, N, 1.0 / (1.50 + disp));

    float str = (32.0 + 54.0 * uRefraction) * uThickness * uTransparency;
    vec2 uvR = clamp(vUv + Rr.xy * str / uRes, 0.002, 0.998);
    vec2 uvG = clamp(vUv + Rg.xy * str / uRes, 0.002, 0.998);
    vec2 uvB = clamp(vUv + Rb.xy * str / uRes, 0.002, 0.998);

    // Crystal samples sharp backdrop with subtle micro-AA; Frost samples smooth Gaussian backdrop!
    vec3 ref;
    if (isFrost > 0.5) {
      ref.r = mix(sampleSmooth(uBackdropBlur, uvR, 1.2).r, texture2D(uBackdrop, uvR).r, 0.22);
      ref.g = mix(sampleSmooth(uBackdropBlur, uvG, 1.2).g, texture2D(uBackdrop, uvG).g, 0.22);
      ref.b = mix(sampleSmooth(uBackdropBlur, uvB, 1.2).b, texture2D(uBackdrop, uvB).b, 0.22);
    } else {
      ref.r = sampleSmooth(uBackdrop, uvR, 0.75).r;
      ref.g = sampleSmooth(uBackdrop, uvG, 0.75).g;
      ref.b = sampleSmooth(uBackdrop, uvB, 0.75).b;
    }

    float lm = dot(ref, vec3(0.299, 0.587, 0.114));
    ref = mix(vec3(lm), ref, mix(1.25, 1.15, isFrost));

    vec3 tint = uIsDark > 0.5 ? vec3(0.065, 0.075, 0.095) : vec3(0.985, 0.992, 1.0);
    g = mix(ref, tint, mix(0.07, 0.19, isFrost) * (0.62 + 0.38 * uThickness));

    float fres = pow(1.0 - max(0.0, dot(N, V)), 3.0);
    vec3 L = normalize(vec3((uPointer.x - 0.5) * 1.5, (uPointer.y - 0.5) * 1.2 + 0.55, 0.84));
    vec3 H = normalize(L + V);
    float spec = pow(max(0.0, dot(N, H)), mix(64.0, 22.0, isFrost)) * uReflection * 1.55;
    float broad = pow(max(0.0, dot(N, H)), 12.0) * uReflection * 0.28;
    float band = smoothstep(bev * 0.88, 0.0, -d);
    vec3 rimCol = uIsDark > 0.5 ? vec3(0.88, 0.95, 1.0) : vec3(1.0);
    vec3 bounce = mix(vec3(0.42, 0.94, 0.78), vec3(0.56, 0.80, 1.0), vUv.x);

    g += rimCol * (fres * uReflection * 1.20 + spec + broad);
    g += bounce * band * (0.075 * uRefraction * uTransparency);
    g += rimCol * smoothstep(1.3, 0.0, abs(d)) * (uIsDark > 0.5 ? 0.42 : 0.68);
  }
  gl_FragColor = vec4(mix(outCol, g, aa), 1.0);
}
