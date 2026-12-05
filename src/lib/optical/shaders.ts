export const fullScreenVertex = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const colourOutput = /* glsl */ `
vec3 outputColour(vec3 linear) {
  linear = max(linear, vec3(0.0));
  float peak = max(linear.r, max(linear.g, linear.b));
  linear *= min(1.0, (0.70 + 0.30 * (1.0 - exp(-max(peak - 0.70, 0.0) / 0.30))) / max(peak, 0.001));
  vec3 low = 12.92 * linear;
  vec3 high = 1.055 * pow(linear, vec3(1.0 / 2.4)) - 0.055;
  return mix(high, low, lessThanEqual(linear, vec3(0.0031308)));
}
`;

const environment = /* glsl */ `
uniform vec3 uPalette[18];
uniform int uEnvironment;
uniform vec4 uLight;
uniform vec2 uDirection;
uniform float uTime;
uniform float uCaustics;

vec3 radiance(vec3 direction, float roughness) {
  float side = direction.x * 0.5 + 0.5;
  float vertical = direction.y * 0.5 + 0.5;
  float bank = exp(-abs(side - (0.23 + 0.08 * uDirection.x)) / (0.10 + roughness * 0.22));
  float strip = exp(-abs(vertical - 0.76) / (0.06 + roughness * 0.13));
  float horizon = exp(-abs(vertical - 0.31) / (0.13 + roughness * 0.18));
  vec3 base = mix(uPalette[2], uPalette[6], vertical * uLight.w);
  if (uEnvironment == 1) {
    return base + uPalette[11] * bank * 0.36 * uLight.x + uPalette[17] * horizon * 0.24 * uLight.z;
  }
  if (uEnvironment == 2) {
    return base + uPalette[9] * strip * 0.54 * uLight.y + uPalette[16] * horizon * 0.21 * uLight.x;
  }
  return base + uPalette[8] * bank * 0.42 * uLight.x
    + uPalette[10] * strip * 0.31 * uLight.y + uPalette[12] * horizon * 0.18 * uLight.z;
}
`;

export const backdropFragment = /* glsl */ `
in vec2 vUv;
out vec4 fragment;
uniform vec2 uSize;
uniform sampler2D uImage;
uniform bool uHasImage;
uniform float uImageAspect;
uniform sampler2D uDom;
uniform bool uHasDom;
uniform bool uTransparent;
uniform vec4 uDomRect;
uniform vec4 uDomClip;
${environment}

float line(float d, float width) {
  return 1.0 - smoothstep(width, width + max(fwidth(d), 0.0015), abs(d));
}

void main() {
  vec2 xy = (vUv - 0.5) * vec2(uSize.x / uSize.y, 1.0);
  float depth = 175.0;
  float lightFalloff = exp(-2.1 * dot(xy - vec2(-0.34, 0.18), xy - vec2(-0.34, 0.18)));
  vec3 c = mix(uPalette[0], uPalette[5], lightFalloff * (0.44 + uLight.w * 0.29));
  float sweep = uTime * 0.33;
  if (uEnvironment == 0) {
    vec2 archOrigin = xy + vec2(-0.16 + sweep, -0.06);
    float arch = length(vec2(archOrigin.x, max(archOrigin.y, 0.0))) - 0.31;
    float rim = line(arch, 0.0035);
    float wall = line(arch - 0.021, 0.008);
    c += uPalette[7] * wall * 0.46 + uPalette[10] * rim * (0.36 + uLight.y * 0.22);
    float rail = line(xy.y + 0.13 + xy.x * 0.12, 0.0025);
    c += uPalette[13] * rail * 0.56;
    depth = mix(depth, 67.0, max(wall, max(rail, rim)));
  } else if (uEnvironment == 1) {
    vec2 cell = abs(fract((xy + vec2(sweep, 0.0)) * 15.0 + 0.5) - 0.5);
    float grid = line(min(cell.x, cell.y), 0.012);
    float axis = max(line(xy.x - 0.07 + sweep, 0.002), line(xy.y + 0.055, 0.002));
    c += uPalette[8] * grid * 0.16 + uPalette[9] * axis * 0.55;
    depth = mix(depth, 64.0, axis);
  } else if (uEnvironment == 2) {
    float horizon = xy.y + 0.12 - 0.13 * sin(xy.x * 3.8 + sweep);
    float edge = line(horizon, 0.004);
    float band = exp(-abs(horizon) * 13.0);
    c += uPalette[17] * band * 0.32 + uPalette[16] * edge * 0.41;
    float sun = 1.0 - smoothstep(0.075, 0.079, length(xy - vec2(0.30 - sweep, 0.18)));
    c += uPalette[9] * sun * 0.39;
    depth = mix(depth, 85.0, max(edge, sun));
  } else if (uHasImage) {
    float ratio = (uSize.x / uSize.y) / uImageAspect;
    vec2 cover = (vUv - 0.5) * vec2(min(ratio, 1.0), min(1.0 / ratio, 1.0)) + 0.5;
    c = mix(c, texture(uImage, cover).rgb, 0.78);
  }
  // Projected caustic cue on the owned background, independent of any DOM content.
  float caustic = line(length((xy + vec2(-0.08 + sweep, 0.24)) * vec2(1.0, 4.2)) - 0.28, 0.006);
  c += uPalette[14] * caustic * uCaustics;
  vec2 point = vec2(vUv.x, 1.0 - vUv.y) * uSize;
  if (uHasDom && all(greaterThanEqual(point, uDomClip.xy)) && all(lessThan(point, uDomClip.zw))) {
    vec2 uv = (point - uDomRect.xy) / uDomRect.zw;
    if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      vec4 dom = texture(uDom, vec2(uv.x, 1.0 - uv.y));
      c = mix(c, dom.rgb, dom.a);
      depth = mix(depth, 100.0, dom.a);
    }
  }
  fragment = vec4(c, uTransparent ? 0.0 : 1.0);
  gl_FragDepth = (depth + 112.0) / 448.0;
}
`;

export const presentFragment = /* glsl */ `
in vec2 vUv;
out vec4 fragment;
uniform sampler2D uBackdrop;
uniform sampler2D uDepth;
uniform bool uLinear;
uniform int uView;
${colourOutput}
void main() {
  vec4 sampleAt = texture(uBackdrop, vUv);
  float depth = texture(uDepth, vUv).r;
  gl_FragDepth = depth;
  if (uLinear) {
    fragment = sampleAt;
  } else {
    vec3 colour = uView == 7 ? vec3(clamp(1.0 - depth, 0.0, 1.0)) : sampleAt.rgb;
    float alpha = uView == 6 || uView == 7 ? 1.0 : sampleAt.a;
    fragment = vec4(outputColour(colour) * alpha, alpha);
  }
}
`;

export const opticalVertex = /* glsl */ `
in vec4 aRect;
in vec4 aClip;
in vec4 aShape;
in vec4 aOptics;
in vec4 aMaterial;
in vec4 aMotion;
in vec4 aAbsorption;
in vec4 aLighting;

uniform vec2 uSize;
out vec2 vPoint;
flat out vec4 vRect;
flat out vec4 vClip;
flat out vec4 vShape;
flat out vec4 vOptics;
flat out vec4 vMaterial;
flat out vec4 vMotion;
flat out vec4 vAbsorption;
flat out vec4 vLighting;

void main() {
  vPoint = aRect.xy + position.xy * (aRect.zw * 0.5 + vec2(16.0));
  gl_Position = vec4(vPoint / uSize * 2.0 - 1.0, 0.0, 1.0);
  vRect = aRect;
  vClip = aClip;
  vShape = aShape;
  vOptics = aOptics;
  vMaterial = aMaterial;
  vMotion = aMotion;
  vAbsorption = aAbsorption;
  vLighting = aLighting;
}
`;

export const opticalFragment = /* glsl */ `
in vec2 vPoint;
flat in vec4 vRect;
flat in vec4 vClip;
flat in vec4 vShape;
flat in vec4 vOptics;
flat in vec4 vMaterial;
flat in vec4 vMotion;
flat in vec4 vAbsorption;
flat in vec4 vLighting;
out vec4 fragment;

uniform vec2 uSize;
uniform sampler2D uBackdrop;
uniform sampler2D uDepth;
uniform int uSteps;
uniform int uTaps;
uniform bool uDispersion;
uniform bool uBounce;
uniform int uView;
uniform bool uLayered;
uniform float uLayerIndex;
uniform highp sampler3D uVolume;
uniform bool uHasVolume;
uniform float uVolumeRange;

${environment}
${colourOutput}

float roundedRect(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - radius;
}

float ellipsoid(vec3 p, vec3 radii) {
  return (length(p / radii) - 1.0) * min(radii.x, min(radii.y, radii.z));
}

float smoothUnion(float a, float b, float radius) {
  float blend = max(radius - abs(a - b), 0.0) / radius;
  return min(a, b) - blend * blend * radius * 0.25;
}

float shapeDistance(vec3 p, float kind, vec2 halfSize, float halfDepth) {
  if (kind > 4.5 && uHasVolume) {
    vec3 scale = vec3(halfSize, max(halfDepth, min(halfSize.x, halfSize.y) * 0.70));
    vec3 normalized = p / scale;
    vec3 sampleAt = clamp(normalized, -0.98, 0.98);
    float voxel = (texture(uVolume, sampleAt * 0.5 + 0.5).r * 2.0 - 1.0) * uVolumeRange;
    float outside = length(max(abs(normalized) - 0.98, vec3(0.0)));
    return (voxel + outside) * min(scale.x, min(scale.y, scale.z)) * 0.82;
  }
  if (kind > 3.5 && kind < 4.5) {
    vec3 radii = vec3(halfSize * vec2(0.67, 0.80), halfDepth);
    float separation = halfSize.x * (0.32 + vMotion.z * 0.07);
    vec3 delta = vec3(separation, halfSize.y * 0.10, 0.0);
    return smoothUnion(ellipsoid(p - delta, radii), ellipsoid(p + delta, radii), halfDepth * 0.42);
  }
  if (kind > 2.5) {
    return ellipsoid(p, vec3(halfSize, max(halfDepth, min(halfSize.x, halfSize.y) * 0.70)));
  }
  if (kind > 0.5 && kind < 1.5) return ellipsoid(p, vec3(halfSize, halfDepth));
  float corner = kind > 1.5 ? min(halfSize.x, halfSize.y) : vShape.w;
  float bevel = min(halfDepth * (0.54 + 0.30 * vMaterial.w), max(corner, 1.0));
  vec2 sides = vec2(roundedRect(p.xy, halfSize, corner), abs(p.z) - halfDepth) + bevel;
  return length(max(sides, vec2(0.0))) + min(max(sides.x, sides.y), 0.0) - bevel;
}

float displacement(vec2 point, vec2 size, float h) {
  vec2 relative = point / size;
  float curve = max(0.0, 1.0 - dot(relative, relative));
  vec2 fromTouch = (point - vMotion.xy) / max(11.0, min(size.x, size.y) * 0.58);
  float pressure = vMotion.z * vMotion.w * min(h * 0.48, 9.0) * exp(-dot(fromTouch, fromTouch));
  return curve * h * vMaterial.w * 0.70 - pressure + dot(relative, vec2(0.06, -0.10)) * h;
}

// Away from a bevel, a slab has two height-field interfaces. Intersect
// those directly; bevels, morphs and imported volumes retain the SDF tracer.
vec3 faceNormal(vec2 point, vec2 size, float h) {
  vec2 relative = point / size;
  vec2 slope = vec2(0.06, -0.10) * h / size;
  if (dot(relative, relative) < 1.0) slope -= 1.4 * h * vMaterial.w * relative / size;
  float radius = max(11.0, min(size.x, size.y) * 0.58);
  vec2 delta = (point - vMotion.xy) / radius;
  slope += 2.0 * delta / radius * vMotion.z * vMotion.w * min(h * 0.48, 9.0) * exp(-dot(delta, delta));
  return normalize(vec3(-slope, 1.0));
}

float faceHit(vec3 origin, vec3 ray, vec2 size, float h, float face) {
  float d = (face + displacement(origin.xy, size, h) - origin.z) / ray.z;
  return (face + displacement(origin.xy + ray.xy * d, size, h) - origin.z) / ray.z;
}

float body(vec3 p) {
  vec2 size = max(vec2(2.0), vRect.zw * 0.5 - 0.4);
  float h = max(2.0, vOptics.y * 0.5);
  p.z -= displacement(p.xy, size, h);
  float first = shapeDistance(p, vShape.x, size, h);
  return vShape.z <= 0.001
    ? first
    : mix(first, shapeDistance(p, vShape.y, size, h), vShape.z);
}

vec3 normalAt(vec3 p) {
  const float e = 0.31;
  const vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * body(p + e * k.xyy)
    + k.yyx * body(p + e * k.yyx)
    + k.yxy * body(p + e * k.yxy)
    + k.xxx * body(p + e * k.xxx));
}

bool trace(vec3 start, vec3 direction, float limit, bool inside, out vec3 hit, out float distance) {
  distance = 0.0;
  for (int i = 0; i < 40; ++i) {
    if (i >= uSteps || distance > limit) break;
    hit = start + direction * distance;
    float field = body(hit) * (inside ? -1.0 : 1.0);
    if (field < 0.20) return true;
    distance += max(field * 0.89, 0.15);
  }
  return false;
}

bool onScreen(vec2 uv) {
  return all(greaterThan(uv, vec2(0.002))) && all(lessThan(uv, vec2(0.998)));
}

vec2 projectRay(vec2 origin, float z, vec3 direction) {
  vec2 lens = abs((vPoint - vRect.xy) / (vRect.zw * 0.5));
  float edge = smoothstep(0.33, 0.93, max(lens.x, lens.y));
  float travel = abs(vLighting.z) * (vLighting.z < 0.0 ? mix(0.22, 1.0, edge) : 1.0);
  vec2 slope = direction.xy / max(-direction.z, 0.10) * travel;
  vec2 base = origin / uSize;
  // Iterate against the depths of the owned background layers. The colour
  // and depth attachments are sampled in the same coordinates.
  float depth = texture(uDepth, clamp(base, 0.002, 0.998)).r * 448.0 - 112.0;
  vec2 rough = base + slope * clamp(depth + z, 2.0, 220.0) / uSize;
  if (!onScreen(rough)) return rough;
  depth = texture(uDepth, rough).r * 448.0 - 112.0;
  return base + slope * clamp(depth + z, 2.0, 220.0) / uSize;
}

vec3 filteredBackdrop(vec2 uv, vec3 direction, float roughness) {
  if (!onScreen(uv) || direction.z > -0.08) return radiance(direction, roughness);
  vec3 colour = texture(uBackdrop, uv).rgb;
  float weight = 1.0;
  float radius = roughness * roughness * (4.0 + vOptics.y * 0.75);
  if (radius < 0.55) return colour;
  for (int i = 1; i < 9; i++) {
    if (i >= uTaps) break;
    float index = float(i);
    float a = index * 2.399963;
    vec2 offset = vec2(cos(a), sin(a)) * sqrt(index / float(uTaps)) * radius / uSize;
    vec2 at = uv + offset;
    colour += onScreen(at) ? texture(uBackdrop, at).rgb : radiance(direction, roughness);
    weight += 1.0;
  }
  return colour / weight;
}

float ggx(vec3 n, vec3 v, vec3 l, float roughness) {
  vec3 halfVector = normalize(l + v);
  float nh = max(dot(n, halfVector), 0.0);
  float nv = max(dot(n, v), 0.001);
  float nl = max(dot(n, l), 0.001);
  float alpha = max(0.10, roughness * roughness);
  float a2 = alpha * alpha;
  float k = pow(alpha + 1.0, 2.0) / 8.0;
  float d = a2 / (3.14159 * pow(max(nh * nh * (a2 - 1.0) + 1.0, 0.001), 2.0));
  float g = nv / (nv * (1.0 - k) + k) * nl / (nl * (1.0 - k) + k);
  return min(1.7, d * g / (4.0 * nv));
}

void main() {
  if (any(lessThan(vPoint, vClip.xy)) || any(greaterThan(vPoint, vClip.zw))) discard;
  vec2 local = vPoint - vRect.xy;
  float cameraZ = max(vOptics.y * 1.08 + 12.0, min(vRect.z, vRect.w) * 0.44 + 12.0);
  vec3 viewRay = normalize(vec3((vPoint - uSize * 0.52) / max(uSize.x, uSize.y) * 0.16, -1.0));
  vec3 cameraOrigin = vec3(local, cameraZ);
  vec2 halfSize = vRect.zw * 0.5;
  float h = vOptics.y * 0.5;
  float maxDepth = max(h, min(halfSize.x, halfSize.y) * 0.70) + h * 0.88 + 1.0;
  if (vShape.x < 2.5 && vShape.z < 0.001) maxDepth = h * 1.88 + 1.0;
  vec3 bound = vec3(halfSize + 1.0, maxDepth);
  vec3 safeRay = mix(vec3(0.000001), viewRay, greaterThan(abs(viewRay), vec3(0.000001)));
  vec3 a = (-bound - cameraOrigin) / safeRay;
  vec3 b = (bound - cameraOrigin) / safeRay;
  vec3 nearPlane = min(a, b);
  vec3 farPlane = max(a, b);
  float entry = max(0.0, max(nearPlane.x, max(nearPlane.y, nearPlane.z)));
  float exitDistance = min(farPlane.x, min(farPlane.y, farPlane.z));

  vec3 front = vec3(0.0);
  float frontDistance = 0.0;
  vec2 faceSize = max(vec2(2.0), halfSize - 0.4);
  float cornerRadius = vShape.x > 1.5 ? min(faceSize.x, faceSize.y) : vShape.w;
  float bevel = min(h * (0.54 + 0.30 * vMaterial.w), max(cornerRadius, 1.0));
  bool interior = (vShape.x < 0.5 || (vShape.x > 1.5 && vShape.x < 2.5)) && vShape.z < 0.001
    && roundedRect(local, faceSize, cornerRadius) < -bevel - length(viewRay.xy) * cameraZ - 1.0;
  if (interior) {
    frontDistance = faceHit(cameraOrigin, viewRay, faceSize, h, h);
    front = cameraOrigin + viewRay * frontDistance;
  } else if (entry >= exitDistance ||
    !trace(cameraOrigin + viewRay * entry, viewRay, exitDistance - entry, false, front, frontDistance)) {
    if (uView != 0) discard;
    float corner = vShape.x > 0.5 ? min(vRect.z, vRect.w) * 0.5 : vShape.w;
    float sd = roundedRect(local + vec2(0.0, 5.5), vRect.zw * 0.5, corner);
    float shadow = exp(-max(sd, 0.0) * 0.27) * (1.0 - smoothstep(2.0, 15.0, max(sd, 0.0)));
    gl_FragDepth = texture(uDepth, vPoint / uSize).r;
    fragment = vec4(0.0, 0.015, 0.007, shadow * 0.27 * vAbsorption.a);
    return;
  }

  if (!interior) frontDistance += entry;
  gl_FragDepth = uLayered ? clamp((112.0 - front.z - vLighting.w) / 448.0, 0.001, 0.999) : 0.5;
  vec3 n = interior ? faceNormal(front.xy, faceSize, h) : normalAt(front);
  float ior = vOptics.x;
  vec3 internal = refract(viewRay, n, 1.0 / ior);
  vec3 rear;
  float pathLength;
  vec3 start = front + internal * 0.62;
  bool flatRear = false;
  if (interior && internal.z < -0.1) {
    pathLength = faceHit(start, internal, faceSize, h, -h);
    rear = start + internal * pathLength;
    flatRear = roundedRect(rear.xy, faceSize, cornerRadius) < -bevel - 1.0;
  }
  bool foundRear = flatRear;
  if (!flatRear) foundRear = trace(start, internal, cameraZ * 3.3, true, rear, pathLength);
  float opticalPath = foundRear ? pathLength + 0.62 : vOptics.y;
  if (!foundRear) rear = front + internal * opticalPath;
  vec3 rearNormal = flatRear ? faceNormal(rear.xy, faceSize, h) : (foundRear ? -normalAt(rear) : n);
  vec3 exitRay = refract(internal, rearNormal, ior);
  if (dot(exitRay, exitRay) < 0.01 && foundRear && uBounce) {
    vec3 bounce = reflect(internal, rearNormal);
    vec3 nextInterface;
    float secondaryPath;
    if (trace(rear + bounce * 0.62, bounce, cameraZ * 2.4, true, nextInterface, secondaryPath)) {
      rear = nextInterface;
      rearNormal = -normalAt(rear);
      internal = bounce;
      exitRay = refract(internal, rearNormal, ior);
      opticalPath += secondaryPath + 0.62;
    }
  }

  vec3 reflectedRay = reflect(viewRay, n);
  float roughness = vMaterial.y;
  float cosTheta = clamp(dot(-viewRay, n), 0.0, 1.0);
  float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  float fresnel = f0 + (1.0 - f0) * pow(1.0 - cosTheta, 5.0);
  bool trapped = dot(exitRay, exitRay) < 0.01;
  if (trapped) {
    exitRay = reflect(internal, rearNormal);
    fresnel = min(1.0, 0.60 + fresnel);
  }

  vec2 origin = vPoint + rear.xy - local;
  vec2 uv = projectRay(origin, rear.z + vLighting.w, exitRay);
  vec3 transmitted = filteredBackdrop(uv, exitRay, roughness);
  if (uDispersion && !trapped && vOptics.w > 0.0001) {
    vec3 redInside = refract(viewRay, n, 1.0 / (ior - vOptics.w));
    vec3 blueInside = refract(viewRay, n, 1.0 / (ior + vOptics.w));
    vec3 redRay = refract(redInside, rearNormal, ior - vOptics.w);
    vec3 blueRay = refract(blueInside, rearNormal, ior + vOptics.w);
    vec2 readRed = projectRay(origin, rear.z + vLighting.w, redRay);
    vec2 readBlue = projectRay(origin, rear.z + vLighting.w, blueRay);
    if (redRay.z < -0.10 && onScreen(readRed)) transmitted.r = mix(transmitted.r, texture(uBackdrop, readRed).r, 0.72);
    if (blueRay.z < -0.10 && onScreen(readBlue)) transmitted.b = mix(transmitted.b, texture(uBackdrop, readBlue).b, 0.72);
  }
  vec3 extinction = -log(mix(vec3(1.0), clamp(vAbsorption.rgb, 0.025, 1.0), 0.70)) * vOptics.z;
  vec3 attenuation = exp(-extinction * opticalPath / 36.0);
  vec3 keyDirection = normalize(vec3(uDirection.x, 0.68, 0.76));
  vec3 rimDirection = normalize(vec3(-0.58, 0.78, 0.27));
  float specular = ggx(n, -viewRay, keyDirection, roughness) * (f0 + 0.06) * uLight.x;
  float rim = ggx(n, -viewRay, rimDirection, roughness + 0.18) * (fresnel + 0.10) * uLight.y;
  vec3 scatter = uPalette[4] * (1.0 - attenuation) * (0.32 + uLight.z * 0.43);
  vec3 reflections = radiance(reflectedRay, roughness);
  if (uEnvironment == 3) {
    // The registered image is treated as a finite reflection card as well as a backdrop.
    vec2 reflectionAt = 0.5 + vec2(-reflectedRay.x, reflectedRay.y) * 0.40;
    reflections = mix(reflections, filteredBackdrop(reflectionAt, vec3(reflectedRay.xy, -1.0), roughness), 0.60);
  }
  reflections *= vLighting.y;
  float reflectance = min(0.95, fresnel * vMaterial.z);
  vec3 colour = transmitted * attenuation * vMaterial.x * (1.0 - reflectance)
    + reflections * reflectance + scatter
    + (uPalette[10] * specular + uPalette[8] * rim) * vLighting.x
    + uPalette[7] * (1.0 - cosTheta) * uLight.z * 0.14;
  if (uView == 1) colour = n * 0.5 + 0.5;
  if (uView == 2) colour = vec3(1.0 - clamp(frontDistance / (cameraZ * 1.7), 0.0, 1.0));
  if (uView == 3) colour = mix(uPalette[5], uPalette[15], clamp(opticalPath / 100.0, 0.0, 1.0));
  if (uView == 4) {
    vec2 delta = (uv - vPoint / uSize) * uSize;
    colour = vec3(0.5 + delta * 0.018, min(1.0, length(delta) * 0.065));
  }
  if (uView == 5) colour = vec3(fresnel);
  if (uView == 8) {
    vec3 layerCode = mix(uPalette[17], uPalette[16], fract(uLayerIndex * 0.43));
    colour = mix(colour, layerCode, 0.34 + fresnel * 0.5);
  }
  fragment = vec4(uLayered ? colour : outputColour(colour), vAbsorption.a);
}
`;
