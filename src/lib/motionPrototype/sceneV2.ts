import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PROTO_FIBRE_VERT, PROTO_FIBRE_FRAG, BLUR9_VERT, BLUR9_FRAG } from './shaders';
import { evaluateV2, ramp } from './timelineV2';
import { COMMERCIAL_ACTS, evaluateCommercialV3 } from './timelineV3Commercial';
import { qualityForViewport } from './quality';
const BG_VERT = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.9999,1.);}`;
const BG_FRAG = `varying vec2 vUv;uniform vec3 uBase;uniform float uLight;uniform float uTime;uniform float uCommercial;uniform float uCaustic;uniform float uChampagne;
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float voronoiCone(vec2 uv){vec2 g=floor(uv);vec2 f=fract(uv);float m=1.0;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 l=vec2(float(x),float(y));vec2 o=vec2(hash21(g+l),hash21(g+l+17.3));o=.5+.42*sin(uTime*.38+6.2831*o);vec2 d=l+o-f;m=min(m,dot(d,d));}return sqrt(m);}
void main(){vec2 p=vUv-.5;float halo=exp(-length(p-vec2(.22,.10))*3.2);float horizon=exp(-abs(p.y+.24)*4.6);
vec3 c=uBase*(.46+halo*.92)+(uBase*1.85+vec3(.009,.014,.018))*horizon*(1.-uLight);
c=mix(c,vec3(.78,.85,.80)*(.92+halo*.12),uLight);
float aperture=exp(-length((p-vec2(.22,.22))*vec2(1.15,2.4))*2.6);
float vor=1.0-smoothstep(0.08,0.88,voronoiCone(vUv*vec2(3.6,2.2)+vec2(uTime*.025,-uTime*.04)));
float rays=pow(.5+.5*cos((p.y+p.x*.22)*7.5-uTime*.12),5.0)*aperture;
c+=uCommercial*(1.-uLight)*uCaustic*(vec3(.042,.12,.095)*aperture+vec3(.052,.145,.115)*rays*.78+vec3(.048,.135,.10)*vor*aperture*.88);
c+=uCommercial*(1.-uLight)*uChampagne*vec3(.11,.068,.025)*exp(-length(p-vec2(.18,.04))*2.6);
float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;c+=grain*.0016;
gl_FragColor=vec4(c,1.);}`;
const COMP = `varying vec2 vUv;uniform sampler2D uScene;uniform sampler2D uGlow;uniform sampler2D uWideGlow;uniform float uEnergy;uniform float uLight;
void main(){vec3 c=texture2D(uScene,vUv).rgb+texture2D(uGlow,vUv).rgb*mix(.22,.24,uEnergy)*(1.-uLight*.55);
if(uEnergy>.5)c+=texture2D(uWideGlow,vUv).rgb*(.18*(1.-uLight*.7));
// ACES fit, applied once to linear scene. Product textures remain outside glowScene.
c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);c=pow(c,vec3(1./2.2));gl_FragColor=vec4(c,1.);}`;
const RIM = `varying vec2 vUv;uniform sampler2D uScene;uniform vec2 uRes;uniform float uAmount;uniform float uTime;
float sdf(vec2 p){vec2 b=uRes*.5-vec2(min(uRes.x,uRes.y)*.12);vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.)-min(uRes.x,uRes.y)*.12;}
void main(){vec2 px=(vUv-.5)*uRes;float d=-sdf(px);float t=clamp(1.-d/(min(uRes.x,uRes.y)*.12),0.,1.)*uAmount;
vec2 n=normalize(vec2(sdf(px+vec2(1,0))-sdf(px-vec2(1,0)),sdf(px+vec2(0,1))-sdf(px-vec2(0,1)))+.0001);
vec2 o=n*t*t*.035;vec3 c=vec3(texture2D(uScene,vUv-o*1.025).r,texture2D(uScene,vUv-o).g,texture2D(uScene,vUv-o*.975).b);
c+=vec3(.04,.2,.14)*pow(t,2.)*(.5+.5*sin(uTime*.3+vUv.y*5.));gl_FragColor=vec4(c,1.);}`;
export interface V2Telemetry {
    tier: string;
    renderer: string;
    calls: number;
    triangles: number;
    dpr: number;
    qualityScale: number;
}
export interface V2Scene {
    ready?: Promise<void>;
    render: (p: number, time: number, pointer: THREE.Vector2, gallery: number) => V2Telemetry;
    setWorkspaceModule?: (index: number) => void;
    resize: () => void;
    dispose: () => void;
}
export function createV2Scene(canvas: HTMLCanvasElement, onFailure: () => void, options?: { commercial: boolean; galleryImages: readonly string[] }): V2Scene {
    const commercial = options?.commercial ?? false;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.info.autoReset = false;
    const gl = renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext)) {
        renderer.dispose();
        throw Error('WebGL2 required');
    }
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : 'WebGL2';
    const floatOK = !!gl.getExtension('EXT_color_buffer_float');
    let width = innerWidth, height = innerHeight, portrait = width < 769 && height > width;
    let quality = qualityForViewport(width, devicePixelRatio, navigator.hardwareConcurrency || 4);
    const strandCapacity = quality.strands;
    const objects: Array<{
        dispose: () => void;
    }> = [];
    const keep = <T extends {
        dispose: () => void;
    }>(x: T): T => { objects.push(x); return x; };
    const scene = new THREE.Scene();
    const glowScene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, .1, 80);
    const pmrem = keep(new THREE.PMREMGenerator(renderer));
    let cancelled = false;
    const roomEnvironment = () => {
        const room = new RoomEnvironment();
        const environment = keep(pmrem.fromScene(room, .04));
        room.dispose();
        scene.environment = environment.texture;
    };
    roomEnvironment();
    // Commercial uses instant RoomEnvironment PMREM so startup is immediate, then
    // progressively upgrades to self-hosted studio HDRI when idle.
    const hdrPath = commercial ? '/motion-v3/studio-small-02-512.hdr' : '/env/studio_small_02_1k.hdr';
    const ready = commercial
        ? Promise.resolve().then(() => {
              const upgrade = () => {
                  if (cancelled) return;
                  new HDRLoader().load(
                      hdrPath,
                      texture => {
                          if (cancelled) { texture.dispose(); return; }
                          try {
                              scene.environment = keep(pmrem.fromEquirectangular(texture)).texture;
                          } finally {
                              texture.dispose();
                          }
                      },
                      undefined,
                      () => { /* Keep instant RoomEnvironment IBL cleanly on offline/blocked HDR */ }
                  );
              };
              const idle = window as unknown as { requestIdleCallback?: (cb: () => void) => number };
              if (idle.requestIdleCallback) idle.requestIdleCallback(upgrade);
              else window.setTimeout(upgrade, 300);
          })
        : new Promise<void>((resolve, reject) => {
              new HDRLoader().load(hdrPath, texture => {
                  if (cancelled) { texture.dispose(); resolve(); return; }
                  try {
                      scene.environment = keep(pmrem.fromEquirectangular(texture)).texture;
                      resolve();
                  } catch (error) {
                      reject(error);
                  } finally {
                      texture.dispose();
                  }
              }, undefined, () => { resolve(); });
          });
    const bgMat = keep(new THREE.ShaderMaterial({ vertexShader: BG_VERT, fragmentShader: BG_FRAG, uniforms: { uBase: { value: new THREE.Color('#040c09') }, uLight: { value: 0 }, uTime: { value: 0 }, uCommercial: { value: commercial ? 1 : 0 }, uCaustic: { value: commercial ? 1 : 0 }, uChampagne: { value: 0 } }, depthTest: false, depthWrite: false }));
    const quad = keep(new THREE.PlaneGeometry(2, 2));
    const bg = new THREE.Mesh(quad, bgMat);
    bg.frustumCulled = false;
    bg.renderOrder = -100;
    scene.add(bg);
    const key = new THREE.DirectionalLight('#f6fff7', 4.5);
    key.position.set(-3, 4, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#a5e8cf', 3);
    rim.position.set(4, 1, -2);
    scene.add(rim);
    const warm = new THREE.PointLight('#f2d6a0', 0, 15);
    warm.position.set(-2, 1, 3);
    scene.add(warm);
    // Exact outer contour and aperture from public/logo.svg (400-unit source), partitioned at shared seams.
    const contours = [[[180, 160], [200, 40], [220, 160], [210, 190], [200, 160], [190, 190]], [[220, 160], [360, 200], [220, 230], [210, 210], [240, 200], [210, 190]], [[220, 230], [200, 360], [180, 230], [190, 210], [200, 240], [210, 210]], [[180, 230], [40, 200], [180, 160], [190, 190], [160, 200], [190, 210]]];
    const logo = new THREE.Group();
    scene.add(logo);
    const glass = keep(new THREE.MeshPhysicalMaterial({ color: '#b2e4cf', metalness: 0, roughness: .035, transmission: .94, thickness: .85, ior: 1.62, dispersion: quality.tier === 'high' ? .14 : 0, attenuationColor: new THREE.Color('#36a982'), attenuationDistance: 2.1, clearcoat: 1, envMapIntensity: 1.9, transparent: true, opacity: 1 }));
    const blades = contours.map(points => {
        const shape = new THREE.Shape();
        points.forEach(([x, y], i) => i ? shape.lineTo((x - 200) / 160, (200 - y) / 160) : shape.moveTo((x - 200) / 160, (200 - y) / 160));
        shape.closePath();
        const extrusion = new THREE.ExtrudeGeometry(shape, { depth: .42, bevelEnabled: true, bevelSize: .025, bevelThickness: .045, bevelSegments: 3, steps: 1 });
        extrusion.translate(0, 0, -.21);
        const source = extrusion.attributes.position, vertices: number[] = [];
        // Tessellate the optical faces so curvature changes reflections across the face,
        // rather than merely tilting a handful of flat triangles. The SVG silhouette stays exact.
        function triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, level: number) {
            if (level) {
                const ab = a.clone().add(b).multiplyScalar(.5), bc = b.clone().add(c).multiplyScalar(.5), ca = c.clone().add(a).multiplyScalar(.5);
                triangle(a, ab, ca, level - 1); triangle(ab, b, bc, level - 1); triangle(ca, bc, c, level - 1); triangle(ab, bc, ca, level - 1);
            } else for (const v of [a, b, c]) {
                const crown = .16 * Math.sin(Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y))) * Math.PI / 2) * ramp(.17, .25, Math.abs(v.z));
                vertices.push(v.x, v.y, v.z + Math.sign(v.z) * crown);
            }
        }
        for (let j = 0; j < source.count; j += 3) {
            const a = new THREE.Vector3().fromBufferAttribute(source, j), b = new THREE.Vector3().fromBufferAttribute(source, j + 1), c = new THREE.Vector3().fromBufferAttribute(source, j + 2);
            triangle(a, b, c, Math.min(a.z, b.z, c.z) > .24 || Math.max(a.z, b.z, c.z) < -.24 ? 3 : 0);
        }
        extrusion.dispose();
        const raw = new THREE.BufferGeometry(); raw.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        const g = keep(mergeVertices(raw, .0001)); raw.dispose(); g.computeVertexNormals();
        const m = new THREE.Mesh(g, glass); logo.add(m); return m;
    });
    const coreDiamondMat = keep(new THREE.MeshStandardMaterial({ color: '#83f3a9', emissive: '#22c58e', emissiveIntensity: 1.65, roughness: .14, metalness: .22, transparent: true, opacity: .9 }));
    const coreDiamond = new THREE.Mesh(keep(new THREE.OctahedronGeometry(.20, 0)), coreDiamondMat);
    if (commercial) logo.add(coreDiamond);
    const axes = [new THREE.Vector3(0, .85, .35), new THREE.Vector3(.9, 0, -.35), new THREE.Vector3(0, -.85, .25), new THREE.Vector3(-.9, 0, -.3)];
    const portal = new THREE.Group();
    scene.add(portal);
    const ringMat = keep(new THREE.MeshPhysicalMaterial({ color: '#1e4e3c', metalness: .86, roughness: .22, clearcoat: 1, envMapIntensity: 1.65 }));
    for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1.55 + i * .22, .012 + (i === 0 ? .025 : 0), 8, 120)), ringMat);
        ring.rotation.set(i * .28, i * .35, 0);
        portal.add(ring);
    }
    portal.position.set(1, .1, -.75);
    const spine = new THREE.CatmullRomCurve3([new THREE.Vector3(-3, -1, -1), new THREE.Vector3(-1.8, 1.2, .4), new THREE.Vector3(.5, 1.8, 1.3), new THREE.Vector3(1.5, .1, 1.7), new THREE.Vector3(.25, -1, 1.2), new THREE.Vector3(-1.3, -.1, .2), new THREE.Vector3(.4, .6, -1), new THREE.Vector3(3, 0, -2)]);
    const samples = spine.getSpacedPoints(127);
    const data = new Float32Array(128 * 4);
    samples.forEach((v, i) => { data.set([v.x, v.y, v.z, 1], i * 4); });
    const pathTex = keep(new THREE.DataTexture(data, 128, 1, THREE.RGBAFormat, THREE.FloatType));
    pathTex.needsUpdate = true;
    const seg = quality.segments, geom = keep(new THREE.InstancedBufferGeometry());
    const t: number[] = [], side: number[] = [], index: number[] = [];
    for (let i = 0; i <= seg; i++) {
        t.push(i / seg, i / seg);
        side.push(-1, 1);
        if (i < seg) {
            const a = i * 2;
            index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    }
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(t.length * 3), 3));
    geom.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
    geom.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    geom.setIndex(index);
    geom.instanceCount = quality.strands;
    let seed = 42197;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    geom.setAttribute('aSeedA', new THREE.InstancedBufferAttribute(Float32Array.from({ length: quality.strands * 4 }, rnd), 4));
    geom.setAttribute('aSeedB', new THREE.InstancedBufferAttribute(Float32Array.from({ length: quality.strands * 4 }, rnd), 4));
    geom.setAttribute('aIdxNorm', new THREE.InstancedBufferAttribute(Float32Array.from({ length: quality.strands }, (_, i) => i / quality.strands), 1));
    const uniforms = { uTime: { value: 0 }, uSpeedUp: { value: 0 }, uIntroGrow: { value: 1 }, uWallX: { value: .2 }, uRibbonWidth: { value: .004 }, uPortrait: { value: 0 }, uPointer: { value: new THREE.Vector2() }, uWFan: { value: 1 }, uWBrush: { value: 0 }, uWBeam: { value: 0 }, uWHourglass: { value: 0 }, uWTube: { value: 0 }, uWIris: { value: 0 }, uChampagne: { value: 0 }, uTwist: { value: 2.4 }, uIntensity: { value: .35 }, uPath: { value: pathTex } };
    // Retain proven instanced ribbon evaluator, replacing only the inaccurate loop path and excessive defocus.
    const vert = PROTO_FIBRE_VERT.replace('uniform float uTime;', 'uniform float uTime; uniform sampler2D uPath;').replace(/vec3 evalTubeSpine\(float t\) \{[\s\S]*?\n  \}/, `vec3 evalTubeSpine(float t){return texture2D(uPath,vec2(t,.5)).xyz;}`).replace('0.006, 0.0, 0.045', '0.001, 0.0, 0.008');
    const frag = PROTO_FIBRE_FRAG.replace('smoothstep(min(1.0, uIntroGrow + 0.06), max(0.0, uIntroGrow - 0.06), vT)', '(1.0 - smoothstep(max(0.0, uIntroGrow - 0.06), min(1.0, uIntroGrow + 0.06), vT))').replace('smoothstep(1.0, 0.90, vT)', '(1.0-smoothstep(0.90,1.0,vT))');
    const fibreMat = keep(new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
    }));
    const fibres = new THREE.Mesh(geom, fibreMat);
    fibres.frustumCulled = false;
    scene.add(fibres);
    const luminous = new THREE.Mesh(geom, fibreMat);
    luminous.frustumCulled = false;
    glowScene.add(luminous);
    // Shared strand endpoint evaluation supplies luminous stream nodes.
    const beadsGeo = keep(new THREE.BufferGeometry());
    const beadCount = commercial ? 120 : 48;
    beadsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beadCount * 3), 3));
    for (const name of ['aSeedA', 'aSeedB', 'aIdxNorm']) {
        const attribute = geom.getAttribute(name);
        beadsGeo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(attribute.array.slice(0, beadCount * attribute.itemSize)), attribute.itemSize));
    }
    const beadVertex = vert.slice(0, vert.indexOf('  void main()')) + `void main(){float d,s;float span=mix(6.2,4.4,uPortrait);float wall=uWallX+(aSeedA.y-.5)*.16;float t=clamp((3.4-wall)/span,0.,1.);vec3 p=evalMorphPos(t,aSeedA,aSeedB,aIdxNorm,d,s);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(3.0*6.0/max(1.,-mv.z),1.5,7.);}`;
    const beadMat = keep(new THREE.ShaderMaterial({ vertexShader: beadVertex, fragmentShader: `void main(){float r=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.1,1.,r))*.58;gl_FragColor=vec4(vec3(.34,.90,.66)*a,a);}`, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const beads = new THREE.Points(beadsGeo, beadMat);
    beads.frustumCulled = false;
    scene.add(beads);
    // Act 6 dotted particle terrain wave (1,260 lightweight points, hidden outside Act 6).
    const terrainCountX = 45, terrainCountZ = 28;
    const terrainGeo = keep(new THREE.BufferGeometry());
    const terrainPos = new Float32Array(terrainCountX * terrainCountZ * 3);
    for (let ix = 0; ix < terrainCountX; ix++) {
        for (let iz = 0; iz < terrainCountZ; iz++) {
            const k = (ix * terrainCountZ + iz) * 3;
            terrainPos[k] = ((ix / (terrainCountX - 1)) - .5) * 14;
            terrainPos[k + 1] = 0;
            terrainPos[k + 2] = -1.5 - (iz / (terrainCountZ - 1)) * 9;
        }
    }
    terrainGeo.setAttribute('position', new THREE.BufferAttribute(terrainPos, 3));
    const terrainMat = keep(new THREE.ShaderMaterial({
        vertexShader: `uniform float uTime;uniform float uOpacity;varying float vDepth;void main(){vec3 p=position;p.y=sin(p.x*.55+uTime*.45)*.42+cos(p.z*.65-uTime*.35)*.36-1.15;vec4 mv=modelViewMatrix*vec4(p,1.);vDepth=clamp((-mv.z-2.0)/9.0,0.,1.);gl_Position=projectionMatrix*mv;gl_PointSize=mix(5.0,1.8,vDepth)*step(.01,uOpacity);}`,
        fragmentShader: `uniform float uOpacity;varying float vDepth;void main(){float r=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.15,1.,r))*(1.-vDepth*.55)*uOpacity*.88;gl_FragColor=vec4(vec3(.46,.95,.78)*a,a);}`,
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const terrainPoints = new THREE.Points(terrainGeo, terrainMat);
    terrainPoints.visible = false;
    terrainPoints.frustumCulled = false;
    if (commercial) scene.add(terrainPoints);

    const texLoader = new THREE.TextureLoader();
    const screenTex = keep(texLoader.load('/prototype-v2/inbox-desktop.png', undefined, undefined, onFailure));
    screenTex.colorSpace = THREE.SRGBColorSpace;
    const mobileTex = keep(texLoader.load('/prototype-v2/inbox-mobile.png', undefined, undefined, onFailure));
    mobileTex.colorSpace = THREE.SRGBColorSpace;
    const desktopUrls = ['/prototype-v2/inbox-desktop.png', '/motion-v3/receptionist.webp', '/motion-v3/calendar.webp', '/motion-v3/crm.webp'];
    const androidUrls = ['/android-dashboard.webp', '/android-dashboard.webp', '/android-calendar.webp', '/android-leads.webp'];
    const workspaceDesktopTex: THREE.Texture[] = [];
    const workspaceAndroidTex: THREE.Texture[] = [];
    let selectedModule = 0;

    const product = new THREE.Group();
    scene.add(product);
    const screenMat = keep(new THREE.MeshBasicMaterial({ map: screenTex, transparent: true }));
    const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.8, 3)), screenMat);
    screen.position.z = .065;
    product.add(screen);
    const shellMat = keep(new THREE.MeshStandardMaterial({ color: '#263a32', metalness: .72, roughness: .22, transparent: true }));
    const shell = new THREE.Mesh(keep(new THREE.BoxGeometry(4.94, 3.14, .12)), shellMat);
    product.add(shell);

    // Companion 3D Android phone floating beside workstation in Act 5
    const phoneGroup = new THREE.Group();
    const phoneMat = keep(new THREE.MeshBasicMaterial({ map: mobileTex, transparent: true }));
    const phoneScreen = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.12, 2.38)), phoneMat);
    phoneScreen.position.z = .045;
    phoneGroup.add(phoneScreen);
    const phoneBodyMat = keep(new THREE.MeshStandardMaterial({ color: '#1b2b25', metalness: .78, roughness: .20, transparent: true }));
    const phoneBody = new THREE.Mesh(keep(new THREE.BoxGeometry(1.22, 2.48, .08)), phoneBodyMat);
    phoneGroup.add(phoneBody);
    phoneGroup.visible = false;
    if (commercial) {
        scene.add(phoneGroup);
        desktopUrls.forEach((url, i) => {
            if (i === 0) { workspaceDesktopTex[0] = screenTex; return; }
            const tex = keep(texLoader.load(url));
            tex.colorSpace = THREE.SRGBColorSpace;
            workspaceDesktopTex[i] = tex;
        });
        androidUrls.forEach((url, i) => {
            const tex = keep(texLoader.load(url));
            tex.colorSpace = THREE.SRGBColorSpace;
            workspaceAndroidTex[i] = tex;
        });
        phoneMat.map = workspaceAndroidTex[0];
    }

    const galleryGroup = new THREE.Group();
    if (!commercial) scene.add(galleryGroup);
    const crops = [[0, 0, .24, 1], [.24, .30, .55, .60], [.24, .73, .55, .27], [.79, 0, .21, 1], [0, 0, 1, 1]];
    const cards: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
    const gallerySize = commercial ? 0 : (options?.galleryImages?.length || crops.length);
    for (let i = 0; i < gallerySize; i++) {
        const tex = keep(screenTex.clone());
        tex.needsUpdate = true;
        tex.offset.set(crops[i][0], crops[i][1]);
        tex.repeat.set(crops[i][2], crops[i][3]);
        const cardMat = keep(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
        const aspect = 1.6 * crops[i][2] / crops[i][3];
        const cardWidth = Math.min(2.35, 1.6 * aspect), cardHeight = cardWidth / aspect;
        const card = new THREE.Mesh(keep(new THREE.PlaneGeometry(cardWidth, cardHeight, 24, 1)), cardMat);
        galleryGroup.add(card);
        cards.push(card);
    }
    const makeTarget = (scale: number) => keep(new THREE.WebGLRenderTarget(Math.max(2, Math.floor(width * quality.dpr * scale)), Math.max(2, Math.floor(height * quality.dpr * scale)), { type: floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: scale === 1 }));
    const sharp = makeTarget(1), glow = makeTarget(.25), blur = makeTarget(.25), display = makeTarget(1);
    const wideGlow = commercial ? makeTarget(.125) : glow;
    const wideBlur = commercial ? makeTarget(.125) : blur;
    const postCam = new THREE.Camera();
    const postScene = new THREE.Scene();
    const post: THREE.Mesh<THREE.PlaneGeometry, THREE.Material> = new THREE.Mesh(quad, keep(new THREE.MeshBasicMaterial()));
    post.frustumCulled = false;
    postScene.add(post);
    const blurMat = keep(new THREE.ShaderMaterial({ vertexShader: BLUR9_VERT, fragmentShader: BLUR9_FRAG, uniforms: { uTex: { value: glow.texture }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false }));
    const compMat = keep(new THREE.ShaderMaterial({ vertexShader: BLUR9_VERT, fragmentShader: COMP, uniforms: { uScene: { value: sharp.texture }, uGlow: { value: glow.texture }, uWideGlow: { value: wideGlow.texture }, uEnergy: { value: commercial ? 1 : 0 }, uLight: { value: 0 } }, depthTest: false, depthWrite: false }));
    const rimMat = keep(new THREE.ShaderMaterial({ vertexShader: BLUR9_VERT, fragmentShader: RIM, uniforms: { uScene: { value: display.texture }, uRes: { value: new THREE.Vector2(width, height) }, uAmount: { value: 0 }, uTime: { value: 0 } }, depthTest: false, depthWrite: false }));
    const colors = (commercial
        ? COMMERCIAL_ACTS.map(act => act.stageHex)
        : ['#0a241c', '#07131e', '#172131', '#0b3527', '#382b1d', '#0d2033', '#143b32', '#0a211e']
    ).map(c => new THREE.Color(c));
    let qualityScale = 1;
    function resize() { width = canvas.clientWidth || innerWidth; height = canvas.clientHeight || innerHeight; portrait = width < 769 && height > width; quality = qualityForViewport(width, devicePixelRatio, navigator.hardwareConcurrency || 4); geom.instanceCount = Math.min(strandCapacity, quality.strands); camera.aspect = width / height; camera.fov = portrait ? 38 : 34; camera.updateProjectionMatrix(); renderer.setPixelRatio(quality.dpr * qualityScale); renderer.setSize(width, height, false); for (const rt of [sharp, display])
        rt.setSize(Math.max(2, Math.floor(width * quality.dpr * qualityScale)), Math.max(2, Math.floor(height * quality.dpr * qualityScale))); for (const rt of [glow, blur])
        rt.setSize(Math.max(2, Math.floor(width * quality.dpr * qualityScale / 4)), Math.max(2, Math.floor(height * quality.dpr * qualityScale / 4))); rimMat.uniforms.uRes.value.set(width, height);
        if (commercial) for (const target of [wideGlow, wideBlur])
            target.setSize(Math.max(2, Math.floor(width * quality.dpr * qualityScale / 8)), Math.max(2, Math.floor(height * quality.dpr * qualityScale / 8)));
    }
    resize();
    renderer.setRenderTarget(sharp);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    if (!complete) {
        objects.forEach(o => o.dispose());
        renderer.dispose();
        throw Error('Unsupported scene framebuffer');
    }
    const onLost = (e: Event) => { e.preventDefault(); onFailure(); };
    // Warm all scene materials before their first narrative entrance.
    const prepared = commercial ? ready.then(() => {
        if (!cancelled) return renderer.compileAsync(scene, camera).then(() => undefined);
    }) : undefined;
    if (!commercial) {
        void ready.catch(onFailure);
        void renderer.compileAsync(scene, camera).catch(onFailure);
    }
    canvas.addEventListener('webglcontextlost', onLost);
    let previousTime = 0, slowFrames = 0;
    return {
        ready: prepared,
        resize,
        setWorkspaceModule: (index: number) => {
            selectedModule = Math.max(0, Math.min(desktopUrls.length - 1, index));
        },
        render: (p, time, pointer, gallery) => {
            if (commercial) {
                const state = evaluateCommercialV3(p, portrait);
                const stops = COMMERCIAL_ACTS.map(a => a.at);
                const idx = stops.reduce((acc, s, i) => (p >= s ? i : acc), 0);
                const currColor = colors[idx];
                const nextColor = colors[Math.min(colors.length - 1, idx + 1)];
                const startStop = stops[idx];
                const nextStop = stops[Math.min(stops.length - 1, idx + 1)];
                const local = nextStop > startStop ? ramp(startStop + (nextStop - startStop) * 0.35, nextStop, p) : 0;
                bgMat.uniforms.uBase.value.copy(currColor).lerp(nextColor, local);
                bgMat.uniforms.uLight.value = state.lightStage;
                bgMat.uniforms.uTime.value = time;
                bgMat.uniforms.uCaustic.value = state.causticIntensity;
                bgMat.uniforms.uChampagne.value = state.champagne;

                camera.position.set(...state.camera);
                camera.position.x += pointer.x * .16;
                camera.position.y += pointer.y * .10;
                camera.lookAt(...state.target);
                camera.rotation.z += state.bank;

                logo.visible = state.logo > .01;
                logo.position.set(state.logoX, state.logoY, 0);
                logo.scale.setScalar((portrait ? .60 - state.explode * .12 : 1.06) * state.logo);
                logo.rotation.set(.18 + Math.sin(time * .45) * .04 - pointer.y * .12, state.logoYaw + Math.sin(time * .3) * .06 + pointer.x * .18, 0);
                coreDiamond.rotation.set(time * .35, time * .5, 0);
                coreDiamondMat.opacity = .85 * state.logo * (1 - state.explode * .55);
                scene.environmentRotation.set(.05, Math.sin(time * .2) * .45 + p * 1.9 + pointer.x * .2, .1);

                blades.forEach((blade, i) => {
                    const offset = state.explode * (.86 + i * .07);
                    blade.position.copy(axes[i]).multiplyScalar(offset);
                    blade.rotation.set(offset * (i % 2 ? .42 : -.42), offset * (i % 2 ? .62 : -.62), offset * (i - 1.5) * .18);
                });

                portal.visible = state.portalWeight > .01;
                portal.position.set(state.portalX, state.portalY, -.8);
                portal.scale.setScalar(state.portalScale);
                portal.rotation.set(state.portalTilt * .85, state.portalTilt * .62 + p * 1.25, time * .028 + state.bank);
                ringMat.color.set(state.champagne > .35 ? '#7e6243' : '#184737');
                key.position.set(-3 + Math.sin(time * .25) * 1.5 - pointer.x * 1.8, 4 + pointer.y * .9, 6);
                rim.color.set(state.champagne > .35 ? '#f2d6a0' : '#a5e8cf');
                warm.intensity = state.champagne * 10;

                uniforms.uTime.value = time;
                uniforms.uWFan.value = state.fan;
                uniforms.uWBrush.value = state.brush;
                uniforms.uWBeam.value = state.beam;
                uniforms.uWHourglass.value = state.hourglass;
                uniforms.uWTube.value = state.tube;
                uniforms.uWIris.value = state.iris;
                uniforms.uPortrait.value = portrait ? 1 : 0;
                uniforms.uPointer.value.copy(pointer);
                uniforms.uChampagne.value = state.champagne;
                uniforms.uTwist.value = state.twist;
                uniforms.uIntroGrow.value = Math.min(1, .28 + time * .72);
                uniforms.uIntensity.value = (.28 + state.beam * .14 + state.tube * .20) * (1 - state.lightStage * .72);
                uniforms.uRibbonWidth.value = state.tube > .45 ? .0052 : .0027;
                fibres.position.set(state.fan * .85, portrait ? .68 : 0, -.6);
                fibres.scale.setScalar(portrait ? .74 : 1);
                fibres.rotation.z = portrait ? state.hourglass * Math.PI / 2 : 0;
                luminous.position.copy(fibres.position);
                luminous.scale.copy(fibres.scale);
                luminous.rotation.copy(fibres.rotation);
                beads.visible = p < .60;
                beads.position.copy(fibres.position);
                beads.scale.copy(fibres.scale);
                beads.rotation.copy(fibres.rotation);

                terrainPoints.visible = state.terrainHorizon > .01;
                terrainMat.uniforms.uTime.value = time;
                terrainMat.uniforms.uOpacity.value = state.terrainHorizon;

                product.visible = !portrait && state.workstation > .01;
                const rev = state.workstationReveal;
                const ex = state.workstationExit;
                const prodOpacity = Math.max(0, Math.min(1, state.workstation * 1.4));
                product.position.set(
                    .96 * (1 - ex) + pointer.x * .07,
                    THREE.MathUtils.lerp(.18, -.28, ex) - (1 - rev) * 1.8,
                    .32 * (1 - ex)
                );
                product.rotation.set(-(1 - rev) * .58 + pointer.y * .04, -.12 + Math.sin((1 - rev) * Math.PI) * .32 + pointer.x * .07, 0);
                product.scale.setScalar(.62);
                screenMat.opacity = prodOpacity;
                shellMat.opacity = prodOpacity;
                screenMat.map = workspaceDesktopTex[selectedModule] ?? screenTex;

                phoneGroup.visible = state.workstation > .02;
                phoneGroup.position.set(
                    portrait ? 0 : 2.22,
                    portrait
                        ? THREE.MathUtils.lerp(-1.05, -1.65, ex) - (1 - rev) * .9
                        : -.28 - (1 - rev) * 1.5 + Math.sin(time * .8) * .04,
                    portrait ? .35 * (1 - ex) : .98
                );
                phoneGroup.rotation.set(
                    -(1 - rev) * .42,
                    portrait ? Math.sin((1 - rev) * Math.PI) * .25 : -.28 + pointer.x * .09,
                    portrait ? 0 : .03
                );
                phoneGroup.scale.setScalar(portrait ? .98 : .74);
                phoneMat.opacity = prodOpacity;
                phoneBodyMat.opacity = prodOpacity;
                phoneMat.map = workspaceAndroidTex[selectedModule] ?? mobileTex;

                compMat.uniforms.uLight.value = state.lightStage;
                compMat.uniforms.uEnergy.value = .65;
            } else {
            const state = evaluateV2(p, portrait);
            const { idx } = state;
            const next = colors[Math.min(7, idx + 1)];
            const end = [.12, .24, .36, .48, .61, .75, .90, 1][idx];
            const local = ramp(end - .035, end, p);
            bgMat.uniforms.uBase.value.copy(colors[idx]).lerp(next, local);
            bgMat.uniforms.uLight.value = state.lightStage;
            bgMat.uniforms.uTime.value = time;
            camera.position.set(...state.camera);
            camera.position.x += pointer.x * .12;
            camera.position.y += pointer.y * .08;
            camera.lookAt(...state.target);
            camera.rotation.z += state.bank;
            if (!commercial) {
                logo.visible = state.logo > .01;
                logo.position.set(portrait ? 0 : state.logoX, state.logoY, 0);
                logo.scale.setScalar((portrait ? .58 - state.explode * .14 : 1.05) * state.logo);
                logo.rotation.set(.20 + Math.sin(time * .45) * .04, state.logoYaw + Math.sin(time * .3) * .07, 0);
                scene.environmentRotation.set(.05, Math.sin(time * .2) * .45 + p * 1.8, .1);
                blades.forEach((blade, i) => {
                    const offset = state.explode * (.8 + i * .06);
                    blade.position.copy(axes[i]).multiplyScalar(offset);
                    blade.rotation.set(offset * (i % 2 ? .4 : -.4), offset * (i % 2 ? .6 : -.6), offset * (i - 1.5) * .18);
                });
                portal.visible = p < .63;
                portal.position.set(portrait ? 0 : state.logoX, .15 + (portrait ? .7 : 0), -.8);
                portal.scale.setScalar((portrait ? .57 : .80) * (1 - ramp(.55, .63, p)));
                portal.rotation.set(state.explode * .9, state.explode * .65 + p * 1.2, time * .025 + state.bank);
                ringMat.color.set(state.champagne > .4 ? '#746049' : '#163d30');
                key.position.set(-3 + Math.sin(time * .25) * 1.5, 4, 6);
                rim.color.set(state.champagne > .4 ? '#f2d6a0' : '#a5e8cf');
                warm.intensity = state.champagne * 9;

                uniforms.uTime.value = time;
                uniforms.uWFan.value = state.fan;
                uniforms.uWBrush.value = state.brush;
                uniforms.uWBeam.value = state.beam;
                uniforms.uWHourglass.value = state.hourglass;
                uniforms.uWTube.value = state.tube;
                uniforms.uWIris.value = state.iris;
                uniforms.uPortrait.value = portrait ? 1 : 0;
                uniforms.uPointer.value.copy(pointer);
                uniforms.uChampagne.value = state.champagne;
                uniforms.uTwist.value = 1.6 + ramp(.48, .60, p) * 1.5;
                uniforms.uIntroGrow.value = Math.min(1, .2 + time * .65);
                uniforms.uIntensity.value = (.25 + state.beam * .12 + state.tube * .18) * (1 - state.lightStage * .8) * (1 - state.gallery * .6);
                uniforms.uRibbonWidth.value = state.tube > .5 ? .005 : .0025;
                fibres.position.set(state.fan * .9, portrait ? .7 : 0, -.6);
                fibres.scale.setScalar(portrait ? .72 : 1);
                fibres.rotation.z = portrait ? state.hourglass * Math.PI / 2 : 0;
                luminous.position.copy(fibres.position);
                luminous.scale.copy(fibres.scale);
                luminous.rotation.copy(fibres.rotation);
                beads.visible = p < .30;
                beads.position.copy(fibres.position);
                beads.scale.copy(fibres.scale);
                beads.rotation.copy(fibres.rotation);
            }
            product.visible = state.workstation > .01;
            const reveal = ramp(.755, .825, p);
            const exit = ramp(.90, .945, p);
            product.position.set(0, THREE.MathUtils.lerp(portrait ? .95 : .36, portrait ? .70 : -.30, exit) - (1 - reveal) * 2.4, .4 * (1 - exit));
            product.rotation.set(-(1 - reveal) * .75, Math.sin((1 - reveal) * Math.PI) * .4, 0);
            product.scale.set(THREE.MathUtils.lerp(portrait ? .40 : .87, .30, exit), THREE.MathUtils.lerp(portrait ? 1.07 : .87, .53, exit), 1);
            screenMat.opacity = 1 - exit;
            shellMat.opacity = 1 - exit;
            screenMat.map = portrait ? mobileTex : screenTex;
            galleryGroup.visible = state.gallery > .01;
            galleryGroup.position.set(0, portrait ? .65 : -.35, 0);
            galleryGroup.scale.setScalar(portrait ? .78 : 1);
            cards.forEach((card, i) => {
                const offset = ((i - gallery + gallerySize / 2) % gallerySize + gallerySize) % gallerySize - gallerySize / 2;
                card.visible = true;
                card.position.set(Math.sin(offset * .36) * 3.9, -Math.pow(offset * .14, 2) + .05, Math.cos(offset * .36) * 1.8 - 1.8);
                card.rotation.y = offset * -.36;
                const scale = state.gallery * (1 - Math.min(.12, Math.abs(offset) * .03));
                card.scale.set(scale * (card.userData.aspectScale ?? 1), scale, scale);
            });
            }
            renderer.info.reset();
            renderer.setRenderTarget(sharp);
            renderer.render(scene, camera);
            renderer.setRenderTarget(glow);
            renderer.setClearColor(0, 1);
            renderer.clear();
            renderer.render(glowScene, camera);
            post.material = blurMat;
            blurMat.uniforms.uTex.value = glow.texture;
            blurMat.uniforms.uDir.value.set(1 / glow.width, 0);
            renderer.setRenderTarget(blur);
            renderer.render(postScene, postCam);
            blurMat.uniforms.uTex.value = blur.texture;
            blurMat.uniforms.uDir.value.set(0, 1 / glow.height);
            renderer.setRenderTarget(glow);
            renderer.render(postScene, postCam);
            if (commercial) {
                blurMat.uniforms.uTex.value = glow.texture;
                blurMat.uniforms.uDir.value.set(1 / wideGlow.width, 0);
                renderer.setRenderTarget(wideBlur);
                renderer.render(postScene, postCam);
                blurMat.uniforms.uTex.value = wideBlur.texture;
                blurMat.uniforms.uDir.value.set(0, 1 / wideGlow.height);
                renderer.setRenderTarget(wideGlow);
                renderer.render(postScene, postCam);
            }
            post.material = compMat;
            const useRim = !commercial;
            renderer.setRenderTarget(useRim ? display : null);
            renderer.render(postScene, postCam);
            if (useRim) {
                const stateV2 = evaluateV2(p, portrait);
                post.material = rimMat;
                rimMat.uniforms.uAmount.value = stateV2.gallery;
                rimMat.uniforms.uTime.value = time;
                renderer.setRenderTarget(null);
                renderer.render(postScene, postCam);
            }
            const wallTime = performance.now() / 1000;
            const delta = wallTime - previousTime;
            if (previousTime && delta > .033 && delta < 1)
                slowFrames++;
            else
                slowFrames = Math.max(0, slowFrames - 1);
            previousTime = wallTime;
            if (slowFrames > 100 && qualityScale > .65) {
                qualityScale = Math.max(.65, qualityScale - .15);
                slowFrames = 0;
                resize();
            }
            return { tier: quality.tier, renderer: gpu, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, dpr: quality.dpr, qualityScale };
        }, dispose: () => { cancelled = true; canvas.removeEventListener('webglcontextlost', onLost); objects.forEach(o => o.dispose()); renderer.dispose(); } };
}
