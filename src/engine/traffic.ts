import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  HIGHWAY_LOOP_LENGTH,
  LANE_WIDTH,
  getLaneOffsetX,
  roadCenterX,
  roadHeightY,
  roadTangentDXDZ,
  wrapRoadZ,
} from './physics';
import { createBahrainPlateTexture } from './textures';

export type TrafficKind = 'sedan' | 'suv' | 'coupe' | 'taxi' | 'pickup' | 'van' | 'truck' | 'bus' | 'police';

interface VehicleArchetype {
  name: string;
  kind: TrafficKind;
  length: number;
  width: number;
  bodyH: number;
  cabinH: number;
  cabinL: number;
  wheelR: number;
  speedBonus: number;
  fastLane: boolean;
  colors: number[];
  hasSpoiler?: boolean;
}

const ARCHETYPES: VehicleArchetype[] = [
  { name: 'Toyota Land Cruiser', kind: 'suv', length: 5.05, width: 2.04, bodyH: 0.96, cabinH: 0.78, cabinL: 3.15, wheelR: 0.40, speedBonus: 18, fastLane: true, colors: [0xf4f5f7, 0x16191e, 0x5c636c, 0x6e6559] },
  { name: 'Toyota Prado', kind: 'suv', length: 4.82, width: 1.92, bodyH: 0.92, cabinH: 0.74, cabinL: 2.9, wheelR: 0.38, speedBonus: 10, fastLane: false, colors: [0xf2f4f7, 0xc7ccd4, 0x20242c, 0x4b5563] },
  { name: 'Nissan Patrol', kind: 'suv', length: 5.16, width: 2.06, bodyH: 0.98, cabinH: 0.80, cabinL: 3.25, wheelR: 0.41, speedBonus: 22, fastLane: true, colors: [0xf5f6f8, 0x121418, 0x3b4958, 0x7a7064] },
  { name: 'Lexus LX', kind: 'suv', length: 5.10, width: 2.02, bodyH: 0.96, cabinH: 0.76, cabinL: 3.05, wheelR: 0.40, speedBonus: 16, fastLane: true, colors: [0xf4f5f7, 0x1b1e24, 0x4d5159, 0x2a3b4c] },
  { name: 'Range Rover', kind: 'suv', length: 5.02, width: 2.04, bodyH: 0.90, cabinH: 0.74, cabinL: 3.0, wheelR: 0.40, speedBonus: 16, fastLane: true, colors: [0xf0f2f5, 0x171a20, 0x344c42, 0x5c4f44] },
  { name: 'Kia Sportage', kind: 'suv', length: 4.55, width: 1.88, bodyH: 0.78, cabinH: 0.64, cabinL: 2.55, wheelR: 0.35, speedBonus: 2, fastLane: false, colors: [0x26486e, 0x991f28, 0xe8ebf0, 0x4c545e] },
  { name: 'Toyota Camry', kind: 'sedan', length: 4.86, width: 1.86, bodyH: 0.68, cabinH: 0.56, cabinL: 2.28, wheelR: 0.33, speedBonus: 6, fastLane: false, colors: [0xf4f5f7, 0xbec5ce, 0x1c2028, 0x2e4560] },
  { name: 'Toyota Corolla', kind: 'sedan', length: 4.62, width: 1.80, bodyH: 0.66, cabinH: 0.55, cabinL: 2.15, wheelR: 0.32, speedBonus: -4, fastLane: false, colors: [0xf2f4f7, 0xcad0d8, 0x5e6670, 0x2b3e54] },
  { name: 'Nissan Altima', kind: 'sedan', length: 4.88, width: 1.86, bodyH: 0.68, cabinH: 0.55, cabinL: 2.26, wheelR: 0.33, speedBonus: 6, fastLane: false, colors: [0x8c242c, 0xf2f4f7, 0x232830, 0x707884] },
  { name: 'Nissan Sunny', kind: 'sedan', length: 4.46, width: 1.74, bodyH: 0.66, cabinH: 0.56, cabinL: 2.08, wheelR: 0.31, speedBonus: -10, fastLane: false, colors: [0xf2f4f7, 0xd1d6dc, 0x555c66, 0x3b4d63] },
  { name: 'Lexus ES', kind: 'sedan', length: 4.96, width: 1.88, bodyH: 0.67, cabinH: 0.54, cabinL: 2.34, wheelR: 0.34, speedBonus: 12, fastLane: true, colors: [0x1c2028, 0xc7cdd6, 0xf2f4f7, 0x454c54] },
  { name: 'Mercedes E-Class', kind: 'sedan', length: 4.94, width: 1.89, bodyH: 0.68, cabinH: 0.55, cabinL: 2.32, wheelR: 0.34, speedBonus: 14, fastLane: true, colors: [0x1b1e24, 0xd0d5dc, 0x28384e, 0xf0f2f5] },
  { name: 'Mercedes S-Class', kind: 'sedan', length: 5.18, width: 1.94, bodyH: 0.70, cabinH: 0.56, cabinL: 2.52, wheelR: 0.35, speedBonus: 16, fastLane: true, colors: [0x12151a, 0x263242, 0xd2d6dc, 0xf4f5f7] },
  { name: 'BMW 3 Series', kind: 'sedan', length: 4.72, width: 1.86, bodyH: 0.66, cabinH: 0.53, cabinL: 2.22, wheelR: 0.33, speedBonus: 14, fastLane: true, colors: [0x1d4d8f, 0xf2f4f7, 0x1b1f26, 0x626a74] },
  { name: 'BMW 5 Series', kind: 'sedan', length: 4.98, width: 1.90, bodyH: 0.68, cabinH: 0.55, cabinL: 2.36, wheelR: 0.34, speedBonus: 16, fastLane: true, colors: [0x1a1e24, 0x4a525c, 0x1d3e66, 0xeef1f5] },
  { name: 'BMW M5', kind: 'sedan', length: 4.98, width: 1.94, bodyH: 0.66, cabinH: 0.53, cabinL: 2.32, wheelR: 0.35, speedBonus: 28, fastLane: true, hasSpoiler: true, colors: [0x0f4c3a, 0x19479c, 0x565d68, 0xa81e24] },
  { name: 'Hyundai Sonata', kind: 'sedan', length: 4.88, width: 1.86, bodyH: 0.66, cabinH: 0.54, cabinL: 2.28, wheelR: 0.33, speedBonus: 4, fastLane: false, colors: [0xdfe3e8, 0x3f4752, 0x243b55, 0x7c2930] },
  { name: 'Honda Accord', kind: 'sedan', length: 4.88, width: 1.86, bodyH: 0.66, cabinH: 0.54, cabinL: 2.26, wheelR: 0.33, speedBonus: 6, fastLane: false, colors: [0xf2f4f7, 0x22272e, 0x6b7280, 0x1e40af] },
  { name: 'BMW M4', kind: 'coupe', length: 4.78, width: 1.92, bodyH: 0.60, cabinH: 0.48, cabinL: 2.02, wheelR: 0.34, speedBonus: 32, fastLane: true, hasSpoiler: true, colors: [0x0f4c3a, 0xd4a428, 0x4f5660, 0xa81e24] },
  { name: 'Porsche 911', kind: 'coupe', length: 4.54, width: 1.90, bodyH: 0.56, cabinH: 0.46, cabinL: 1.92, wheelR: 0.34, speedBonus: 36, fastLane: true, hasSpoiler: true, colors: [0xe6e8eb, 0x1d4d8f, 0xd92626, 0x22262e, 0xd9aa26] },
  { name: 'Ford Mustang', kind: 'coupe', length: 4.78, width: 1.92, bodyH: 0.62, cabinH: 0.48, cabinL: 1.98, wheelR: 0.34, speedBonus: 26, fastLane: true, hasSpoiler: true, colors: [0xc41e26, 0x1d4ed8, 0xf2f4f7, 0x1c1f24, 0xd97706] },
  { name: 'Chevrolet Camaro', kind: 'coupe', length: 4.78, width: 1.92, bodyH: 0.62, cabinH: 0.47, cabinL: 1.96, wheelR: 0.34, speedBonus: 25, fastLane: true, hasSpoiler: true, colors: [0xeab308, 0xb91c1c, 0x1e2228, 0x1e40af] },
  { name: 'Bahrain Taxi', kind: 'taxi', length: 4.68, width: 1.82, bodyH: 0.68, cabinH: 0.56, cabinL: 2.18, wheelR: 0.33, speedBonus: 0, fastLane: false, colors: [0xf4f5f7] },
  { name: 'Pickup Truck', kind: 'pickup', length: 5.28, width: 1.98, bodyH: 0.84, cabinH: 0.72, cabinL: 1.95, wheelR: 0.39, speedBonus: -2, fastLane: false, colors: [0xf2f4f7, 0x1b1f26, 0x5c646e, 0x7a1f24] },
  { name: 'Delivery Van', kind: 'van', length: 5.20, width: 2.02, bodyH: 1.92, cabinH: 0, cabinL: 0, wheelR: 0.36, speedBonus: -14, fastLane: false, colors: [0xf2f4f7, 0xd6dbe0, 0x26486e] },
  { name: 'Public Bus', kind: 'bus', length: 9.8, width: 2.48, bodyH: 2.45, cabinH: 0, cabinL: 0, wheelR: 0.48, speedBonus: -22, fastLane: false, colors: [0xeef1f5] },
  { name: 'Cargo Truck', kind: 'truck', length: 6.9, width: 2.35, bodyH: 0.95, cabinH: 1.85, cabinL: 1.9, wheelR: 0.44, speedBonus: -20, fastLane: false, colors: [0xe6e8eb, 0x3b4958, 0xd6d9de] },
  { name: 'Bahrain Traffic Police', kind: 'police', length: 4.96, width: 1.96, bodyH: 0.86, cabinH: 0.68, cabinL: 2.8, wheelR: 0.37, speedBonus: 18, fastLane: true, colors: [0xf4f6f9] },
];

type PartBucket =
  | 'paint'
  | 'glass'
  | 'trim'
  | 'shadow'
  | 'plate'
  | 'headlight'
  | 'brake'
  | 'indicator'
  | 'taxi'
  | 'busRed'
  | 'cargo'
  | 'policeNavy'
  | 'policeRed'
  | 'policeBlue';

interface PartDef {
  bucket: PartBucket;
  px: number;
  py: number;
  pz: number;
  sx: number;
  sy: number;
  sz: number;
  rx?: number;
  isDetail?: boolean;
}

interface TrafficCar {
  arch: VehicleArchetype;
  colorHex: number;
  parts: PartDef[];
  kind: TrafficKind;
  lane: number; // 0..3 heading -Z, 4..7 heading +Z
  targetLane: number;
  currentOffsetX: number;
  z: number;
  speed: number;
  baseSpeed: number;
  length: number;
  width: number;
  dir: number; // -1 for westbound (-Z), +1 for eastbound (+Z)
  laneChangeTimer: number;
  signalDir: number; // -1 left, +1 right, 0 none
  wheelSpin: number;
  busStopWait: number;
}

export interface TrafficSystemHandle {
  group: THREE.Group;
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeedMs: number,
    density: number,
    isNight: boolean,
    elapsed?: number,
    getCurvatureSlowdown?: (z: number) => number
  ) => {
    collided: boolean;
    impactIntensity: number;
    pushX: number;
    pushZ: number;
    nearestTrafficDist: number;
    policeNearby: boolean;
  };
  dispose: () => void;
}

const JUNCTION_ZS = [-920, -1980, -2850];
const BUS_STOP_ZS = [-560, -1380, -2340, -3180];

// Pre-allocated math helpers (zero GC in render loop)
const _parentMat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _worldMat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

const _colHeadlightDay = new THREE.Color(0xd9d2b8);
const _colHeadlightNight = new THREE.Color(0xfff6d1);
const _colBrakeOff = new THREE.Color(0x701016);
const _colBrakeNight = new THREE.Color(0xc41820);
const _colBrakeOn = new THREE.Color(0xff1e26);
const _colIndOff = new THREE.Color(0x3a260a);
const _colIndOn = new THREE.Color(0xffaa00);

function describeVehicleParts(arch: VehicleArchetype): PartDef[] {
  const { length, width, bodyH, cabinH, cabinL, wheelR, kind } = arch;
  const parts: PartDef[] = [];

  // Grounded contact shadow quad
  parts.push({ bucket: 'shadow', px: 0, py: 0.03, pz: 0, sx: width * 1.18, sy: length * 1.08, sz: 1, rx: -Math.PI / 2 });

  // Lower body chassis
  parts.push({ bucket: 'paint', px: 0, py: wheelR + bodyH * 0.5, pz: 0, sx: width, sy: bodyH, sz: length });

  if (kind === 'sedan' || kind === 'suv' || kind === 'coupe' || kind === 'taxi' || kind === 'police') {
    const cabZ = kind === 'suv' || kind === 'police' ? 0.3 : kind === 'coupe' ? 0.24 : 0.16;
    parts.push({ bucket: 'glass', px: 0, py: wheelR + bodyH + cabinH * 0.45, pz: cabZ, sx: width * 0.85, sy: cabinH, sz: cabinL });
    parts.push({ bucket: 'paint', px: 0, py: wheelR + bodyH + cabinH * 0.92, pz: cabZ, sx: width * 0.81, sy: 0.08, sz: cabinL * 0.88 });

    if (kind === 'taxi') {
      parts.push({ bucket: 'taxi', px: 0, py: wheelR + bodyH * 0.55, pz: 0, sx: width + 0.03, sy: 0.14, sz: length * 0.96 });
      parts.push({ bucket: 'taxi', px: 0, py: wheelR + bodyH + cabinH + 0.12, pz: 0.1, sx: 0.58, sy: 0.18, sz: 0.22 });
    } else if (kind === 'police') {
      parts.push({ bucket: 'policeNavy', px: 0, py: wheelR + bodyH * 0.55, pz: 0, sx: width + 0.03, sy: 0.22, sz: length * 0.97 });
      parts.push({ bucket: 'policeRed', px: -0.26, py: wheelR + bodyH + cabinH + 0.1, pz: 0.1, sx: 0.46, sy: 0.15, sz: 0.24 });
      parts.push({ bucket: 'policeBlue', px: 0.26, py: wheelR + bodyH + cabinH + 0.1, pz: 0.1, sx: 0.46, sy: 0.15, sz: 0.24 });
    }

    if (arch.hasSpoiler) {
      parts.push({ bucket: 'trim', px: 0, py: wheelR + bodyH + 0.16, pz: length * 0.46, sx: width * 0.78, sy: 0.05, sz: 0.22, isDetail: true });
    }
    if (kind === 'suv') {
      for (const sgn of [-1, 1]) {
        parts.push({ bucket: 'trim', px: sgn * (width * 0.34), py: wheelR + bodyH + cabinH + 0.05, pz: cabZ, sx: 0.06, sy: 0.06, sz: cabinL * 0.78, isDetail: true });
      }
    }
  } else if (kind === 'pickup') {
    parts.push({ bucket: 'paint', px: 0, py: wheelR + bodyH + cabinH * 0.45, pz: -0.58, sx: width * 0.92, sy: cabinH, sz: cabinL });
    parts.push({ bucket: 'glass', px: 0, py: wheelR + bodyH + cabinH * 0.56, pz: -0.58, sx: width * 0.94, sy: cabinH * 0.58, sz: cabinL * 0.8 });
    parts.push({ bucket: 'trim', px: 0, py: wheelR + bodyH - 0.02, pz: length * 0.26, sx: width * 0.84, sy: 0.18, sz: length * 0.38 });
  } else if (kind === 'van') {
    parts.push({ bucket: 'glass', px: 0, py: wheelR + bodyH * 0.72, pz: -length * 0.28, sx: width + 0.02, sy: 0.62, sz: length * 0.35 });
  } else if (kind === 'truck') {
    parts.push({ bucket: 'paint', px: 0, py: wheelR + bodyH + cabinH * 0.3, pz: -length * 0.32, sx: width * 0.92, sy: cabinH * 0.72, sz: 1.85 });
    parts.push({ bucket: 'cargo', px: 0, py: wheelR + bodyH + 0.92, pz: 0.9, sx: width * 0.96, sy: 2.2, sz: 4.7 });
    parts.push({ bucket: 'glass', px: 0, py: wheelR + bodyH + 0.76, pz: -length * 0.45, sx: width * 0.86, sy: 0.62, sz: 0.12 });
  } else {
    parts.push({ bucket: 'busRed', px: 0, py: wheelR + 0.8, pz: 0, sx: width + 0.04, sy: 0.36, sz: length + 0.04 });
    parts.push({ bucket: 'glass', px: 0, py: wheelR + 1.68, pz: 0, sx: width + 0.03, sy: 0.92, sz: length * 0.92 });
  }

  // Side mirrors (LOD detail)
  if (kind !== 'bus') {
    for (const sgn of [-1, 1]) {
      parts.push({
        bucket: 'paint',
        px: sgn * (width * 0.54),
        py: wheelR + Math.min(bodyH + 0.12, 1.05),
        pz: -length * 0.14,
        sx: 0.16,
        sy: 0.1,
        sz: 0.12,
        isDetail: true,
      });
    }
  }

  // Headlights, Taillights & Turn Indicators
  for (const sgn of [-1, 1]) {
    parts.push({ bucket: 'headlight', px: sgn * (width * 0.34), py: wheelR + Math.min(bodyH * 0.62, 0.6), pz: -length * 0.5 - 0.01, sx: 0.38, sy: 0.15, sz: 0.08 });
    parts.push({ bucket: 'brake', px: sgn * (width * 0.34), py: wheelR + Math.min(bodyH * 0.66, 0.66), pz: length * 0.5 + 0.01, sx: 0.42, sy: 0.15, sz: 0.08 });
    parts.push({ bucket: 'indicator', px: sgn * (width * 0.45), py: wheelR + Math.min(bodyH * 0.58, 0.56), pz: -length * 0.5 - 0.01, sx: 0.14, sy: 0.09, sz: 0.08, isDetail: true });
    parts.push({ bucket: 'indicator', px: sgn * (width * 0.45), py: wheelR + Math.min(bodyH * 0.62, 0.62), pz: length * 0.5 + 0.01, sx: 0.14, sy: 0.09, sz: 0.08, isDetail: true });
  }

  // Grille & Bahrain rear plate
  parts.push({ bucket: 'trim', px: 0, py: wheelR + 0.36, pz: -length * 0.5 - 0.02, sx: width * 0.48, sy: 0.24, sz: 0.06, isDetail: true });
  parts.push({ bucket: 'plate', px: 0, py: wheelR + 0.32, pz: length * 0.5 + 0.025, sx: 0.48, sy: 0.13, sz: 1, isDetail: true });

  return parts;
}

/**
 * Fully GPU-instanced Bahrain AI traffic system.
 * Renders all 90 high-poly rounded vehicles (26 archetypes: Land Cruisers, Patrols,
 * BMWs, Porsches, taxis, buses, trucks, police) in ~18 InstancedMesh draw calls
 * instead of 2,200+ individual Mesh draw calls.
 */
export function createTrafficSystem(scene: THREE.Scene): TrafficSystemHandle {
  const group = new THREE.Group();
  scene.add(group);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const plateTex = createBahrainPlateTexture('BH 48120');

  // Shared high-poly rounded geometries
  const unitBoxGeo = trackGeo(new RoundedBoxGeometry(1, 1, 1, 3, 0.14));
  const unitPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const unitTireGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 0.25, 24));
  unitTireGeo.rotateZ(Math.PI / 2);
  const unitHubGeo = trackGeo(new THREE.CylinderGeometry(0.58, 0.58, 0.265, 16));
  unitHubGeo.rotateZ(Math.PI / 2);

  // Shared PBR materials
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.52,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
    })
  );
  const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0b121b, roughness: 0.1, metalness: 0.45 }));
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 }));
  const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xaab2bd, roughness: 0.3, metalness: 0.85 }));
  const plateMat = trackMat(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 }));
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.65 }));
  const shadowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false }));
  const taxiOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.3 }));
  const busRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xce1126, roughness: 0.38 }));
  const cargoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.55 }));
  const policeNavyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f2744, roughness: 0.32, metalness: 0.42 }));
  const policeRedLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff1e2a }));
  const policeBlueLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1e88ff }));
  const headlightInstMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const brakeInstMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const indicatorInstMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));

  // Build 90 traffic car agents & count exact capacities for every instanced bucket
  const totalCars = 90;
  const cars: TrafficCar[] = [];
  const counts: Record<PartBucket, number> = {
    paint: 0, glass: 0, trim: 0, shadow: 0, plate: 0,
    headlight: 0, brake: 0, indicator: 0, taxi: 0,
    busRed: 0, cargo: 0, policeNavy: 0, policeRed: 0, policeBlue: 0,
  };

  for (let i = 0; i < totalCars; i++) {
    const arch = ARCHETYPES[i % ARCHETYPES.length];
    const colorHex = arch.colors[i % arch.colors.length];
    const parts = describeVehicleParts(arch);
    for (const p of parts) counts[p.bucket]++;

    const dir = i % 2 === 0 ? -1 : 1;
    const sideBase = dir < 0 ? 0 : 4;
    const laneInSide = arch.fastLane ? (i % 2) : (arch.kind === 'bus' || arch.kind === 'truck' ? 3 : 1 + (i % 3));
    const lane = sideBase + laneInSide;
    const baseSpeedKmh = Math.max(58, 96 + (3 - laneInSide) * 12 + arch.speedBonus + (Math.random() - 0.5) * 16);
    const z = -((i / totalCars) * HIGHWAY_LOOP_LENGTH) - 35;

    cars.push({
      arch,
      colorHex,
      parts,
      kind: arch.kind,
      lane,
      targetLane: lane,
      currentOffsetX: getLaneOffsetX(lane),
      z,
      speed: baseSpeedKmh / 3.6,
      baseSpeed: baseSpeedKmh / 3.6,
      length: arch.length,
      width: arch.width,
      dir,
      laneChangeTimer: 3 + Math.random() * 10,
      signalDir: 0,
      wheelSpin: 0,
      busStopWait: 0,
    });
  }

  const makeInst = (geo: THREE.BufferGeometry, mat: THREE.Material, cap: number) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, cap));
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    return m;
  };

  const inst: Record<PartBucket, THREE.InstancedMesh> = {
    paint: makeInst(unitBoxGeo, paintMat, counts.paint),
    glass: makeInst(unitBoxGeo, glassMat, counts.glass),
    trim: makeInst(unitBoxGeo, trimMat, counts.trim),
    shadow: makeInst(unitPlaneGeo, shadowMat, counts.shadow),
    plate: makeInst(unitPlaneGeo, plateMat, counts.plate),
    headlight: makeInst(unitBoxGeo, headlightInstMat, counts.headlight),
    brake: makeInst(unitBoxGeo, brakeInstMat, counts.brake),
    indicator: makeInst(unitBoxGeo, indicatorInstMat, counts.indicator),
    taxi: makeInst(unitBoxGeo, taxiOrangeMat, counts.taxi),
    busRed: makeInst(unitBoxGeo, busRedMat, counts.busRed),
    cargo: makeInst(unitBoxGeo, cargoMat, counts.cargo),
    policeNavy: makeInst(unitBoxGeo, policeNavyMat, counts.policeNavy),
    policeRed: makeInst(unitBoxGeo, policeRedLightMat, counts.policeRed),
    policeBlue: makeInst(unitBoxGeo, policeBlueLightMat, counts.policeBlue),
  };
  inst.paint.receiveShadow = true;

  const tireInst = makeInst(unitTireGeo, tireMat, totalCars * 4);
  const hubInst = makeInst(unitHubGeo, rimMat, totalCars * 4);

  const cursors: Record<PartBucket, number> = {
    paint: 0, glass: 0, trim: 0, shadow: 0, plate: 0,
    headlight: 0, brake: 0, indicator: 0, taxi: 0,
    busRed: 0, cargo: 0, policeNavy: 0, policeRed: 0, policeBlue: 0,
  };

  const update = (
    dt: number,
    playerX: number,
    playerZ: number,
    _playerSpeedMs: number,
    density: number,
    isNight: boolean,
    elapsed = 0,
    getCurvatureSlowdown?: (z: number) => number
  ) => {
    let collided = false;
    let impactIntensity = 0;
    let pushX = 0;
    let pushZ = 0;
    let nearestTrafficDist = 999;
    let policeNearby = false;

    const activeCount = Math.max(0, Math.min(cars.length, Math.round(cars.length * Math.max(0, Math.min(1, density)))));
    const sigCycle = elapsed % 20.5;
    const isRedLight = sigCycle < 8;
    const blink = Math.floor(elapsed * 3.2) % 2 === 0;
    const policeToggle = Math.floor(elapsed * 7.5) % 2 === 0;
    policeRedLightMat.color.setHex(policeToggle ? 0xff1e2a : 0x38080c);
    policeBlueLightMat.color.setHex(policeToggle ? 0x081a38 : 0x1e88ff);

    // Reset instanced cursors for this frame
    (Object.keys(cursors) as PartBucket[]).forEach((k) => { cursors[k] = 0; });
    let wheelCursor = 0;

    for (let i = 0; i < activeCount; i++) {
      const car = cars[i];
      let desiredSpeed = car.baseSpeed;
      let braking = false;

      // Area congestion & spline curvature speed modulation
      const wz = Math.abs(car.z);
      if (wz > 650 && wz < 1750) desiredSpeed *= 0.86;
      if (getCurvatureSlowdown) desiredSpeed *= getCurvatureSlowdown(car.z);

      // Stop smoothly for red lights at Bahrain junctions in outer lanes
      const laneInSide = car.lane % 4;
      if (isRedLight && laneInSide >= 2) {
        for (const jz of JUNCTION_ZS) {
          const dzLight = (jz - car.z) * car.dir;
          if (dzLight > 4 && dzLight < 42) {
            desiredSpeed = dzLight < 14 ? 0 : Math.min(desiredSpeed, (dzLight - 10) * 0.45);
            braking = true;
          }
        }
      }

      // Public buses briefly stop at Bahrain bus stop shelters
      if (car.kind === 'bus') {
        if (car.busStopWait > 0) {
          car.busStopWait -= dt;
          desiredSpeed = 0;
          braking = true;
        } else if (Math.abs(car.speed) > 2) {
          for (const bz of BUS_STOP_ZS) {
            const dzStop = (bz - car.z) * car.dir;
            if (dzStop > 0 && dzStop < 8 && Math.random() < dt * 0.6) {
              car.busStopWait = 2.8;
              braking = true;
            }
          }
        }
      }

      // Following distance & braking for vehicle ahead in same lane
      for (let j = 0; j < activeCount; j++) {
        if (i === j) continue;
        const other = cars[j];
        if (other.lane !== car.lane && Math.abs(other.currentOffsetX - car.currentOffsetX) > 2.2) continue;
        const dz = (other.z - car.z) * car.dir;
        const gap = dz - (car.length + other.length) * 0.5;
        if (gap > -1 && gap < 28) {
          if (gap < 9) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, other.speed * 0.4));
            braking = true;
          } else {
            desiredSpeed = Math.min(desiredSpeed, other.speed);
            if (other.speed < car.speed - 2) braking = true;
          }
        }
      }

      // React smoothly to player BMW M4 CSL ahead
      const pRelX = playerX - roadCenterX(car.z);
      const pDz = (playerZ - car.z) * car.dir;
      if (Math.abs(pRelX - car.currentOffsetX) < LANE_WIDTH * 0.65 && pDz > 0 && pDz < 28) {
        desiredSpeed = Math.min(desiredSpeed, 4);
        braking = true;
      }

      // Overtaking & smart lane changing with blinking amber turn indicators
      if (car.kind !== 'bus' && car.kind !== 'truck') {
        car.laneChangeTimer -= dt;
        if (car.laneChangeTimer <= 0 && desiredSpeed > 6) {
          car.laneChangeTimer = 4 + Math.random() * 10;
          const baseSide = car.dir < 0 ? 0 : 4;
          const candidate = baseSide + Math.floor(Math.random() * 4);
          if (candidate !== car.targetLane) {
            const candidateOffset = getLaneOffsetX(candidate);
            let blocked = Math.abs(pRelX - candidateOffset) < 3.4 && Math.abs(playerZ - car.z) < 22;
            if (!blocked) {
              for (let j = 0; j < activeCount; j++) {
                if (i === j) continue;
                if (
                  (cars[j].lane === candidate || cars[j].targetLane === candidate) &&
                  Math.abs(cars[j].z - car.z) < (cars[j].length + car.length) * 0.5 + 10
                ) {
                  blocked = true;
                  break;
                }
              }
            }
            if (!blocked) {
              car.signalDir = candidate > car.targetLane ? 1 : -1;
              car.targetLane = candidate;
            }
          }
        }
      }

      const targetOffX = getLaneOffsetX(car.targetLane);
      const dxLane = targetOffX - car.currentOffsetX;
      car.currentOffsetX += dxLane * Math.min(1, dt * 2.1);
      if (Math.abs(dxLane) < 0.25) {
        car.lane = car.targetLane;
        car.signalDir = 0;
      }

      const rate = braking ? 7.2 : 2.6;
      car.speed += (desiredSpeed - car.speed) * Math.min(1, dt * rate);
      car.z = wrapRoadZ(car.z + car.dir * car.speed * dt);

      const wx = roadCenterX(car.z) + car.currentOffsetX;
      const wy = roadHeightY(car.z);
      const steerYaw = Math.max(-0.12, Math.min(0.12, dxLane * 0.035 * car.dir));
      const yaw = Math.atan(roadTangentDXDZ(car.z)) + (car.dir > 0 ? Math.PI : 0) + steerYaw;

      let distZ = Math.abs(car.z - playerZ);
      if (distZ > HIGHWAY_LOOP_LENGTH * 0.5) distZ = HIGHWAY_LOOP_LENGTH - distZ;
      const isNear = distZ < 165;
      if (isNear) car.wheelSpin -= car.speed * dt * 2.8;

      // Compose car world transform matrix
      _pos.set(wx, wy, car.z);
      _euler.set(0, yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _parentMat.compose(_pos, _quat, _scale);

      // Write all instanced vehicle parts
      _color.setHex(car.colorHex);
      const hlCol = isNight ? _colHeadlightNight : _colHeadlightDay;
      const brCol = braking ? _colBrakeOn : isNight ? _colBrakeNight : _colBrakeOff;
      const indCol = car.signalDir !== 0 && blink ? _colIndOn : _colIndOff;

      for (let pIdx = 0; pIdx < car.parts.length; pIdx++) {
        const p = car.parts[pIdx];
        if (p.isDetail && !isNear) continue;

        _pos.set(p.px, p.py, p.pz);
        _euler.set(p.rx ?? 0, 0, 0);
        _quat.setFromEuler(_euler);
        _scale.set(p.sx, p.sy, p.sz);
        _localMat.compose(_pos, _quat, _scale);
        _worldMat.multiplyMatrices(_parentMat, _localMat);

        const target = inst[p.bucket];
        const ci = cursors[p.bucket]++;
        target.setMatrixAt(ci, _worldMat);

        if (p.bucket === 'paint') target.setColorAt(ci, _color);
        else if (p.bucket === 'headlight') target.setColorAt(ci, hlCol);
        else if (p.bucket === 'brake') target.setColorAt(ci, brCol);
        else if (p.bucket === 'indicator') target.setColorAt(ci, indCol);
      }

      // 4 rotating wheels + alloy hubs
      const wzOff = car.length * 0.31;
      const wr = car.arch.wheelR;
      const wOffs: [number, number][] = [
        [-car.width * 0.46, -wzOff],
        [car.width * 0.46, -wzOff],
        [-car.width * 0.46, wzOff],
        [car.width * 0.46, wzOff],
      ];
      _euler.set(car.wheelSpin, 0, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, wr, wr);
      for (let w = 0; w < 4; w++) {
        _pos.set(wOffs[w][0], wr, wOffs[w][1]);
        _localMat.compose(_pos, _quat, _scale);
        _worldMat.multiplyMatrices(_parentMat, _localMat);
        tireInst.setMatrixAt(wheelCursor, _worldMat);
        hubInst.setMatrixAt(wheelCursor, _worldMat);
        wheelCursor++;
      }

      // Collision check against player BMW M4 CSL + proximity sensors
      if (isNear) {
        const dx = playerX - wx;
        const dz = playerZ - car.z;
        const dPlayer = Math.hypot(dx, dz);
        if (dPlayer < nearestTrafficDist) nearestTrafficDist = dPlayer;
        if (car.kind === 'police' && dPlayer < 65) policeNearby = true;

        const minDistX = (car.width + 1.88) * 0.48;
        const minDistZ = (car.length + 4.65) * 0.48;
        if (Math.abs(dx) < minDistX && Math.abs(dz) < minDistZ) {
          collided = true;
          impactIntensity = Math.min(1, 0.35 + Math.abs(car.speed) * 0.02);
          const nx = dx === 0 ? 1 : Math.sign(dx);
          const overlapX = minDistX - Math.abs(dx);
          const overlapZ = minDistZ - Math.abs(dz);
          if (overlapX < overlapZ) pushX = nx * overlapX * 1.15;
          else pushZ = (dz === 0 ? 1 : Math.sign(dz)) * overlapZ * 1.1;
        }
      }
    }

    // Commit counts & dirty flags on all instanced meshes
    (Object.keys(inst) as PartBucket[]).forEach((k) => {
      const m = inst[k];
      m.count = cursors[k];
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
    tireInst.count = wheelCursor;
    hubInst.count = wheelCursor;
    tireInst.instanceMatrix.needsUpdate = true;
    hubInst.instanceMatrix.needsUpdate = true;

    return { collided, impactIntensity, pushX, pushZ, nearestTrafficDist, policeNearby };
  };

  const dispose = () => {
    plateTex.dispose();
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    scene.remove(group);
  };

  return { group, update, dispose };
}
