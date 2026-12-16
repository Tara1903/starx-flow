// Unified WebGL2 Shaders for StarX Flow Motion-First Prototype

export const PROTO_FIBRE_VERT = /* glsl */ `
  attribute float aT;
  attribute float aSide;
  attribute float aIdxNorm;
  attribute vec4 aSeedA;
  attribute vec4 aSeedB;

  uniform float uTime;
  uniform float uSpeedUp;
  uniform float uIntroGrow;
  uniform float uWallX;
  uniform float uRibbonWidth;
  uniform float uPortrait;
  uniform vec2 uPointer;

  // Morph track weights summed parametrically across continuous story time
  uniform float uWFan;
  uniform float uWBrush;
  uniform float uWBeam;
  uniform float uWHourglass;
  uniform float uWTube;
  uniform float uWIris;
  uniform float uChampagne;
  uniform float uTwist;

  varying float vT;
  varying float vSide;
  varying float vRand;
  varying float vDim;
  varying float vSatin;
  varying float vChampagneMix;
  varying float vIrisHot;

  const float TAU = 6.28318530718;

  // Catmull-Rom 3D cubic tube spine sweeping cleanly across viewport without slamming into camera
  vec3 evalTubeSpine(float t) {
    float a = t * TAU * 0.52 - 0.65;
    float x = mix(-3.4, 3.3, t) + sin(t * 4.4) * 0.55;
    float y = sin(t * 3.14159 * 1.25 - 0.35) * 1.15 - 0.18 * (1.0 - t);
    float z = mix(-1.2, 1.75, smoothstep(0.2, 0.85, t)) + cos(a) * 0.45;
    return vec3(x, y, z);
  }

  vec3 evalMorphPos(float t, vec4 sa, vec4 sb, float idxN, out float dimOut, out float satinOut) {
    float effT = min(t, max(0.01, uIntroGrow * (0.72 + 0.28 * sa.y)));
    float flowTime = uTime * (0.85 + 0.55 * sb.x) + uSpeedUp * 0.9;
    float travelWave = sin(effT * (2.6 + sb.y * 2.2) + sa.z * TAU - flowTime)
                     * (0.08 + 0.14 * sb.z) * smoothstep(0.0, 0.35, effT);

    // 0: HERO FAN + PARTICLE WALL (grows from right horizon +x toward -x, dims left of uWallX)
    float fanSpan = mix(6.2, 4.4, uPortrait);
    float fanX = mix(3.4, 3.4 - fanSpan, effT);
    float targetAngle = (sa.x - 0.5) * mix(2.2, 1.55, uPortrait);
    float bendCurve = mix(1.0 - exp(-effT * 3.2), 1.0 - exp(-effT * effT * 5.2), sa.w);
    float fanY = targetAngle * bendCurve * 1.65 + travelWave + mix(0.0, 0.55, uPortrait);
    float fanZ = (sb.w - 0.5) * 2.1 + (sa.w > 0.965 ? 2.6 : 0.0); // 3.5% pass near camera lens for DoF bokeh
    vec3 posFan = vec3(fanX, fanY, fanZ);

    // 1: DROOPING TRUMPET BRUSH (tight throat at glowing wall node -> flared heavy gravity curves)
    float brushX = mix(0.65, -3.5, effT);
    float neck = smoothstep(0.05, 0.42, effT);
    float branch = (sa.x - 0.5) * 2.4 * neck;
    float droop = -pow(effT, 1.65) * 1.45 * (0.4 + 0.8 * sb.z);
    float brushY = branch + droop + travelWave * 0.75;
    float brushZ = (sa.w - 0.5) * 1.4 * neck;
    vec3 posBrush = vec3(brushX, brushY, brushZ);

    // 2: FOCUSED WAVEGUIDE BEAM / HORN
    float beamX = mix(-3.6, 3.6, effT);
    float hornR = 0.05 + 0.65 * pow(abs(effT - 0.5) * 2.0, 1.6);
    float beamAngle = idxN * TAU;
    vec3 posBeam = vec3(
      beamX,
      sin(beamAngle) * hornR + travelWave * 0.35,
      cos(beamAngle) * hornR * 0.85
    );

    // 3: RULED 72-STRAND TWISTED HOURGLASS (straight taut hyperboloid cords between counter-rotated rings)
    float snapAng = floor(idxN * 72.0) / 72.0 * TAU;
    float hgScale = mix(1.0, 0.62, uPortrait);
    float rRing = 1.45 * hgScale;
    vec3 endA = vec3(-2.1 * hgScale, cos(snapAng) * rRing, sin(snapAng) * rRing);
    float twistedAng = snapAng + uTwist;
    vec3 endB = vec3( 2.1 * hgScale, cos(twistedAng) * rRing, sin(twistedAng) * rRing);
    vec3 posHourglass = mix(endA, endB, effT);
    posHourglass.y += travelWave * 0.14;

    // 4: BRAIDED SATIN CATMULL-ROM TUBE FLY-PAST
    vec3 spine = evalTubeSpine(effT);
    float ph = sa.y * TAU;
    float braidR = 0.08 + 0.09 * sb.x;
    vec3 posTube = spine + vec3(cos(ph + effT * 10.0), sin(ph + effT * 10.0), 0.0) * braidR;

    // 5: RADIAL EXPANDING IRIS AROUND RISING 48->0 WORKSTATION (sits cleanly behind workstation halo)
    float irisPhi = idxN * TAU + sa.z * 0.14 + uTime * 0.04;
    float rMin = mix(1.05, 0.68, uPortrait);
    float rMax = mix(3.15, 1.95, uPortrait) * (0.86 + 0.24 * sa.x);
    float rCur = mix(rMin, rMax, effT);
    vec3 posIris = vec3(cos(irisPhi) * rCur, sin(irisPhi) * rCur * 0.86 + 0.04, -1.65 + effT * 0.45);

    float wSum = max(0.0001, uWFan + uWBrush + uWBeam + uWHourglass + uWTube + uWIris);
    vec3 p = (
      posFan * uWFan +
      posBrush * uWBrush +
      posBeam * uWBeam +
      posHourglass * uWHourglass +
      posTube * uWTube +
      posIris * uWIris
    ) / wSum;

    // Subtle pointer parallax field tilt
    p.xy += uPointer * (0.14 * (0.3 + abs(p.z) * 0.12));

    // Particle Wall left-side fade only during Fan phase (soft feathered edge, no hard wall seam)
    float wallEdge = uWallX + (sa.y - 0.5) * 0.16;
    float leftOfWall = 1.0 - smoothstep(wallEdge - 0.42, wallEdge + 0.16, fanX);
    dimOut = mix(1.0, 1.0 - 0.72 * leftOfWall, clamp(uWFan / wSum, 0.0, 1.0));

    // Satin tube shading & additive density taper so bundled tube/brush strands never clip pure white
    float rim = pow(abs(cos(ph)), 2.0);
    float tubeTaper = mix(1.0, (0.18 + 0.68 * rim) * (idxN < 0.35 ? 1.0 : 0.22), clamp(uWTube / wSum, 0.0, 1.0));
    float brushTaper = mix(1.0, 0.58 + 0.42 * sa.w, clamp(uWBrush / wSum, 0.0, 1.0));
    satinOut = tubeTaper * brushTaper;

    return p;
  }

  void main() {
    float dummyDim1, dummyDim2, dummyS1, dummyS2;
    vec3 p0 = evalMorphPos(aT, aSeedA, aSeedB, aIdxNorm, dummyDim1, dummyS1);
    vec3 p1 = evalMorphPos(min(1.0, aT + 0.014), aSeedA, aSeedB, aIdxNorm, dummyDim2, dummyS2);

    vec4 mv0 = modelViewMatrix * vec4(p0, 1.0);
    vec4 mv1 = modelViewMatrix * vec4(p1, 1.0);

    vec2 scrDir = normalize(mv1.xy - mv0.xy + vec2(0.0001, 0.0));
    vec2 scrNormal = vec2(-scrDir.y, scrDir.x);

    // Depth-of-field subtle optical widening for foreground strands near camera
    float camDist = max(0.6, -mv0.z);
    float dofSpread = clamp(abs(camDist - 5.2) * 0.006, 0.0, 0.045);
    float width = (uRibbonWidth * (6.0 / camDist) * (0.65 + 0.85 * aSeedB.w) + dofSpread);

    mv0.xy += scrNormal * (aSide * width);
    gl_Position = projectionMatrix * mv0;

    vT = aT;
    vSide = aSide;
    vRand = aSeedB.w;
    vDim = dummyDim1 / max(1.0, 1.0 + dofSpread * 18.0);
    vSatin = dummyS1;
    vChampagneMix = uChampagne * smoothstep(0.35, 0.78, aT + (aSeedA.x - 0.5) * 0.16);
    vIrisHot = uWIris * (1.0 - aT);
  }
`;

export const PROTO_FIBRE_FRAG = /* glsl */ `
  varying float vT;
  varying float vSide;
  varying float vRand;
  varying float vDim;
  varying float vSatin;
  varying float vChampagneMix;
  varying float vIrisHot;

  uniform float uIntensity;
  uniform float uIntroGrow;

  vec3 toLin(vec3 s) { return s * s; }

  void main() {
    float x = abs(vSide);
    float body = exp(-x * x * 2.5) + 0.65 * exp(-x * x * 14.0);
    float tipFade = smoothstep(0.0, 0.08, vT) * smoothstep(min(1.0, uIntroGrow + 0.06), max(0.0, uIntroGrow - 0.06), vT);
    float tailFade = smoothstep(1.0, 0.90, vT);

    vec3 deepForest = toLin(vec3(0.078, 0.490, 0.357));   // #147D5B
    vec3 emeraldCore = toLin(vec3(0.098, 0.710, 0.514));  // #19B583
    vec3 emeraldBright = toLin(vec3(0.204, 0.827, 0.600)); // #34D399
    vec3 mintHot = toLin(vec3(0.647, 0.910, 0.812));      // #A5E8CF
    vec3 champagne = toLin(vec3(0.949, 0.839, 0.627));    // #F2D6A0

    vec3 col = mix(deepForest, emeraldCore, 0.35 + 0.65 * vRand);
    col = mix(col, emeraldBright, exp(-x * x * 8.0) * 0.55);
    col = mix(col, mintHot, (exp(-x * x * 18.0) * 0.5 + vIrisHot * 0.65));
    col = mix(col, champagne, vChampagneMix * 0.92);

    float energy = body * tipFade * tailFade * vDim * vSatin * uIntensity * (0.28 + 0.42 * vRand);
    gl_FragColor = vec4(col * energy, clamp(energy, 0.0, 1.0));
  }
`;

export const BEAD_VERT = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform float uWallX;
  uniform float uBeadVisibility;
  uniform float uBokehMode;
  uniform float uPortrait;
  uniform float uDpr;

  varying float vBright;
  varying float vBokeh;
  varying float vChampagne;

  void main() {
    float isBokeh = step(0.84, aSeed.x);
    float spreadY = (aSeed.y - 0.5) * mix(3.4, 2.2, uPortrait);
    float jitterX = sin(uTime * 0.7 + aSeed.z * 6.283) * 0.06;
    float wallPosX = mix(uWallX + (aSeed.z - 0.5) * 0.14 + jitterX, (aSeed.z - 0.5) * 6.2 - uTime * 0.06, isBokeh);
    float waveY = spreadY + cos(uTime * 0.55 + aSeed.w * 6.283) * 0.09;
    float z = mix((aSeed.w - 0.5) * 1.4, 1.8 * aSeed.w, isBokeh);

    vec4 mv = modelViewMatrix * vec4(wallPosX, waveY, z, 1.0);
    gl_Position = projectionMatrix * mv;

    float dist = max(0.8, -mv.z);
    float dotPx = (3.5 + aSeed.w * aSeed.w * 10.0) * (6.0 / dist);
    float bokehPx = (14.0 + aSeed.w * aSeed.w * 96.0) * uBokehMode;
    gl_PointSize = clamp(mix(dotPx, bokehPx, isBokeh) * uDpr, 1.0, 120.0);

    vBright = uBeadVisibility * (0.7 + 1.2 * aSeed.w) * mix(1.0, 0.34, isBokeh);
    vBokeh = isBokeh;
    vChampagne = step(0.75, aSeed.y);
  }
`;

export const BEAD_FRAG = /* glsl */ `
  varying float vBright;
  varying float vBokeh;
  varying float vChampagne;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    float soft = mix(exp(-r * r * 5.2), smoothstep(1.0, 0.15, r), vBokeh);
    vec3 emerald = vec3(0.204, 0.827, 0.600);
    vec3 mint = vec3(0.647, 0.910, 0.812);
    vec3 col = mix(emerald, mint, (1.0 - r) * 0.7);
    col = col * col;
    gl_FragColor = vec4(col * soft * vBright, soft * vBright);
  }
`;

export const BLUR9_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// 9-tap separable Gaussian blur (01_Energy_Fibres.md Section 1)
export const BLUR9_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec2 uDir;
  varying vec2 vUv;

  void main() {
    vec4 sum = texture2D(uTex, vUv) * 0.227027;
    sum += texture2D(uTex, vUv + uDir * 1.384615) * 0.316216;
    sum += texture2D(uTex, vUv - uDir * 1.384615) * 0.316216;
    sum += texture2D(uTex, vUv + uDir * 3.230769) * 0.070270;
    sum += texture2D(uTex, vUv - uDir * 3.230769) * 0.070270;
    gl_FragColor = sum;
  }
`;

// Final two-level bloom + HDR 1 - exp(-c*0.95) curve composited over Obsidian stage
export const BLOOM_COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D uSharp;
  uniform sampler2D uBlurQuarter;
  uniform sampler2D uBlurEighth;
  uniform float uTime;
  uniform float uChampagneTint;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 sharp = texture2D(uSharp, vUv).rgb;
    vec3 b4 = texture2D(uBlurQuarter, vUv).rgb;
    vec3 b8 = texture2D(uBlurEighth, vUv).rgb;

    vec3 linearRadiance = sharp + b4 * 0.34 + b8 * 0.44;
    // Dynamic environment stage ground shift: #050908 obsidian -> subtle forest/champagne wash
    vec3 obsidianLin = vec3(0.020, 0.035, 0.031);
    obsidianLin *= obsidianLin;
    vec3 warmWash = vec3(0.055, 0.042, 0.024);
    warmWash *= warmWash;
    vec3 stageCol = mix(obsidianLin, warmWash, uChampagneTint * 0.55);

    vec3 hdrMapped = 1.0 - exp(-(stageCol + linearRadiance) * 0.95);
    vec3 srgb = pow(max(hdrMapped, vec3(0.0)), vec3(1.0 / 2.2));
    // Micro optical grain +-0.008
    srgb += (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.014;
    gl_FragColor = vec4(srgb, 1.0);
  }
`;

// VEKTOR LAB x 21st #44872 Cylindrical Lens Carousel Card Shaders
export const LENS_CARD_VERT = /* glsl */ `
  uniform float uX;
  uniform float uBend;
  uniform float uVel;
  uniform float uScale;
  uniform float uIntro;
  uniform vec2 uRes;

  varying vec2 vUv;
  varying float vX;

  void main() {
    vUv = uv;
    float W = uRes.x;
    float H = uRes.y;
    float isMob = step(W, 760.0);

    float cardW = min(mix(W * 0.21, W * 0.56, isMob), H * 0.44) * uScale;
    float cardH = cardW * 1.28;

    vec2 p = vec2(uX * W + (uv.x - 0.5) * cardW, (uv.y - 0.5) * cardH);
    p.y -= (1.0 - uIntro) * H * 0.25;

    vec2 n = p / (uRes * 0.5);
    float x = clamp(n.x, -1.4, 1.4);
    n.y *= 1.0 + uBend * x * x;
    n.y += uVel * 0.045 * sin(uv.x * 3.14159) * (uv.y - 0.5);
    n.x *= 1.0 - 0.06 * uBend * x * x;

    vX = x;
    gl_Position = vec4(n, 0.0, 1.0);
  }
`;

export const LENS_CARD_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHover;
  uniform float uAlpha;
  uniform float uVel;

  varying vec2 vUv;
  varying float vX;

  float sdBox(vec2 p, vec2 b, float r) {
    vec2 d = abs(p) - b + r;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
  }

  void main() {
    float ca = (0.0014 + 0.0052 * vX * vX) * (1.0 + abs(uVel) * 0.85);
    float r = texture2D(uMap, clamp(vUv + vec2(ca, 0.0), 0.001, 0.999)).r;
    float g = texture2D(uMap, clamp(vUv, 0.001, 0.999)).g;
    float b = texture2D(uMap, clamp(vUv - vec2(ca, 0.0), 0.001, 0.999)).b;
    vec3 col = vec3(r, g, b);

    col *= 1.0 - 0.42 * min(1.0, vX * vX);
    float d = sdBox(vUv - 0.5, vec2(0.465, 0.465), 0.036);
    float rim = smoothstep(-0.025, 0.0, d);
    col += vec3(0.204, 0.827, 0.600) * rim * (0.28 + 0.35 * uHover);

    float mask = smoothstep(0.008, -0.008, d) * uAlpha;
    gl_FragColor = vec4(col, mask);
  }
`;
