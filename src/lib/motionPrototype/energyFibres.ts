import { pulse, ramp } from './timelineV2';
import { sampleTrack } from './math';

export const ENERGY_STAGE = '#020704';

const cameraDepth = [
  { t: 0, v: 6.6 }, { t: .13, v: 3.95 }, { t: .24, v: 5.65 },
  { t: .44, v: 6.05 }, { t: .59, v: 5.4 }, { t: .70, v: 2.45 },
  { t: .81, v: 7.4 }, { t: 1, v: 7.4 },
];

export function evaluateEnergyFibres(progress: number, portrait: boolean) {
  const travel = pulse(.59, .68, .70, .79, progress);
  const closeWall = pulse(.025, .125, .135, .23, progress);
  return {
    fan: 1 - ramp(.115, .26, progress),
    brush: pulse(.11, .25, .32, .46, progress),
    beam: pulse(.30, .43, .49, .57, progress),
    hourglass: pulse(.45, .55, .60, .68, progress),
    tube: pulse(.58, .66, .715, .79, progress),
    iris: pulse(.715, .81, .865, .955, progress),
    wall: pulse(.015, .072, .13, .235, progress) + pulse(.255, .32, .36, .45, progress),
    node: pulse(.09, .155, .29, .41, progress),
    opening: 1 - ramp(.04, .19, progress),
    brushLift: ramp(.20, .365, progress),
    twist: ramp(.43, .62, progress),
    irisOpen: ramp(.73, .865, progress),
    wallX: .38 - ramp(.23, .39, progress) * .83,
    camera: [
      (portrait ? .18 : .5) * closeWall - (portrait ? .25 : .9) * travel,
      .10 + .20 * closeWall + .36 * travel,
      sampleTrack(cameraDepth, progress) * (1 + (portrait ? .1 * (1 - ramp(.68, .81, progress)) : 0)),
    ] as const,
    bank: (-.13 * pulse(.43, .52, .55, .62, progress) + .31 * travel) * (portrait ? .26 : 1),
  };
}

const paths = /* glsl */ `
  uniform float uTime;
  uniform float uPortrait;
  uniform float uGrowth;
  uniform float uFan;
  uniform float uBrush;
  uniform float uBeam;
  uniform float uHourglass;
  uniform float uTube;
  uniform float uIris;
  uniform float uWallX;
  uniform float uBrushLift;
  uniform float uTwist;
  uniform float uIrisOpen;
  uniform vec2 uPointer;
  uniform sampler2D uPath;

  const float TAU = 6.2831853;

  vec3 pathAt(float t) {
    float sampleIndex = clamp(t, 0.0, 1.0) * 127.0;
    float left = floor(sampleIndex);
    return mix(
      texture2D(uPath, vec2((left + .5) / 128.0, .5)).xyz,
      texture2D(uPath, vec2((min(left + 1.0, 127.0) + .5) / 128.0, .5)).xyz,
      fract(sampleIndex)
    );
  }

  vec3 centre(float t, vec4 a, vec4 b, float strand) {
    float wave = sin(t * (3.7 + b.x * 3.5) + a.z * TAU - uTime * (.62 + b.y * .85));
    float root = mix(4.5, 2.45, uPortrait);
    float span = mix(7.8, 4.45, uPortrait);
    float lane = mix(a.x, floor(a.x * 7.0 + .5) / 7.0, step(.45, b.w) * .57);
    float fanSpread = mix(2.6, 1.45, uPortrait);
    float bent = mix(1.0 - exp(-t * 5.0), 1.0 - exp(-t * t * 4.0), a.w);
    float shiftY = mix(.08, .8, uPortrait);
    vec3 fan = vec3(root - span * t,
      shiftY + (lane - .5) * fanSpread * bent + t * t * .47 +
      wave * (.055 + .16 * b.z) * sin(t * 1.9),
      (b.w - .5) * (.85 + 1.45 * t) + step(.957, a.y) * .98);

    float neck = clamp((t - .40) / .60, 0.0, 1.0);
    float throat = mix(uWallX + .15, root * .78, uBrushLift);
    float x = t < .40 ? mix(root, throat, t / .40) : throat - neck * span * .88;
    float y = mix(.04, .75, uBrushLift) + uPortrait * .32;
    float split = (a.x - .5) * mix(1.85, 2.9, uBrushLift) * (1.0 - exp(-neck * 4.1));
    float droop = pow(neck, 1.8) * mix(1.42, .08, uBrushLift);
    vec3 brush = vec3(x, y + split - droop + wave * neck * .20, (a.w - .5) * neck * 1.55);

    float phase = strand * TAU;
    float horn = .045 + pow(abs(2.0 * t - 1.0), 2.0) * .55;
    float spread = mix(1.0, .7, uPortrait);
    vec3 beam = vec3(mix(4.0, -4.0, t) * spread, sin(phase) * horn + wave * .075, cos(phase) * horn);
    float ordered = floor(strand * 72.0) / 72.0 * TAU;
    float radius = mix(1.45, .91, uPortrait) * (1.0 - uTube * .82);
    float angle = ordered + mix(.5, 2.82, uTwist);
    vec3 hourglass = mix(vec3(-2.15 * spread, cos(ordered) * radius, sin(ordered) * radius),
                         vec3(2.15 * spread, cos(angle) * radius, sin(angle) * radius), t);
    float roll = mix(-.25, -1.30, uTwist);
    hourglass.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * hourglass.xy;
    hourglass.y += .40 * uPortrait;

    vec3 tube = vec3(0.0);
    if (uTube > 0.0) {
      vec3 spine = pathAt(t);
      float braid = .028 + .074 * sqrt(b.x);
      float orbit = a.z * TAU + t * 14.0 - uTime * .20;
      tube = spine * mix(1.0, .75, uPortrait) +
        vec3(cos(orbit), sin(orbit), cos(orbit + .80) * .62) * braid;
    }

    float aperture = mix(.09, .69, uIrisOpen);
    float ray = mix(aperture, aperture + mix(1.46, 2.24, uIrisOpen) * (.83 + .3 * b.y), t);
    vec3 iris = vec3(cos(phase) * ray, sin(phase) * ray * .72, -.9 - t * .42);
    iris.xy += vec2(mix(1.35, 0.0, uPortrait), mix(.35, .81, uPortrait));

    float weight = max(.0001, uFan + uBrush + uBeam + uHourglass + uTube + uIris);
    vec3 position = (fan * uFan + brush * uBrush + beam * uBeam + hourglass * uHourglass + tube * uTube + iris * uIris) / weight;
    return position + vec3(uPointer * .08, 0.0);
  }
`;

export const ENERGY_FIBRE_VERT = /* glsl */ `
  attribute float aT;
  attribute float aSide;
  attribute float aIdxNorm;
  attribute vec4 aSeedA;
  attribute vec4 aSeedB;
  uniform float uWidth;
  uniform float uFocus;
  varying float vSide;
  varying float vLength;
  varying float vEnergy;
  varying float vSeed;
  ${paths}

  void main() {
    vec3 at = centre(aT, aSeedA, aSeedB, aIdxNorm);
    vec3 next = centre(aT < .985 ? aT + .014 : aT - .014, aSeedA, aSeedB, aIdxNorm);
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    vec4 other = modelViewMatrix * vec4(next, 1.0);
    vec2 delta = other.xy - view.xy;
    if (aT >= .985) delta = -delta;
    vec2 normal = normalize(vec2(-delta.y, delta.x) + vec2(.00001));
    float distanceFromCamera = max(.7, -view.z);
    float base = uWidth * (6.0 / distanceFromCamera) * (.64 + .82 * aSeedB.w);
    float haze = min(.021, abs(distanceFromCamera - uFocus) * .0016);
    view.xy += normal * aSide * (base + haze);
    gl_Position = projectionMatrix * view;
    vSide = aSide;
    vLength = aT;
    vSeed = aSeedA.y;
    float feather = smoothstep(uWallX - .72, uWallX + .17, at.x + (aSeedA.y - .5) * .26);
    float satin = .25 + .75 * pow(abs(cos(aSeedA.z * TAU)), 1.8);
    vEnergy = base / (base + haze) * mix(1.0, .08 + feather * .92, uFan) * mix(1.0, satin, uTube);
  }
`;

export const ENERGY_FIBRE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uGrowth;
  uniform float uIntensity;
  uniform float uIris;
  uniform float uTube;
  varying float vSide;
  varying float vLength;
  varying float vEnergy;
  varying float vSeed;

  void main() {
    float side = abs(vSide);
    float core = exp(-side * side * 14.0);
    float body = exp(-side * side * 2.4);
    float reveal = min(1.0, uGrowth * (.91 + vSeed * .16));
    float tip = 1.0 - smoothstep(reveal - .06, reveal, vLength);
    float origin = smoothstep(0.0, .035, vLength);
    float signal = pow(.5 + .5 * sin(vLength * 21.0 + vSeed * 2.3 - uTime * 2.8), 8.0);
    vec3 green = mix(vec3(.005, .22, .038), vec3(.025, .73, .21), core * .63 + signal * .19);
    green = mix(green, vec3(.23, .90, .44), clamp(uIris * (1.0 - vLength) * .55 + uTube * core * .12, 0.0, 1.0));
    float energy = (body * .54 + core * .46) * tip * origin * vEnergy * uIntensity * (.36 + vSeed * .56 + signal * .24);
    gl_FragColor = vec4(green * energy, 1.0);
  }
`;

export const ENERGY_BEAD_VERT = /* glsl */ `
  attribute float aIdxNorm;
  attribute vec4 aSeedA;
  attribute vec4 aSeedB;
  uniform float uWallVisibility;
  uniform float uBokeh;
  uniform float uNode;
  varying float vOpacity;
  varying float vSoft;
  ${paths}

  void main() {
    float soft = step(.93, aSeedB.w);
    float wall = uWallX + (aSeedA.y - .5) * .27;
    float lo = 0.0;
    float hi = 1.0;
    for (int i = 0; i < 8; i++) {
      float mid = (lo + hi) * .5;
      if (centre(mid, aSeedA, aSeedB, aIdxNorm).x > wall) lo = mid;
      else hi = mid;
    }
    float t = (lo + hi) * .5;
    vec3 p = centre(t, aSeedA, aSeedB, aIdxNorm);
    bool node = aIdxNorm < .0001;
    if (soft > .5 && !node) p = mix(p, vec3((aSeedA.x - .50) * 6.7,
      (aSeedA.z - .50) * 3.7 + sin(uTime * .45 + aSeedA.y * TAU) * .18, (aSeedA.w - .5) * 3.0 + 1.2), uBokeh);
    if (node) p = vec3(uWallX + .15, .05 + uPortrait * .32, .04);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float point = mix(2.0 + aSeedA.z * 3.0, 21.0 + aSeedA.z * 23.0, soft);
    if (node) point = 35.0;
    gl_PointSize = clamp(point * 5.5 / max(1.1, -view.z), 1.0, 65.0);
    float sparkle = .61 + sin(uTime * 1.6 + aSeedB.x * TAU) * .24;
    vOpacity = node ? uNode * .7 : max(uWallVisibility, uBokeh * soft * .66) * sparkle * mix(.76, .23, soft) * step(t, uGrowth);
    vSoft = node ? 1.0 : soft;
  }
`;

export const ENERGY_BEAD_FRAG = /* glsl */ `
  varying float vOpacity;
  varying float vSoft;
  void main() {
    vec2 point = (gl_PointCoord - .5) * 2.0;
    float radius = dot(point, point);
    float brightness = exp(-radius * mix(7.2, 3.8, vSoft)) * (1.0 - smoothstep(.48, 1.0, radius));
    gl_FragColor = vec4(vec3(.075, .68, .19) * brightness * vOpacity, 1.0);
  }
`;
