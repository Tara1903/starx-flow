import * as THREE from 'three';

const nX = (px: number) => (px - 256) / 228;
const nY = (py: number) => (256 - py) / 228;

export interface StarxBladeEntry {
  mesh: THREE.Mesh;
  axisDir: THREE.Vector3;
  spinOffset: THREE.Euler;
}

export interface StarxAssemblyRig {
  group: THREE.Group;
  blades: StarxBladeEntry[];
  coreDiamond: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  coreMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Builds the StarX optical crystal as 4 independent extrude-beveled compass
 * blades + an interior illuminated core so scroll choreography can disassemble
 * it into orbiting spatial fragments and re-lock it back into one prism.
 */
export function createStarxAssemblyRig(enableDispersion: boolean): StarxAssemblyRig {
  const group = new THREE.Group();

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#20C58E'),
    emissive: new THREE.Color('#0B1511'),
    emissiveIntensity: 0.35,
    metalness: 0.05,
    roughness: 0.07,
    transmission: 0.92,
    thickness: 0.95,
    ior: 1.54,
    dispersion: enableDispersion ? 0.78 : 0,
    attenuationColor: new THREE.Color('#147D5B'),
    attenuationDistance: 1.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.55,
    transparent: true,
    opacity: 1,
  });

  // 4 compass blade contours meeting cleanly around center aperture (256 +/- 38 outer, +/- 14 inner)
  const bladeDefs: Array<{
    pts: [number, number][];
    dir: THREE.Vector3;
    spin: THREE.Euler;
  }> = [
    // North blade
    {
      pts: [
        [nX(256), nY(28)],
        [nX(294), nY(218)],
        [nX(270), nY(242)],
        [nX(256), nY(200)],
        [nX(242), nY(242)],
        [nX(218), nY(218)],
      ],
      dir: new THREE.Vector3(0.05, 1.35, 0.35),
      spin: new THREE.Euler(0.65, -0.5, 0.42),
    },
    // East blade
    {
      pts: [
        [nX(468), nY(256)],
        [nX(294), nY(294)],
        [nX(270), nY(270)],
        [nX(312), nY(256)],
        [nX(270), nY(242)],
        [nX(294), nY(218)],
      ],
      dir: new THREE.Vector3(1.42, -0.1, -0.25),
      spin: new THREE.Euler(-0.4, 0.8, -0.3),
    },
    // South blade
    {
      pts: [
        [nX(256), nY(484)],
        [nX(218), nY(294)],
        [nX(242), nY(270)],
        [nX(256), nY(312)],
        [nX(270), nY(270)],
        [nX(294), nY(294)],
      ],
      dir: new THREE.Vector3(-0.08, -1.35, 0.28),
      spin: new THREE.Euler(-0.7, 0.45, 0.55),
    },
    // West blade
    {
      pts: [
        [nX(44), nY(256)],
        [nX(218), nY(218)],
        [nX(242), nY(242)],
        [nX(200), nY(256)],
        [nX(242), nY(270)],
        [nX(218), nY(294)],
      ],
      dir: new THREE.Vector3(-1.42, 0.12, -0.32),
      spin: new THREE.Euler(0.35, -0.85, -0.45),
    },
  ];

  const geometries: THREE.BufferGeometry[] = [];
  const blades: StarxBladeEntry[] = [];

  for (const def of bladeDefs) {
    const shape = new THREE.Shape();
    def.pts.forEach(([x, y], i) => {
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.048,
      bevelSize: 0.036,
      bevelSegments: 3,
      curveSegments: 4,
    });
    geo.translate(0, 0, -0.1);
    geo.computeVertexNormals();
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, material);
    group.add(mesh);
    blades.push({ mesh, axisDir: def.dir, spinOffset: def.spin });
  }

  // Central inner focal diamond that pulses brightly during unification lock
  const coreGeo = new THREE.OctahedronGeometry(0.14, 0);
  geometries.push(coreGeo);
  const coreMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#A5E8CF'),
    emissive: new THREE.Color('#34D399'),
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.9,
  });
  const coreDiamond = new THREE.Mesh(coreGeo, coreMaterial);
  group.add(coreDiamond);

  return {
    group,
    blades,
    coreDiamond,
    material,
    coreMaterial,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      material.dispose();
      coreMaterial.dispose();
    },
  };
}

export interface RisingWorkstationRig {
  group: THREE.Group;
  setReveal: (reveal: number, time: number, isMob?: boolean) => void;
  dispose: () => void;
}

/**
 * Procedural dark-graphite StarX workstation frame emerging out of Beat 6 radial
 * iris and pitching smoothly upright from 48 deg back-tilt to 0 deg (01_Energy_Fibres.md Beat 12).
 */
export function createRisingWorkstationRig(): RisingWorkstationRig {
  const group = new THREE.Group();

  const shellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0E1B16'),
    emissive: new THREE.Color('#147D5B'),
    emissiveIntensity: 0.22,
    metalness: 0.45,
    roughness: 0.3,
    transparent: true,
    opacity: 0,
  });

  const rimMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#34D399'),
    transparent: true,
    opacity: 0,
  });

  const bezelGeo = new THREE.BoxGeometry(3.45, 2.05, 0.08);
  const bezelMesh = new THREE.Mesh(bezelGeo, shellMat);
  const bezelEdges = new THREE.EdgesGeometry(bezelGeo);
  const bezelLines = new THREE.LineSegments(bezelEdges, rimMat);
  group.add(bezelMesh);
  group.add(bezelLines);

  const deckGeo = new THREE.BoxGeometry(3.45, 0.07, 1.9);
  const deckMesh = new THREE.Mesh(deckGeo, shellMat);
  deckMesh.position.set(0, -1.04, 0.95);
  const deckEdges = new THREE.EdgesGeometry(deckGeo);
  const deckLines = new THREE.LineSegments(deckEdges, rimMat);
  deckLines.position.copy(deckMesh.position);
  group.add(deckMesh);
  group.add(deckLines);

  // Paint ultra-clean motion telemetry workstation preview onto CanvasTexture
  const cvs = document.createElement('canvas');
  cvs.width = 1280;
  cvs.height = 760;
  const ctx = cvs.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#050908';
    ctx.fillRect(0, 0, 1280, 760);

    ctx.fillStyle = '#0B1511';
    ctx.fillRect(28, 28, 1224, 62);
    ctx.strokeStyle = 'rgba(165, 232, 207, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, 1224, 62);

    ctx.fillStyle = '#34D399';
    ctx.font = '600 18px monospace';
    ctx.fillText('STARX FLOW // MOTION ORCHESTRATION WORKSPACE', 56, 65);

    // Subtle channel / inbox / workflow columns showing converged data beams
    const cards = [
      ['01 · UNIFIED STREAM', 'Web Chat · Business Email · Live Slots', '#19B583'],
      ['02 · KNOWLEDGE CORE', 'Grounded Workspace Policies · Gap Alerts', '#34D399'],
      ['03 · OPERATOR TAKEOVER', 'Instant AI Pause · Champagne Control State', '#F2D6A0'],
    ] as const;

    cards.forEach(([tag, desc, col], idx) => {
      const x = 44 + idx * 404;
      ctx.fillStyle = '#0B1511';
      ctx.fillRect(x, 126, 382, 584);
      ctx.strokeStyle = 'rgba(165, 232, 207, 0.16)';
      ctx.strokeRect(x, 126, 382, 584);

      ctx.fillStyle = col;
      ctx.font = '600 16px monospace';
      ctx.fillText(tag, x + 26, 174);

      ctx.fillStyle = '#EFF8F3';
      ctx.font = '500 22px sans-serif';
      ctx.fillText(desc, x + 26, 224, 330);

      // Signal wave bar visualization
      for (let b = 0; b < 5; b++) {
        const w = 120 + ((b * 97 + idx * 53) % 210);
        const by = 286 + b * 66;
        ctx.fillStyle = 'rgba(20, 35, 30, 0.9)';
        ctx.fillRect(x + 26, by, 330, 42);
        ctx.fillStyle = `${col}33`;
        ctx.fillRect(x + 26, by, w, 42);
        ctx.strokeStyle = `${col}66`;
        ctx.strokeRect(x + 26, by, w, 42);
      }
    });
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;

  const screenMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
  });
  const screenGeo = new THREE.PlaneGeometry(3.26, 1.88);
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 0, 0.048);
  group.add(screenMesh);

  return {
    group,
    setReveal: (reveal: number, time: number, isMob = false) => {
      const v = Math.max(0, Math.min(1, reveal));
      group.visible = v > 0.005;
      if (!group.visible) return;
      // 48 degrees (0.8378 rad) tilted back -> straightens to 0 rad as reveal -> 1
      const pitch = (1 - v) * 0.8378;
      group.rotation.x = -pitch;
      group.rotation.y = Math.sin(time * 0.45) * 0.06;
      const baseScale = isMob ? 0.42 : 0.92;
      group.position.set(0, THREE.MathUtils.lerp(-1.95, 0.14, v), THREE.MathUtils.lerp(-0.9, 0.55, v));
      group.scale.setScalar(THREE.MathUtils.lerp(baseScale * 0.78, baseScale, v));
      shellMat.opacity = v;
      screenMat.opacity = v;
      rimMat.opacity = v * 0.72;
    },
    dispose: () => {
      bezelGeo.dispose();
      bezelEdges.dispose();
      deckGeo.dispose();
      deckEdges.dispose();
      screenGeo.dispose();
      shellMat.dispose();
      rimMat.dispose();
      screenMat.dispose();
      tex.dispose();
    },
  };
}
