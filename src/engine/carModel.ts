import * as THREE from 'three';
import { CarConfig, WheelDesign } from '../types';
import {
  CockpitClusterRenderer,
  ProceduralTextureSet,
  createBahrainPlateTexture,
  createCockpitClusterRenderer,
} from './textures';

export interface CarModelRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  steeringWheel: THREE.Group;
  clusterRenderer: CockpitClusterRenderer;
  wheels: {
    frontLeftPivot: THREE.Group;
    frontRightPivot: THREE.Group;
    frontLeftSpin: THREE.Group;
    frontRightSpin: THREE.Group;
    rearLeftSpin: THREE.Group;
    rearRightSpin: THREE.Group;
    suspOffsets: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  };
  headlightSpots: THREE.SpotLight[];
  headlightMat: THREE.MeshStandardMaterial;
  drlMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  tailLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  leftIndicatorMat: THREE.MeshStandardMaterial;
  rightIndicatorMat: THREE.MeshStandardMaterial;
  exhaustFlames: THREE.Mesh[];
  hoodGroup: THREE.Group;
  applyConfig: (config: CarConfig) => void;
  updateDamage: (damagePct: number) => void;
  updateBrakeGlow: (brakeTempC: number) => void;
  dispose: () => void;
}

function makeWheelSpokes(
  design: WheelDesign,
  radius: number,
  mat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const spokeLen = radius * 0.86;

  if (design === '827m_star') {
    // Dense matte-black BMW M 827M CSL interlocking twin Y-spokes (matches reference image)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      for (const sgn of [-1, 1]) {
        const angle = a + sgn * 0.14;
        const inner = new THREE.Mesh(
          new THREE.BoxGeometry(0.022, spokeLen * 0.56, 0.022),
          mat
        );
        inner.position.set(0.008, Math.cos(angle) * spokeLen * 0.25, Math.sin(angle) * spokeLen * 0.25);
        inner.rotation.x = angle + sgn * 0.06;
        inner.castShadow = true;
        g.add(inner);

        // Outer split Y arms reaching rim lip
        for (const ySgn of [-1, 1]) {
          const arm = new THREE.Mesh(
            new THREE.BoxGeometry(0.018, spokeLen * 0.52, 0.018),
            mat
          );
          const armAngle = angle + ySgn * 0.24;
          arm.position.set(0.014, Math.cos(armAngle) * spokeLen * 0.66, Math.sin(armAngle) * spokeLen * 0.66);
          arm.rotation.x = armAngle + ySgn * 0.28;
          arm.castShadow = true;
          g.add(arm);
        }
      }
    }
  } else if (design === '1000m_y') {
    // 10 crisp staggered forged Y-spokes
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, spokeLen * 0.92, 0.022),
        mat
      );
      spoke.position.set(0.008, Math.cos(a) * spokeLen * 0.44, Math.sin(a) * spokeLen * 0.44);
      spoke.rotation.x = a;
      spoke.castShadow = true;
      g.add(spoke);

      const branch = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, spokeLen * 0.44, 0.018),
        mat
      );
      const ba = a + 0.16;
      branch.position.set(0.014, Math.cos(ba) * spokeLen * 0.65, Math.sin(ba) * spokeLen * 0.65);
      branch.rotation.x = ba + 0.35;
      g.add(branch);
    }
  } else {
    // Track multi-spoke (14 radial motorsport spokes)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, spokeLen * 0.94, 0.017),
        mat
      );
      spoke.position.set(0.01, Math.cos(a) * spokeLen * 0.45, Math.sin(a) * spokeLen * 0.45);
      spoke.rotation.x = a;
      g.add(spoke);
    }
  }

  return g;
}

export function createBMWM4CSL(
  textures: ProceduralTextureSet,
  initialConfig: CarConfig,
  isSoftwareGl: boolean
): CarModelRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const clusterRenderer = createCockpitClusterRenderer();
  let plateTexture = createBahrainPlateTexture(initialConfig.plateText);

  // Materials library
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: initialConfig.paintColor,
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    clearcoatNormalMap: textures.clearcoatNormalMap,
    clearcoatNormalScale: new THREE.Vector2(0.08, 0.08),
    envMapIntensity: 1.25,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.carbonMap,
    normalMap: textures.carbonNormalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    bumpMap: textures.carbonBumpMap,
    bumpScale: 0.006,
    metalness: 0.35,
    roughness: 0.24,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.15,
  });

  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e1014,
    metalness: 0.3,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    metalness: 0.15,
    roughness: 0.7,
  });

  const redAccentMat = new THREE.MeshStandardMaterial({
    color: 0xd91c2b,
    metalness: 0.35,
    roughness: 0.28,
    emissive: 0x450409,
    emissiveIntensity: 0.25,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1018,
    metalness: 0.05,
    roughness: 0.05,
    transparent: true,
    opacity: 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.5,
    depthWrite: false,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    metalness: 0.96,
    roughness: 0.12,
  });

  const titaniumExhaustMat = new THREE.MeshStandardMaterial({
    color: 0x8b929d,
    metalness: 0.9,
    roughness: 0.26,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181a1e,
    map: textures.tireTreadMap,
    roughness: 0.88,
    metalness: 0.04,
  });

  const sidewallAccentMat = new THREE.MeshStandardMaterial({
    color: 0xd91c2b,
    roughness: 0.6,
    metalness: 0.1,
  });

  const wheelMat = new THREE.MeshStandardMaterial({
    color: initialConfig.wheelColor,
    metalness: 0.86,
    roughness: 0.26,
  });

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: initialConfig.caliperColor,
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: 0.85,
  });

  const brakeDiscMat = new THREE.MeshStandardMaterial({
    map: textures.brakeDiscMap,
    metalness: 0.82,
    roughness: 0.34,
    emissive: new THREE.Color(0xff4a08),
    emissiveIntensity: 0,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    map: textures.leatherMap,
    roughness: 0.62,
    metalness: 0.05,
  });

  const alcantaraMat = new THREE.MeshStandardMaterial({
    map: textures.alcantaraMap,
    roughness: 0.94,
    metalness: 0.02,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfff5d6,
    emissiveIntensity: 1.6,
    roughness: 0.1,
  });

  // BMW M4 CSL DRLs: crisp ice-white (matching reference photo) or optional yellow GT DRL
  const isYellowDrl = initialConfig.drlColor === 'yellow';
  const drlMat = new THREE.MeshStandardMaterial({
    color: isYellowDrl ? 0xffe066 : 0xf6faff,
    emissive: isYellowDrl ? 0xffc814 : 0xeef6ff,
    emissiveIntensity: 2.35,
    roughness: 0.08,
  });

  // Miniature crisp "M4 CSL" kidney grille badge CanvasTexture
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 256;
  badgeCanvas.height = 64;
  const bctx = badgeCanvas.getContext('2d')!;
  bctx.fillStyle = '#0e1014';
  bctx.fillRect(0, 0, 256, 64);
  // M tricolor slash
  bctx.fillStyle = '#0066b1'; bctx.fillRect(10, 14, 14, 36);
  bctx.fillStyle = '#2e8be6'; bctx.fillRect(26, 14, 12, 36);
  bctx.fillStyle = '#e31837'; bctx.fillRect(40, 14, 14, 36);
  bctx.fillStyle = '#f8fafc';
  bctx.font = 'italic bold 36px "Plus Jakarta Sans", sans-serif';
  bctx.fillText('M4', 64, 46);
  bctx.fillStyle = '#e31837';
  bctx.font = 'italic bold 24px "Plus Jakarta Sans", sans-serif';
  bctx.fillText('CSL', 132, 46);
  const badgeTex = new THREE.CanvasTexture(badgeCanvas);
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  badgeTex.needsUpdate = true;
  const grilleBadgeMat = new THREE.MeshBasicMaterial({ map: badgeTex });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xcc1820,
    emissive: 0xff1923,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xcc1820,
    emissive: 0xff141c,
    emissiveIntensity: 0.8,
    roughness: 0.15,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f6,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.2,
  });

  const leftIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0xff9a00,
    emissive: 0xff8800,
    emissiveIntensity: 0,
  });

  const rightIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0xff9a00,
    emissive: 0xff8800,
    emissiveIntensity: 0,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTexture,
    roughness: 0.35,
    metalness: 0.15,
  });

  const roundelMat = new THREE.MeshStandardMaterial({
    map: textures.bmwRoundelMap,
    roughness: 0.2,
    metalness: 0.5,
  });

  // =========================================================================
  // 1. PRIMARY SCULPTED CHASSIS SILHOUETTE (ExtrudeGeometry side profile)
  // Car length runs along Z (-2.38 front to +2.38 rear)
  // =========================================================================
  const sideShape = new THREE.Shape();
  // Shape X maps to local +Z (front is negative), Shape Y maps to local +Y
  sideShape.moveTo(-2.34, 0.24); // front splitter lip height
  sideShape.lineTo(-2.36, 0.44);
  sideShape.quadraticCurveTo(-2.30, 0.72, -1.96, 0.81); // nose curve
  sideShape.lineTo(-1.02, 0.88); // hood line
  sideShape.lineTo(-0.34, 1.32); // steep raked windshield base to top
  sideShape.lineTo(0.46, 1.34); // coupe roof crest
  sideShape.quadraticCurveTo(1.22, 1.24, 1.72, 0.94); // fastback rear window sweep
  sideShape.lineTo(2.26, 0.90); // trunk deck
  sideShape.lineTo(2.36, 0.72); // rear bumper upper
  sideShape.lineTo(2.33, 0.32); // rear diffuser edge
  sideShape.lineTo(1.78, 0.24); // behind rear wheel
  // Rear wheel arch cutout
  sideShape.lineTo(1.78, 0.46);
  sideShape.absarc(1.42, 0.36, 0.40, 0.22, Math.PI - 0.22, false);
  sideShape.lineTo(1.04, 0.22);
  // Rocker sill between wheels
  sideShape.lineTo(-1.06, 0.22);
  // Front wheel arch cutout
  sideShape.lineTo(-1.06, 0.46);
  sideShape.absarc(-1.42, 0.36, 0.40, 0.22, Math.PI - 0.22, false);
  sideShape.lineTo(-1.82, 0.23);
  sideShape.closePath();

  const lowerBodyGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: 1.70,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 16,
  });
  // Rotate so shape X -> +Z, shape Y -> +Y, depth centered along X
  lowerBodyGeo.translate(0, 0, -0.85);
  lowerBodyGeo.rotateY(-Math.PI / 2);
  // Wait: rotating -PI/2 maps (x, y, z) -> (-z, y, x). Check: x=-2.34 (front) -> +z=+2.34? No!
  // Let's check: rotateY(+PI/2) maps (x, y, z) -> (z, y, -x).
  // So shape x=-2.34 -> z=+2.34. Let's undo and simply rotateY(Math.PI / 2) with negated shape?
  // Simpler: flip Z scale so front (-2.34) sits at -Z!
  lowerBodyGeo.scale(1, 1, -1);
  // Recompute normals after mirroring Z
  lowerBodyGeo.computeVertexNormals();

  // Keep lower body cleanly sculpted (side body panels + lower shell)
  const lowerShellShape = new THREE.Shape();
  lowerShellShape.moveTo(-2.33, 0.22);
  lowerShellShape.lineTo(-2.36, 0.56);
  lowerShellShape.quadraticCurveTo(-2.22, 0.78, -1.85, 0.82);
  lowerShellShape.lineTo(-0.88, 0.87);
  lowerShellShape.lineTo(1.76, 0.91);
  lowerShellShape.lineTo(2.28, 0.88);
  lowerShellShape.lineTo(2.36, 0.68);
  lowerShellShape.lineTo(2.32, 0.30);
  lowerShellShape.lineTo(1.86, 0.21);
  lowerShellShape.lineTo(1.82, 0.38);
  lowerShellShape.absarc(1.42, 0.36, 0.405, 0.05, Math.PI - 0.05, false);
  lowerShellShape.lineTo(1.01, 0.21);
  lowerShellShape.lineTo(-1.01, 0.21);
  lowerShellShape.lineTo(-1.02, 0.38);
  lowerShellShape.absarc(-1.42, 0.36, 0.405, 0.05, Math.PI - 0.05, false);
  lowerShellShape.lineTo(-1.84, 0.21);
  lowerShellShape.closePath();

  const beltGeo = new THREE.ExtrudeGeometry(lowerShellShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.085,
    bevelSize: 0.045,
    bevelSegments: 8,
    curveSegments: 32,
  });
  beltGeo.translate(0, 0, -0.86);
  beltGeo.rotateY(Math.PI / 2); // maps shape X (-2.33) -> +Z (wrong) -> flip Z
  beltGeo.scale(1, 1, -1);
  beltGeo.computeVertexNormals();
  // Flip triangle winding after negative Z scale
  if (beltGeo.index) {
    const arr = beltGeo.index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    beltGeo.index.needsUpdate = true;
  } else {
    const pos = beltGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < pos.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const tmp = pos[i + 3 + k];
        pos[i + 3 + k] = pos[i + 6 + k];
        pos[i + 6 + k] = tmp;
      }
    }
    beltGeo.attributes.position.needsUpdate = true;
  }
  beltGeo.computeVertexNormals();
  lowerBodyGeo.dispose();

  const chassisMesh = new THREE.Mesh(beltGeo, paintMat);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // Underbody flat floor pan (prevents seeing through car)
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 4.44), darkTrimMat);
  floorPan.position.set(0, 0.19, 0);
  bodyGroup.add(floorPan);

  // Dark inner wheel well liners so arches never look hollow
  for (const [wx, wz] of [
    [-0.84, -1.42],
    [0.84, -1.42],
    [-0.86, 1.42],
    [0.86, 1.42],
  ]) {
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.41, 0.34, 32, 1, true, 0, Math.PI),
      darkTrimMat
    );
    well.rotation.z = Math.PI / 2;
    well.rotation.y = Math.PI / 2;
    well.position.set(wx * 0.94, 0.36, wz);
    bodyGroup.add(well);
  }

  // Wide M4 CSL front & rear fender flares
  const flareGeo = new THREE.TorusGeometry(0.405, 0.058, 20, 44, Math.PI * 1.05);
  for (const [fx, fz, scaleX] of [
    [-0.90, -1.42, 0.92],
    [0.90, -1.42, 0.92],
    [-0.925, 1.42, 1.15],
    [0.925, 1.42, 1.15],
  ]) {
    const flare = new THREE.Mesh(flareGeo, paintMat);
    flare.rotation.y = Math.PI / 2;
    flare.rotation.z = -0.08;
    flare.scale.set(1, 1, scaleX);
    flare.position.set(fx, 0.37, fz);
    flare.castShadow = true;
    bodyGroup.add(flare);
  }

  // Side M gill vents behind front wheels + crisp body door handles
  for (const sgn of [-1, 1]) {
    const gill = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.14), glossBlackMat);
    gill.position.set(sgn * 0.938, 0.62, -0.92);
    gill.rotation.x = 0.28;
    bodyGroup.add(gill);
    const gillInner = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.025), darkTrimMat);
    gillInner.position.set(sgn * 0.94, 0.62, -0.91);
    gillInner.rotation.x = 0.28;
    bodyGroup.add(gillInner);

    // Sculpted flush coupe door handle
    const handleRecess = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.055, 0.17), glossBlackMat);
    handleRecess.position.set(sgn * 0.932, 0.80, 0.34);
    bodyGroup.add(handleRecess);
    const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.13), paintMat);
    handleBar.position.set(sgn * 0.938, 0.805, 0.34);
    bodyGroup.add(handleBar);
  }

  // Sculpted carbon / painted bonnet (hood) matching reference image:
  // Twin recessed carbon power channels framed by crisp red U-shaped CSL pinstripes!
  const hoodGroup = new THREE.Group();
  hoodGroup.position.set(0, 0.87, -0.92); // pivot at cowl for subtle damage lift
  bodyGroup.add(hoodGroup);

  const hoodPanel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.042, 1.24), paintMat);
  hoodPanel.position.set(0, -0.015, -0.62);
  hoodPanel.rotation.x = 0.065;
  hoodPanel.castShadow = true;
  hoodPanel.receiveShadow = true;
  hoodGroup.add(hoodPanel);

  // Twin M4 CSL exposed carbon hood stripes/recesses + red U-frame outline
  const redTrimParts: THREE.Mesh[] = [];
  const hoodChannels: THREE.Mesh[] = [];
  for (const sgn of [-1, 1]) {
    const channel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.016, 1.02), carbonMat);
    channel.position.set(sgn * 0.25, 0.004, -0.58);
    channel.rotation.x = 0.066;
    channel.rotation.y = sgn * 0.06;
    hoodGroup.add(channel);
    hoodChannels.push(channel);

    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.24), glossBlackMat);
    vent.position.set(sgn * 0.25, 0.008, -0.44);
    vent.rotation.x = 0.068;
    hoodGroup.add(vent);

    // Outer & inner red pinstripe framing each exposed carbon channel
    const sOut = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 1.04), redAccentMat);
    sOut.position.set(sgn * 0.385, 0.008, -0.58);
    sOut.rotation.x = 0.066;
    sOut.rotation.y = sgn * 0.06;
    const sIn = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 1.04), redAccentMat);
    sIn.position.set(sgn * 0.115, 0.008, -0.58);
    sIn.rotation.x = 0.066;
    sIn.rotation.y = sgn * 0.06;
    // Rounded nose cap joining U-stripe
    const sTip = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.012, 0.02), redAccentMat);
    sTip.position.set(sgn * 0.25, -0.026, -1.09);
    sTip.rotation.x = 0.066;
    hoodGroup.add(sOut, sIn, sTip);
    redTrimParts.push(sOut, sIn, sTip);
  }

  // =========================================================================
  // 2. CABIN GREENHOUSE, PILLARS, CARBON ROOF & GLASS
  // =========================================================================
  const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.055, 1.26), carbonMat);
  roofMesh.position.set(0, 1.345, 0.16);
  roofMesh.castShadow = true;
  bodyGroup.add(roofMesh);

  // Double-bubble roof ridges + twin center-offset bright red CSL stripes (matches photo!)
  for (const sgn of [-1, 1]) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.026, 1.18), carbonMat);
    ridge.position.set(sgn * 0.32, 1.368, 0.16);
    bodyGroup.add(ridge);
    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 1.20), redAccentMat);
    roofStripe.position.set(sgn * 0.16, 1.376, 0.16);
    bodyGroup.add(roofStripe);
    redTrimParts.push(roofStripe);
  }

  // Shark-fin antenna
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 4), glossBlackMat);
  fin.scale.set(0.55, 1, 2.2);
  fin.position.set(0, 1.40, 0.66);
  bodyGroup.add(fin);

  // A, B, and C pillars
  for (const sgn of [-1, 1]) {
    // A-pillar
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.085), paintMat);
    aPillar.position.set(sgn * 0.70, 1.10, -0.62);
    aPillar.rotation.x = 0.78;
    aPillar.rotation.z = sgn * 0.22;
    bodyGroup.add(aPillar);

    // B-pillar
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.10), glossBlackMat);
    bPillar.position.set(sgn * 0.72, 1.12, 0.24);
    bPillar.rotation.z = sgn * 0.24;
    bodyGroup.add(bPillar);

    // C-pillar
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.14), paintMat);
    cPillar.position.set(sgn * 0.70, 1.10, 1.06);
    cPillar.rotation.x = -0.96;
    cPillar.rotation.z = sgn * 0.20;
    bodyGroup.add(cPillar);

    // Roof rail edge & longitudinal drip rail channel
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.24), paintMat);
    rail.position.set(sgn * 0.66, 1.33, 0.16);
    bodyGroup.add(rail);
    const dripRail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 1.22), glossBlackMat);
    dripRail.position.set(sgn * 0.625, 1.358, 0.16);
    bodyGroup.add(dripRail);
  }

  // Windshield (front) + cracked spiderweb damage overlay + wipers
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.76), glassMat);
  windshield.position.set(0, 1.11, -0.67);
  windshield.rotation.x = -0.86;
  windshield.renderOrder = 4;
  bodyGroup.add(windshield);

  const crackMat = new THREE.MeshBasicMaterial({
    map: textures.windshieldCrackMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const windshieldCrack = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.72), crackMat);
  windshieldCrack.position.set(0, 1.114, -0.674);
  windshieldCrack.rotation.x = -0.86;
  windshieldCrack.renderOrder = 5;
  windshieldCrack.visible = false;
  bodyGroup.add(windshieldCrack);

  // Dual sculpted windshield wipers resting along cowl
  for (const [wx, rotZ] of [[-0.24, -0.14], [0.22, -0.12]] as const) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.02), darkTrimMat);
    wiper.position.set(wx, 0.895, -0.92);
    wiper.rotation.set(-0.55, 0.08, rotZ);
    bodyGroup.add(wiper);
  }

  // Rear fastback glass
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.90), glassMat);
  rearGlass.position.set(0, 1.13, 1.13);
  rearGlass.rotation.x = 1.05;
  rearGlass.renderOrder = 4;
  bodyGroup.add(rearGlass);

  // Side windows
  for (const sgn of [-1, 1]) {
    const sideGlassShape = new THREE.Shape();
    sideGlassShape.moveTo(-0.82, 0.89);
    sideGlassShape.lineTo(-0.42, 1.31);
    sideGlassShape.lineTo(0.76, 1.30);
    sideGlassShape.lineTo(1.36, 0.91);
    sideGlassShape.closePath();
    const sGlass = new THREE.Mesh(new THREE.ShapeGeometry(sideGlassShape), glassMat);
    sGlass.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2;
    sGlass.position.set(sgn * 0.735, 0, 0);
    // Flip mirror alignment for side
    if (sgn < 0) sGlass.rotation.y = Math.PI / 2;
    sGlass.material = glassMat;
    const dblGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.42), glassMat);
    dblGlass.position.set(sgn * 0.73, 1.10, 0.18);
    dblGlass.rotation.y = sgn * (Math.PI / 2);
    dblGlass.rotation.x = sgn * -0.22;
    dblGlass.renderOrder = 4;
    sGlass.geometry.dispose();
    bodyGroup.add(dblGlass);
  }

  // =========================================================================
  // 3. AGGRESSIVE G82 M4 CSL FRONT FASCIA, KIDNEY GRILLE & LASER LIGHTS
  // =========================================================================
  // Giant vertical frameless BMW kidney grille (with red perimeter + M4 CSL badge)
  const grilleSurround = new THREE.Group();
  grilleSurround.position.set(0, 0.49, -2.375);
  bodyGroup.add(grilleSurround);

  for (const sgn of [-1, 1]) {
    // Grille recess cavity (tapered G82 style)
    const hole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.06), glossBlackMat);
    hole.position.set(sgn * 0.19, 0, -0.012);
    grilleSurround.add(hole);

    // CSL crisp red perimeter frame wrapping each vertical kidney
    const topRim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.022, 0.048), redAccentMat);
    topRim.position.set(sgn * 0.19, 0.23, 0.008);
    topRim.rotation.z = sgn * -0.08;
    const botRim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.022, 0.048), redAccentMat);
    botRim.position.set(sgn * 0.18, -0.23, 0.008);
    botRim.rotation.z = sgn * 0.12;
    const outRim = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.46, 0.048), redAccentMat);
    outRim.position.set(sgn * 0.35, 0, 0.008);
    outRim.rotation.z = sgn * -0.10;
    const inRim = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.46, 0.048), redAccentMat);
    inRim.position.set(sgn * 0.022, 0, 0.008);
    grilleSurround.add(topRim, botRim, outRim, inRim);
    redTrimParts.push(topRim, botRim, outRim, inRim);

    // Horizontal Y-shaped CSL mesh slats inside kidney
    for (let k = -2; k <= 2; k++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.02, 0.03), darkTrimMat);
      slat.position.set(sgn * 0.19, k * 0.075, 0.009);
      grilleSurround.add(slat);
    }

    // Aggressive deep angular side bumper air intakes
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.09), glossBlackMat);
    intake.position.set(sgn * 0.65, -0.08, 0.028);
    intake.rotation.y = sgn * -0.20;
    grilleSurround.add(intake);

    // Side air curtain vertical carbon blade
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.26, 0.10), carbonMat);
    blade.position.set(sgn * 0.84, -0.08, 0.055);
    blade.rotation.y = sgn * -0.26;
    grilleSurround.add(blade);
  }

  // Gloss black center sensor bumper crossbar across middle of kidneys
  const sensorBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.055), glossBlackMat);
  sensorBar.position.set(0, 0.02, 0.015);
  grilleSurround.add(sensorBar);

  // Engine-bay aluminum V-strut brace hint visible behind open vertical kidneys
  const strutMat = new THREE.MeshStandardMaterial({ color: 0xb6c0cc, metalness: 0.9, roughness: 0.25 });
  for (const sgn of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.34, 0.022), strutMat);
    strut.position.set(sgn * 0.14, 0.02, -0.024);
    strut.rotation.z = sgn * 0.28;
    grilleSurround.add(strut);
  }

  // Miniature M4 CSL badge inside right-hand kidney (car's left, viewer's right when facing front)
  const kidneyBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.035), grilleBadgeMat);
  kidneyBadge.position.set(-0.22, 0.135, 0.034);
  kidneyBadge.rotation.y = Math.PI;
  grilleSurround.add(kidneyBadge);

  // Front Laser LED Headlights with Crisp Twin J/U DRL Blades (white default matching reference photo!)
  const headlightSpots: THREE.SpotLight[] = [];
  for (const sgn of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.125, 0.16), glossBlackMat);
    housing.position.set(sgn * 0.63, 0.66, -2.28);
    housing.rotation.y = sgn * -0.24;
    bodyGroup.add(housing);

    // Twin sleek laser projector lenses + crisp J-shaped DRL arcs
    for (const px of [-0.085, 0.085]) {
      const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.06, 24), headlightMat);
      proj.rotation.x = Math.PI / 2;
      proj.position.set(sgn * 0.63 + px, 0.665, -2.352);
      bodyGroup.add(proj);

      // Sleek iconic BMW double-J DRL signature
      const drlArc = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.0095, 14, 36, Math.PI * 0.95), drlMat);
      drlArc.rotation.z = Math.PI * 1.05;
      drlArc.position.set(sgn * 0.63 + px, 0.662, -2.372);
      drlArc.rotation.y = sgn * -0.24;
      bodyGroup.add(drlArc);
    }

    // Front amber indicator strip
    const ind = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.02, 0.03),
      sgn < 0 ? leftIndicatorMat : rightIndicatorMat
    );
    ind.position.set(sgn * 0.80, 0.66, -2.29);
    ind.rotation.y = sgn * -0.35;
    bodyGroup.add(ind);

    // Real dynamic headlight beam SpotLight
    const spot = new THREE.SpotLight(0xfff4d9, 0, 75, Math.PI / 5.2, 0.55, 1.35);
    spot.position.set(sgn * 0.65, 0.66, -2.38);
    spot.target.position.set(sgn * 0.45, -0.3, -28);
    spot.castShadow = false; // keep shadow casters <= 1 for 60 FPS
    bodyGroup.add(spot, spot.target);
    headlightSpots.push(spot);
  }

  // Front BMW roundel badge
  const frontRoundel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 32), roundelMat);
  frontRoundel.position.set(0, 0.77, -2.24);
  frontRoundel.rotation.x = 0.25;
  bodyGroup.add(frontRoundel);

  // Front Bahrain plate
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.115, 0.018), plateMat);
  frontPlate.position.set(0, 0.36, -2.41);
  bodyGroup.add(frontPlate);

  // =========================================================================
  // 4. REAR FASCIA, LASER TAILLIGHTS, QUAD EXHAUST & BADGES
  // =========================================================================
  for (const sgn of [-1, 1]) {
    // Sleek G82 taillight bar
    const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.08), glossBlackMat);
    tailHousing.position.set(sgn * 0.58, 0.76, 2.34);
    tailHousing.rotation.y = sgn * 0.14;
    bodyGroup.add(tailHousing);

    // Iconic CSL glowing light blades
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.024, 0.04), tailLightMat);
    blade1.position.set(sgn * 0.58, 0.78, 2.375);
    blade1.rotation.y = sgn * 0.14;
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.04), brakeLightMat);
    blade2.position.set(sgn * 0.56, 0.735, 2.375);
    blade2.rotation.y = sgn * 0.14;
    bodyGroup.add(blade1, blade2);

    // Reverse light sliver
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.018, 0.03), reverseLightMat);
    rev.position.set(sgn * 0.38, 0.74, 2.382);
    bodyGroup.add(rev);

    // Rear amber indicator
    const rInd = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.02, 0.03),
      sgn < 0 ? leftIndicatorMat : rightIndicatorMat
    );
    rInd.position.set(sgn * 0.72, 0.735, 2.358);
    rInd.rotation.y = sgn * 0.18;
    bodyGroup.add(rInd);

    // Vertical rear bumper air reflector
    const refl = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.03), redAccentMat);
    refl.position.set(sgn * 0.82, 0.50, 2.36);
    bodyGroup.add(refl);
  }

  // Rear BMW roundel & plate
  const rearRoundel = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 32), roundelMat);
  rearRoundel.rotation.x = Math.PI / 2;
  rearRoundel.position.set(0, 0.80, 2.37);
  bodyGroup.add(rearRoundel);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.125, 0.018), plateMat);
  rearPlate.position.set(0, 0.55, 2.38);
  bodyGroup.add(rearPlate);

  // Quad titanium exhaust outlets + flame puffs for shift pops
  const exhaustFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff8c2b,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const heatBlueLipMat = new THREE.MeshStandardMaterial({
    color: 0x3b6ea5,
    metalness: 0.94,
    roughness: 0.18,
  });
  for (const ex of [-0.52, -0.36, 0.36, 0.52]) {
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.048, 0.16, 28),
      titaniumExhaustMat
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.set(ex, 0.285, 2.37);
    bodyGroup.add(tip);

    // Heat-blued titanium outer lip ring
    const lipRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.006, 14, 32),
      heatBlueLipMat
    );
    lipRing.position.set(ex, 0.285, 2.448);
    bodyGroup.add(lipRing);

    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.17, 24), darkTrimMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.set(ex, 0.285, 2.368);
    bodyGroup.add(inner);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.36, 8), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(ex, 0.285, 2.55);
    bodyGroup.add(flame);
    exhaustFlames.push(flame);
  }

  // =========================================================================
  // 5. CUSTOMISABLE AERO PARTS (Splitter, Skirts, Diffuser, Spoiler, Mirrors)
  // =========================================================================
  const splitterGroup = new THREE.Group();
  const sideSkirtsGroup = new THREE.Group();
  const diffuserGroup = new THREE.Group();
  const spoilerGroup = new THREE.Group();
  const mirrorsGroup = new THREE.Group();
  bodyGroup.add(splitterGroup, sideSkirtsGroup, diffuserGroup, spoilerGroup, mirrorsGroup);

  // =========================================================================
  // 6. FULL DETAILED INTERIOR & LIVE DIGITAL COCKPIT
  // =========================================================================
  const interiorGroup = new THREE.Group();
  bodyGroup.add(interiorGroup);

  // Interior dark tub floor & door cards
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.05, 1.85), alcantaraMat);
  cabinFloor.position.set(0, 0.36, 0.15);
  interiorGroup.add(cabinFloor);

  // Dashboard main cowl (Alcantara + carbon trim strip)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 0.44), alcantaraMat);
  dash.position.set(0, 0.85, -0.44);
  interiorGroup.add(dash);

  const dashCarbonTrim = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.045, 0.03), carbonMat);
  dashCarbonTrim.position.set(0, 0.84, -0.215);
  interiorGroup.add(dashCarbonTrim);

  // Curved BMW iDrive Live Cockpit dual display (live CanvasTexture!)
  const clusterScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.19),
    new THREE.MeshBasicMaterial({ map: clusterRenderer.texture })
  );
  clusterScreen.position.set(-0.20, 0.96, -0.26);
  clusterScreen.rotation.x = -0.14;
  interiorGroup.add(clusterScreen);

  // Center console with gear selector & red start button
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 1.15), leatherMat);
  consoleBox.position.set(0, 0.50, 0.06);
  interiorGroup.add(consoleBox);

  const shifter = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.06), carbonMat);
  shifter.position.set(-0.02, 0.68, -0.05);
  interiorGroup.add(shifter);

  const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.015, 12), redAccentMat);
  startBtn.position.set(0.05, 0.635, -0.14);
  interiorGroup.add(startBtn);

  // Carbon bucket seats with red bolsters & seatbelts
  for (const sx of [-0.36, 0.36]) {
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.46), leatherMat);
    seatBase.position.set(sx, 0.47, 0.24);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.64, 0.10), leatherMat);
    seatBack.position.set(sx, 0.78, 0.48);
    seatBack.rotation.x = -0.22;
    const seatShell = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.60, 0.04), carbonMat);
    seatShell.position.set(sx, 0.78, 0.54);
    seatShell.rotation.x = -0.22;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.58, 0.015), redAccentMat);
    belt.position.set(sx + (sx < 0 ? -0.14 : 0.14), 0.78, 0.42);
    belt.rotation.x = -0.22;
    // Red bolsters
    for (const bs of [-0.19, 0.19]) {
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.12), redAccentMat);
      bolster.position.set(sx + bs, 0.72, 0.44);
      bolster.rotation.x = -0.22;
      interiorGroup.add(bolster);
    }
    interiorGroup.add(seatBase, seatBack, seatShell, belt);
  }

  // Turning M Alcantara Steering Wheel (left-hand drive for Bahrain!)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.36, 0.86, -0.16);
  steeringWheel.rotation.x = -0.32;
  interiorGroup.add(steeringWheel);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 20, 48), alcantaraMat);
  steeringWheel.add(rim);
  // Iconic red 12 o'clock centering marker
  const topMark = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.024, 16, 16, 0.18), redAccentMat);
  topMark.rotation.z = Math.PI / 2 - 0.09;
  steeringWheel.add(topMark);
  // 3 spokes + airbag hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.04, 28), leatherMat);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  const wheelLogo = new THREE.Mesh(new THREE.CircleGeometry(0.026, 28), roundelMat);
  wheelLogo.position.set(0, 0, 0.022);
  steeringWheel.add(wheelLogo);
  for (const ang of [0, Math.PI, -Math.PI / 2]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.02), carbonMat);
    sp.position.set(Math.cos(ang) * 0.09, Math.sin(ang) * 0.09, -0.005);
    sp.rotation.z = ang - Math.PI / 2;
    steeringWheel.add(sp);
  }
  // M1 / M2 red buttons
  for (const bx of [-0.08, 0.08]) {
    const mBtn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.02), redAccentMat);
    mBtn.position.set(bx, 0.06, 0.015);
    steeringWheel.add(mBtn);
  }
  // Paddle shifters
  for (const px of [-0.11, 0.11]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.10, 0.012), carbonMat);
    paddle.position.set(px, 0.02, -0.04);
    steeringWheel.add(paddle);
  }

  // Rear-view mirror
  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.04), glossBlackMat);
  rvMirror.position.set(0, 1.24, -0.40);
  interiorGroup.add(rvMirror);

  // =========================================================================
  // 7. 4 DETAILED WHEEL ASSEMBLIES (Suspension + Steer Pivot + Spin)
  // =========================================================================
  const wheelSpecs = [
    { name: 'fl', x: -0.86, z: -1.42, isFront: true, isLeft: true, width: 0.275 },
    { name: 'fr', x: 0.86, z: -1.42, isFront: true, isLeft: false, width: 0.275 },
    { name: 'rl', x: -0.885, z: 1.42, isFront: false, isLeft: true, width: 0.295 },
    { name: 'rr', x: 0.885, z: 1.42, isFront: false, isLeft: false, width: 0.295 },
  ];

  const suspOffsets: THREE.Group[] = [];
  const spinGroups: THREE.Group[] = [];
  const wheelVisualGroups: THREE.Group[] = [];
  const frontLeftPivot = new THREE.Group();
  const frontRightPivot = new THREE.Group();
  const wheelRadius = 0.345;

  const rebuildWheels = (config: CarConfig) => {
    const rimScale = 0.92 + (config.wheelSize - 19) * 0.065; // 19" -> 21"
    const rimRadius = 0.235 * rimScale;

    wheelVisualGroups.forEach((wg, idx) => {
      while (wg.children.length > 0) {
        const ch = wg.children[0];
        wg.remove(ch);
      }
      const ws = wheelSpecs[idx];
      const outSign = ws.isLeft ? -1 : 1;

      // Tire carcass
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius, wheelRadius, ws.width, 44, 1),
        tireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      tire.receiveShadow = true;
      wg.add(tire);

      // Tire sidewall rounded shoulders
      for (const s of [-1, 1]) {
        const shoulder = new THREE.Mesh(
          new THREE.TorusGeometry(wheelRadius - 0.032, 0.034, 18, 44),
          tireMat
        );
        shoulder.rotation.y = Math.PI / 2;
        shoulder.position.x = s * (ws.width * 0.5 - 0.025);
        wg.add(shoulder);
      }

      // Optional sidewall accent stripe (red motorsport ring or white lettering look)
      if (config.tireSidewall !== 'standard') {
        sidewallAccentMat.color.set(
          config.tireSidewall === 'red_stripe' ? '#d91c2b' : '#e2e8f0'
        );
        const stripe = new THREE.Mesh(
          new THREE.TorusGeometry(rimRadius + 0.032, 0.008, 12, 48),
          sidewallAccentMat
        );
        stripe.rotation.y = Math.PI / 2;
        stripe.position.x = outSign * (ws.width * 0.5 + 0.003);
        wg.add(stripe);
      }

      // Outer rim lip barrel
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(rimRadius, rimRadius, ws.width * 0.96, 44, 1, true),
        wheelMat
      );
      barrel.rotation.z = Math.PI / 2;
      wg.add(barrel);

      const outerLip = new THREE.Mesh(
        new THREE.TorusGeometry(rimRadius, 0.014, 16, 44),
        wheelMat
      );
      outerLip.rotation.y = Math.PI / 2;
      outerLip.position.x = outSign * (ws.width * 0.45);
      wg.add(outerLip);

      // Distinct spoke design
      const spokes = makeWheelSpokes(config.wheelDesign, rimRadius, wheelMat);
      spokes.position.x = outSign * (ws.width * 0.34);
      wg.add(spokes);

      // Center cap with BMW roundel
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.044, 0.02, 28),
        roundelMat
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.x = outSign * (ws.width * 0.38);
      wg.add(cap);

      // Rotating cross-drilled brake disc
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.78, 0.028, 36),
        brakeDiscMat
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.x = outSign * (ws.width * 0.14);
      wg.add(disc);
    });

    // Update calipers on suspension group (non-spinning!)
    suspOffsets.forEach((sg, idx) => {
      const existing = sg.getObjectByName('caliper');
      if (existing) sg.remove(existing);
      const ws = wheelSpecs[idx];
      const outSign = ws.isLeft ? -1 : 1;
      const caliper = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.18, 0.11),
        caliperMat
      );
      caliper.name = 'caliper';
      caliper.position.set(outSign * (ws.width * 0.16), 0.05, ws.isFront ? 0.14 : -0.14);
      sg.add(caliper);
    });
  };

  wheelSpecs.forEach((ws, idx) => {
    const susp = new THREE.Group();
    susp.position.set(ws.x, wheelRadius, ws.z);
    root.add(susp);
    suspOffsets.push(susp);

    const spin = new THREE.Group();
    wheelVisualGroups.push(spin);

    if (idx === 0) {
      frontLeftPivot.add(spin);
      susp.add(frontLeftPivot);
    } else if (idx === 1) {
      frontRightPivot.add(spin);
      susp.add(frontRightPivot);
    } else {
      susp.add(spin);
    }
    spinGroups.push(spin);
  });

  // Ground contact shadow plane under car (soft grounding even when software GL)
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.65, 5.45),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Helper to rebuild body aero parts when garage config changes
  const clearGroup = (g: THREE.Group) => {
    while (g.children.length > 0) {
      const ch = g.children[0];
      g.remove(ch);
      if (ch instanceof THREE.Mesh) ch.geometry.dispose();
    }
  };

  let basePaintRoughness = 0.24;
  let baseGlassOpacity = 0.52;

  const applyConfig = (config: CarConfig) => {
    // 1. Paint & finish
    paintMat.color.set(config.paintColor);
    if (config.paintFinish === 'metallic') {
      paintMat.metalness = 0.78;
      paintMat.roughness = 0.22;
      paintMat.clearcoat = 1.0;
      paintMat.clearcoatRoughness = 0.05;
    } else if (config.paintFinish === 'gloss') {
      paintMat.metalness = 0.12;
      paintMat.roughness = 0.18;
      paintMat.clearcoat = 1.0;
      paintMat.clearcoatRoughness = 0.04;
    } else if (config.paintFinish === 'frozen') {
      paintMat.metalness = 0.65;
      paintMat.roughness = 0.44;
      paintMat.clearcoat = 0.22;
      paintMat.clearcoatRoughness = 0.45;
    } else {
      // matte
      paintMat.metalness = 0.15;
      paintMat.roughness = 0.68;
      paintMat.clearcoat = 0.04;
      paintMat.clearcoatRoughness = 0.8;
    }

    // 2. Carbon hood channels / roof toggles
    hoodPanel.material = paintMat;
    hoodChannels.forEach((ch) => (ch.material = config.carbonHood ? carbonMat : paintMat));
    roofMesh.material = config.carbonRoof ? carbonMat : paintMat;

    // Red CSL accents toggle
    redTrimParts.forEach((m) => (m.visible = config.redAccents));

    // White / Yellow DRL selector
    const yellowDrl = config.drlColor === 'yellow';
    drlMat.color.setHex(yellowDrl ? 0xffe066 : 0xf6faff);
    drlMat.emissive.setHex(yellowDrl ? 0xffc814 : 0xeef6ff);

    basePaintRoughness = paintMat.roughness;
    // Window tint
    baseGlassOpacity = 0.25 + config.windowTint * 0.68;
    glassMat.opacity = baseGlassOpacity;

    // Plate text update
    plateTexture.dispose();
    plateTexture = createBahrainPlateTexture(config.plateText);
    plateMat.map = plateTexture;
    plateMat.needsUpdate = true;

    // Wheel & caliper colors
    wheelMat.color.set(config.wheelColor);
    caliperMat.color.set(config.caliperColor);
    rebuildWheels(config);

    // 3. Front Splitter
    clearGroup(splitterGroup);
    if (config.frontSplitter === 'csl_carbon' || config.frontSplitter === 'track_race') {
      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(1.88, 0.036, 0.26),
        carbonMat
      );
      lip.position.set(0, 0.185, -2.36);
      lip.castShadow = true;
      splitterGroup.add(lip);

      if (config.redAccents) {
        // Outer red winglet stripes matching reference image
        for (const sgn of [-1, 1]) {
          const wingRed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.022), redAccentMat);
          wingRed.position.set(sgn * 0.87, 0.192, -2.475);
          splitterGroup.add(wingRed);
        }
      }

      if (config.frontSplitter === 'track_race') {
        const ext = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.028, 0.34), carbonMat);
        ext.position.set(0, 0.17, -2.44);
        splitterGroup.add(ext);
        for (const sgn of [-1, 1]) {
          // Dive-plane canards
          const canard = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.018, 0.24), carbonMat);
          canard.position.set(sgn * 0.94, 0.36, -2.26);
          canard.rotation.z = sgn * 0.35;
          canard.rotation.y = sgn * -0.25;
          splitterGroup.add(canard);
        }
      }
    } else {
      const stdLip = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.03, 0.14), darkTrimMat);
      stdLip.position.set(0, 0.195, -2.31);
      splitterGroup.add(stdLip);
    }

    // 4. Side Skirts (with crisp horizontal red CSL pinstripe matching reference image!)
    clearGroup(sideSkirtsGroup);
    if (config.sideSkirts === 'carbon_aero') {
      for (const sgn of [-1, 1]) {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 1.98), glossBlackMat);
        skirt.position.set(sgn * 0.92, 0.19, 0);
        sideSkirtsGroup.add(skirt);
        if (config.redAccents) {
          const skirtStripe = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.016, 1.92), redAccentMat);
          skirtStripe.position.set(sgn * 0.978, 0.23, 0);
          sideSkirtsGroup.add(skirtStripe);
        }
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.18), glossBlackMat);
        winglet.position.set(sgn * 0.94, 0.24, 0.90);
        sideSkirtsGroup.add(winglet);
      }
    }

    // 5. Rear Diffuser
    clearGroup(diffuserGroup);
    const diffMat = config.rearDiffuser === 'standard' ? darkTrimMat : carbonMat;
    const diffBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 0.18), diffMat);
    diffBase.position.set(0, 0.27, 2.31);
    diffuserGroup.add(diffBase);
    const finCount = config.rearDiffuser === 'gt_race' ? 9 : config.rearDiffuser === 'carbon_fin' ? 6 : 3;
    for (let i = 0; i < finCount; i++) {
      const fx = ((i / (finCount - 1)) - 0.5) * 0.62;
      const dFin = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, config.rearDiffuser === 'gt_race' ? 0.22 : 0.14, 0.24),
        diffMat
      );
      dFin.position.set(fx, config.rearDiffuser === 'gt_race' ? 0.24 : 0.25, 2.33);
      diffuserGroup.add(dFin);
    }
    // Outer lower aerodynamic strake ribs flanking quad exhaust tunnels
    for (const sx of [-0.74, 0.74]) {
      const strake = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.15, 0.22), diffMat);
      strake.position.set(sx, 0.25, 2.32);
      diffuserGroup.add(strake);
    }

    // 6. Rear Spoiler
    clearGroup(spoilerGroup);
    if (config.rearSpoiler === 'ducktail') {
      const duck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.11, 0.16), paintMat);
      duck.position.set(0, 0.94, 2.28);
      duck.rotation.x = -0.38;
      duck.castShadow = true;
      spoilerGroup.add(duck);
      const lipEdge = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.022, 0.06), carbonMat);
      lipEdge.position.set(0, 0.995, 2.31);
      spoilerGroup.add(lipEdge);
    } else if (config.rearSpoiler === 'csl_lip') {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.055, 0.11), carbonMat);
      lip.position.set(0, 0.92, 2.29);
      lip.rotation.x = -0.25;
      spoilerGroup.add(lip);
    } else if (config.rearSpoiler === 'gt_wing') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.036, 0.30), carbonMat);
      blade.position.set(0, 1.24, 2.28);
      blade.rotation.x = -0.09;
      blade.castShadow = true;
      spoilerGroup.add(blade);
      for (const sgn of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.36, 0.12), glossBlackMat);
        pylon.position.set(sgn * 0.44, 1.07, 2.18);
        pylon.rotation.x = 0.24;
        spoilerGroup.add(pylon);
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.36), carbonMat);
        endplate.position.set(sgn * 0.89, 1.24, 2.28);
        spoilerGroup.add(endplate);
      }
    }

    // 7. Side Mirrors
    clearGroup(mirrorsGroup);
    const mMat = config.mirrorCaps === 'body' ? paintMat : carbonMat;
    for (const sgn of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.07), glossBlackMat);
      stalk.position.set(sgn * 0.84, 0.94, -0.46);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.095, 0.13), mMat);
      cap.position.set(sgn * 0.94, 0.97, -0.45);
      cap.rotation.y = sgn * -0.18;
      cap.castShadow = true;
      mirrorsGroup.add(stalk, cap);
      // Mirror LED amber turn signal sliver
      const sigSliver = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.012, 0.015),
        sgn < 0 ? leftIndicatorMat : rightIndicatorMat
      );
      sigSliver.position.set(sgn * 0.96, 0.97, -0.515);
      sigSliver.rotation.y = sgn * -0.18;
      mirrorsGroup.add(sigSliver);
      if (config.mirrorCaps === 'm_aero') {
        const horn = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.10), mMat);
        horn.position.set(sgn * 0.87, 1.02, -0.44);
        mirrorsGroup.add(horn);
      }
    }

    // Silence unused lint on isSoftwareGl while keeping shader budget respectful
    if (isSoftwareGl) {
      paintMat.envMapIntensity = 1.1;
    }
  };

  applyConfig(initialConfig);

  const updateDamage = (damagePct: number) => {
    const d = Math.min(1, Math.max(0, damagePct / 100));
    hoodGroup.rotation.x = d > 0.2 ? (d - 0.2) * 0.14 : 0;
    hoodGroup.rotation.z = d > 0.35 ? Math.sin(damagePct) * (d - 0.35) * 0.032 : 0;
    chassisMesh.rotation.z = d > 0.55 ? (d - 0.55) * 0.024 : 0;
    // Scratched/dulled paint finish with increasing damage
    paintMat.roughness = Math.min(0.92, basePaintRoughness + d * 0.42);
    // Cracked spiderweb windshield overlay revealed progressively above 30% damage
    windshieldCrack.visible = d > 0.3;
    crackMat.opacity = d > 0.3 ? Math.min(0.92, (d - 0.3) * 1.45) : 0;
    glassMat.opacity = Math.min(0.92, baseGlassOpacity + (d > 0.6 ? (d - 0.6) * 0.45 : 0));
    // Wheel camber bend past 70% damage
    const camber = d > 0.7 ? (d - 0.7) * 0.26 : 0;
    suspOffsets[0].rotation.z = camber;
    suspOffsets[1].rotation.z = -camber;
    // Flickering damaged headlights past 45% damage
    if (d > 0.45) {
      const flicker = Math.sin(performance.now() * 0.04) > 0.15 ? 0.45 : 0.08;
      headlightMat.emissiveIntensity = Math.min(headlightMat.emissiveIntensity, flicker);
    }
  };

  const updateBrakeGlow = (brakeTempC: number) => {
    const glow = Math.max(0, Math.min(1, (brakeTempC - 260) / 480));
    brakeDiscMat.emissiveIntensity = glow * glow * 3.4;
  };

  const dispose = () => {
    clusterRenderer.dispose();
    plateTexture.dispose();
    badgeTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    bodyGroup,
    steeringWheel,
    clusterRenderer,
    wheels: {
      frontLeftPivot,
      frontRightPivot,
      frontLeftSpin: spinGroups[0],
      frontRightSpin: spinGroups[1],
      rearLeftSpin: spinGroups[2],
      rearRightSpin: spinGroups[3],
      suspOffsets: [suspOffsets[0], suspOffsets[1], suspOffsets[2], suspOffsets[3]],
    },
    headlightSpots,
    headlightMat,
    drlMat,
    brakeLightMat,
    tailLightMat,
    reverseLightMat,
    leftIndicatorMat,
    rightIndicatorMat,
    exhaustFlames,
    hoodGroup,
    applyConfig,
    updateDamage,
    updateBrakeGlow,
    dispose,
  };
}
