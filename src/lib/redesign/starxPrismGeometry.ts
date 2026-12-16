import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

/**
 * Converts 512x512 SVG StarX Mark v2 coordinates into centered normalized
 * Three.js world space (~[-1, 1] scale).
 */
function nX(px: number): number {
  return (px - 256) / 228;
}

function nY(py: number): number {
  return (256 - py) / 228;
}

/**
 * Procedurally extrudes the approved StarX v2 4-point compass prism with an
 * optical central diamond cutout and smooth chamfer bevels.
 */
export function createStarxPrismGeometry(): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  outer.moveTo(nX(256), nY(28));
  outer.lineTo(nX(294), nY(218));
  outer.lineTo(nX(468), nY(256));
  outer.lineTo(nX(294), nY(294));
  outer.lineTo(nX(256), nY(484));
  outer.lineTo(nX(218), nY(294));
  outer.lineTo(nX(44), nY(256));
  outer.lineTo(nX(218), nY(218));
  outer.closePath();

  const innerVoid = new THREE.Path();
  innerVoid.moveTo(nX(256), nY(200));
  innerVoid.lineTo(nX(270), nY(242));
  innerVoid.lineTo(nX(312), nY(256));
  innerVoid.lineTo(nX(270), nY(270));
  innerVoid.lineTo(nX(256), nY(312));
  innerVoid.lineTo(nX(242), nY(270));
  innerVoid.lineTo(nX(200), nY(256));
  innerVoid.lineTo(nX(242), nY(242));
  innerVoid.closePath();

  outer.holes.push(innerVoid);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function createStarxPrismMaterial(
  dispersionEnabled: boolean
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#20C58E'),
    emissive: new THREE.Color('#0B1511'),
    emissiveIntensity: 0.25,
    metalness: 0.04,
    roughness: 0.08,
    transmission: 0.9,
    thickness: 0.95,
    ior: 1.54,
    dispersion: dispersionEnabled ? 0.72 : 0,
    attenuationColor: new THREE.Color('#147D5B'),
    attenuationDistance: 1.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.95,
    envMapIntensity: 1.45,
  });
}

/**
 * Installs immediate zero-network RoomEnvironment PMREM lighting, then optionally
 * upgrades to the self-hosted CC0 Poly Haven studio HDRI after idle.
 */
export function installProgressiveStudioIBL(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  allowHdrUpgrade: boolean
): () => void {
  let disposed = false;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const roomScene = new RoomEnvironment();
  let currentTarget: THREE.WebGLRenderTarget | null = pmrem.fromScene(roomScene, 0.04);
  roomScene.dispose();
  scene.environment = currentTarget.texture;

  if (allowHdrUpgrade) {
    const startHdr = () => {
      if (disposed) return;
      const loader = new HDRLoader();
      loader.load(
        '/env/studio_small_02_1k.hdr',
        (hdrTex) => {
          if (disposed) {
            hdrTex.dispose();
            return;
          }
          const nextTarget = pmrem.fromEquirectangular(hdrTex);
          hdrTex.dispose();
          const prev = currentTarget;
          currentTarget = nextTarget;
          scene.environment = nextTarget.texture;
          prev?.dispose();
        },
        undefined,
        () => {
          // Keep RoomEnvironment cleanly on network failure or offline testing
        }
      );
    };

    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof idleWin.requestIdleCallback === 'function') {
      idleWin.requestIdleCallback(startHdr, { timeout: 1500 });
    } else {
      window.setTimeout(startHdr, 450);
    }
  }

  return () => {
    disposed = true;
    scene.environment = null;
    currentTarget?.dispose();
    currentTarget = null;
    pmrem.dispose();
  };
}
