import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  HIGHWAY_LOOP_LENGTH,
  OUTER_BARRIER_OFFSET,
  roadCenterX,
  roadHeightY,
  roadTangentDXDZ,
} from './physics';

export interface KitbashPlacement {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  hasHelipad?: boolean;
}

export interface KitbashHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Modular architectural & roadside kitbashing builder.
 * Assembles hundreds of multi-part Gulf city details from reusable primitives
 * using InstancedMesh so draw calls stay minimal:
 * - Rooftops: HVAC chillers + ducts, water tanks, satellite dishes, comms masts + pulsing aviation beacons, helipads with "H" & approach lights
 * - Skyline: Elevated glass skybridges connecting neighbouring tower clusters
 * - Boulevard & Highway: Yellow crash-attenuator barrels, reflective delineators, sandstone planters + oasis shrubs,
 *   sidewalk bollards, utility cabinets, roadside solar arrays, boulevard amber lamps
 * - Construction zones: Stacked logistics shipping containers & striped barricades
 */
export function buildBahrainKitbashDetails(
  parent: THREE.Object3D,
  rooftops: KitbashPlacement[],
  _isSoftwareGl: boolean
): KitbashHandle {
  const group = new THREE.Group();
  parent.add(group);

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

  const hvacMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c8591, roughness: 0.58, metalness: 0.48 }));
  const ductMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9aa3ae, roughness: 0.42, metalness: 0.7 }));
  const tankMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.52, metalness: 0.15 }));
  const dishMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.45 }));
  const mastMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.8 }));
  const beaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  const heliLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const barrelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42, metalness: 0.1 }));
  const delinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, emissive: 0xffa629, emissiveIntensity: 0.32 }));
  const planterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb9aa92, roughness: 0.88 }));
  const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.85 }));
  const helipadMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 }));
  const heliRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  const bollardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b313a, roughness: 0.45, metalness: 0.65 }));
  const bollardBandMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  const cabinetMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65, metalness: 0.35 }));
  const solarFrameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.72 }));
  const solarPanelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f2544,
      roughness: 0.18,
      metalness: 0.55,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  const skybridgeGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.58,
      clearcoat: 1.0,
    })
  );
  const skybridgeFrameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.65 }));
  const containerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.25 }));
  const curbLampMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd58a }));
  const warningMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff9f1c }));

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // =========================================================================
  // 1. ROOFTOP KITBASHING: HVAC chillers, ductwork, water tanks, satellite
  //    dishes, comms masts + pulsing aviation beacons, & helipads with "H"
  // =========================================================================
  const rtCount = Math.max(1, rooftops.length);
  const hvacInst = new THREE.InstancedMesh(trackGeo(new RoundedBoxGeometry(2.8, 1.8, 2.2, 2, 0.16)), hvacMat, rtCount * 3);
  const ductInst = new THREE.InstancedMesh(trackGeo(new RoundedBoxGeometry(3.8, 0.45, 0.55, 2, 0.08)), ductMat, rtCount * 2);
  const tankInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.9, 0.9, 2.1, 24)), tankMat, rtCount * 2);
  const dishInst = new THREE.InstancedMesh(trackGeo(new THREE.ConeGeometry(1.15, 0.45, 24, 3, true)), dishMat, rtCount);
  const mastInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 12, 14)), mastMat, rtCount);
  const beaconInst = new THREE.InstancedMesh(trackGeo(new THREE.SphereGeometry(0.42, 16, 14)), beaconMat, rtCount);

  let hIdx = 0;
  let dIdxR = 0;
  let tIdx = 0;
  const helipads: KitbashPlacement[] = [];
  rooftops.forEach((rt, i) => {
    // HVAC chiller pods + connecting galvanized ductwork
    for (let u = 0; u < 3; u++) {
      const ox = (u - 1) * rt.w * 0.22;
      const oz = ((i + u) % 2 === 0 ? 1 : -1) * rt.d * 0.18;
      dummy.position.set(rt.x + ox, rt.y + 0.9, rt.z + oz);
      dummy.rotation.set(0, (i * 0.7 + u) % Math.PI, 0);
      dummy.scale.set(0.85 + (u % 2) * 0.5, 0.8 + ((i + u) % 3) * 0.35, 0.85 + ((i + u) % 2) * 0.45);
      dummy.updateMatrix();
      hvacInst.setMatrixAt(hIdx++, dummy.matrix);
    }
    for (let d = 0; d < 2; d++) {
      dummy.position.set(rt.x + (d === 0 ? -1 : 1) * rt.w * 0.18, rt.y + 0.35, rt.z + rt.d * 0.16);
      dummy.rotation.set(0, (i * 0.3 + d * Math.PI * 0.5), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ductInst.setMatrixAt(dIdxR++, dummy.matrix);
    }

    // Twin Gulf rooftop cylindrical water tanks
    for (let tk = 0; tk < 2; tk++) {
      dummy.position.set(rt.x - rt.w * 0.26 + tk * 2.1, rt.y + 1.05, rt.z + rt.d * 0.24);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.85 + tk * 0.18, 0.9 + ((i + tk) % 2) * 0.25, 0.85 + tk * 0.18);
      dummy.updateMatrix();
      tankInst.setMatrixAt(tIdx++, dummy.matrix);
    }

    // Tilted parabolic satellite dish
    dummy.position.set(rt.x - rt.w * 0.22, rt.y + 1.35, rt.z - rt.d * 0.22);
    dummy.rotation.set(0.65, i * 1.4, 0.15);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dishInst.setMatrixAt(i, dummy.matrix);

    // Tall comms mast + red aviation warning beacon
    const mScale = 0.8 + (i % 3) * 0.42;
    dummy.position.set(rt.x + rt.w * 0.25, rt.y + 6.0 * mScale, rt.z - rt.d * 0.22);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, mScale, 1);
    dummy.updateMatrix();
    mastInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rt.x + rt.w * 0.25, rt.y + 12.0 * mScale, rt.z - rt.d * 0.22);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    beaconInst.setMatrixAt(i, dummy.matrix);

    // Helipad assembly data collected for instancing below
    if (rt.hasHelipad) {
      helipads.push(rt);
    }
  });
  hvacInst.count = hIdx;
  ductInst.count = dIdxR;
  tankInst.count = tIdx;
  [hvacInst, ductInst, tankInst, dishInst, mastInst, beaconInst].forEach((m) => m.computeBoundingSphere());
  group.add(hvacInst, ductInst, tankInst, dishInst, mastInst, beaconInst);

  // Instanced Helipads: tarmac discs, yellow rings, "H" markings, green approach lights
  if (helipads.length > 0) {
    const padCount = helipads.length;
    const padDiscInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(1, 1.05, 0.45, 40)), helipadMat, padCount);
    const padRingInst = new THREE.InstancedMesh(trackGeo(new THREE.TorusGeometry(0.74, 0.032, 14, 44)), heliRingMat, padCount);
    const padBarInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(1, 0.08, 1)), heliRingMat, padCount * 3);
    const padLampInst = new THREE.InstancedMesh(trackGeo(new THREE.SphereGeometry(0.24, 14, 12)), heliLightMat, padCount * 4);
    let pbIdx = 0;
    let plIdx = 0;
    helipads.forEach((rt, idx) => {
      const rPad = Math.min(rt.w, rt.d) * 0.34;
      dummy.position.set(rt.x, rt.y + 0.22, rt.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(rPad, 1, rPad);
      dummy.updateMatrix();
      padDiscInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(rt.x, rt.y + 0.47, rt.z);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.scale.set(rPad, rPad, 1);
      dummy.updateMatrix();
      padRingInst.setMatrixAt(idx, dummy.matrix);

      dummy.rotation.set(0, 0, 0);
      dummy.position.set(rt.x - rPad * 0.24, rt.y + 0.46, rt.z);
      dummy.scale.set(0.32, 1, rPad * 0.7);
      dummy.updateMatrix();
      padBarInst.setMatrixAt(pbIdx++, dummy.matrix);

      dummy.position.set(rt.x + rPad * 0.24, rt.y + 0.46, rt.z);
      dummy.updateMatrix();
      padBarInst.setMatrixAt(pbIdx++, dummy.matrix);

      dummy.position.set(rt.x, rt.y + 0.46, rt.z);
      dummy.scale.set(rPad * 0.52, 1, 0.32);
      dummy.updateMatrix();
      padBarInst.setMatrixAt(pbIdx++, dummy.matrix);

      dummy.scale.set(1, 1, 1);
      for (let l = 0; l < 4; l++) {
        const ang = (l / 4) * Math.PI * 2 + Math.PI * 0.25;
        dummy.position.set(rt.x + Math.cos(ang) * rPad * 0.9, rt.y + 0.58, rt.z + Math.sin(ang) * rPad * 0.9);
        dummy.updateMatrix();
        padLampInst.setMatrixAt(plIdx++, dummy.matrix);
      }
    });
    padBarInst.count = pbIdx;
    padLampInst.count = plIdx;
    [padDiscInst, padRingInst, padBarInst, padLampInst].forEach((m) => m.computeBoundingSphere());
    group.add(padDiscInst, padRingInst, padBarInst, padLampInst);
  }

  // =========================================================================
  // 2. ELEVATED GLASS SKYBRIDGES connecting neighbouring Manama skyline towers
  // =========================================================================
  const skybridgeSpecs: { mx: number; y: number; mz: number; ang: number; dist: number }[] = [];
  for (let i = 0; i < rooftops.length - 1 && i < 36; i++) {
    const a = rooftops[i];
    let best: KitbashPlacement | null = null;
    let bestDist = 85;
    for (let j = i + 1; j < rooftops.length; j++) {
      const b = rooftops[j];
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      if (dist > 26 && dist < bestDist && Math.min(a.y, b.y) > 48) {
        bestDist = dist;
        best = b;
      }
    }
    if (!best) continue;
    skybridgeSpecs.push({
      mx: (a.x + best.x) * 0.5,
      y: Math.min(a.y, best.y) * 0.62,
      mz: (a.z + best.z) * 0.5,
      ang: Math.atan2(best.x - a.x, best.z - a.z),
      dist: bestDist,
    });
  }
  if (skybridgeSpecs.length > 0) {
    const sbTubeInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(5.2, 4.4, 1)), skybridgeGlassMat, skybridgeSpecs.length);
    const sbDeckInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(5.6, 0.55, 1)), skybridgeFrameMat, skybridgeSpecs.length * 2);
    skybridgeSpecs.forEach((sb, idx) => {
      dummy.position.set(sb.mx, sb.y, sb.mz);
      dummy.rotation.set(0, sb.ang, 0);
      dummy.scale.set(1, 1, sb.dist);
      dummy.updateMatrix();
      sbTubeInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.y = sb.y + 2.35;
      dummy.updateMatrix();
      sbDeckInst.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.y = sb.y - 2.35;
      dummy.updateMatrix();
      sbDeckInst.setMatrixAt(idx * 2 + 1, dummy.matrix);
    });
    sbTubeInst.computeBoundingSphere();
    sbDeckInst.computeBoundingSphere();
    group.add(sbTubeInst, sbDeckInst);
  }

  // =========================================================================
  // 3. YELLOW CRASH-ATTENUATOR BARRELS near exits & overpass piers
  // =========================================================================
  const barrelZones = [-920, -1620, -2520, -2850, -3420];
  const barrelInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.96, 24)), barrelMat, barrelZones.length * 6);
  let bIdx = 0;
  for (const bz of barrelZones) {
    const cx = roadCenterX(bz);
    const hy = roadHeightY(bz);
    for (let k = 0; k < 6; k++) {
      const row = Math.floor(k / 2);
      const col = k % 2 === 0 ? -0.52 : 0.52;
      dummy.position.set(cx + OUTER_BARRIER_OFFSET - 0.8 + col * 0.85, hy + 0.48, bz + 48 + row * 1.15);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barrelInst.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  barrelInst.count = bIdx;
  barrelInst.computeBoundingSphere();
  group.add(barrelInst);

  // =========================================================================
  // 4. REFLECTIVE HIGHWAY DELINEATORS & SIDEWALK BOLLARDS (eye-level detail!)
  // =========================================================================
  const delinCount = 180;
  const delinInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.11, 0.78, 0.08)), delinMat, delinCount * 2);
  let dIdx = 0;
  for (let i = 0; i < delinCount; i++) {
    const z = -((i / delinCount) * HIGHWAY_LOOP_LENGTH);
    const cx = roadCenterX(z);
    const hy = roadHeightY(z);
    const yaw = Math.atan(roadTangentDXDZ(z));
    for (const side of [-1, 1]) {
      dummy.position.set(cx + side * (OUTER_BARRIER_OFFSET + 0.15), hy + 0.85, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      delinInst.setMatrixAt(dIdx++, dummy.matrix);
    }
  }
  delinInst.computeBoundingSphere();
  group.add(delinInst);

  // Protective steel bollards with reflective yellow bands lining mall/station/junction curbs
  const bollardZones = [-310, -480, -610, -760, -920, -1980, -2140, -2850];
  const bolPerZone = 10;
  const bolTotal = bollardZones.length * bolPerZone;
  const bolInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.10, 0.92, 18)), bollardMat, bolTotal);
  const bolBandInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.098, 0.098, 0.12, 18)), bollardBandMat, bolTotal);
  let bolIdx = 0;
  for (const bz of bollardZones) {
    const yaw = Math.atan(roadTangentDXDZ(bz));
    for (let k = 0; k < bolPerZone; k++) {
      const z = bz - 16 + k * 3.5;
      const cx = roadCenterX(z) + OUTER_BARRIER_OFFSET + 1.45;
      const hy = roadHeightY(z) + 0.12;
      dummy.position.set(cx, hy + 0.46, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bolInst.setMatrixAt(bolIdx, dummy.matrix);
      dummy.position.y = hy + 0.78;
      dummy.updateMatrix();
      bolBandInst.setMatrixAt(bolIdx, dummy.matrix);
      bolIdx++;
    }
  }
  bolInst.computeBoundingSphere();
  bolBandInst.computeBoundingSphere();
  group.add(bolInst, bolBandInst);

  // =========================================================================
  // 5. SANDSTONE PLANTERS, SHRUBS, UTILITY CABINETS & BOULEVARD AMBER LAMPS
  // =========================================================================
  const planterCount = 92;
  const planterInst = new THREE.InstancedMesh(trackGeo(new RoundedBoxGeometry(1.4, 0.65, 2.2, 2, 0.1)), planterMat, planterCount);
  const bushInst = new THREE.InstancedMesh(trackGeo(new THREE.DodecahedronGeometry(0.75, 2)), bushMat, planterCount * 2);
  const lampPostInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.10, 4.4, 14)), bollardMat, planterCount);
  const lampHeadInst = new THREE.InstancedMesh(trackGeo(new RoundedBoxGeometry(0.45, 0.22, 0.45, 2, 0.06)), curbLampMat, planterCount);

  for (let i = 0; i < planterCount; i++) {
    const z = -((i / planterCount) * HIGHWAY_LOOP_LENGTH);
    const side = i % 2 === 0 ? 1 : -1;
    const cx = roadCenterX(z) + side * (OUTER_BARRIER_OFFSET + 4.4);
    const hy = roadHeightY(z) + 0.12;
    const yaw = Math.atan(roadTangentDXDZ(z));
    dummy.position.set(cx, hy + 0.32, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    planterInst.setMatrixAt(i, dummy.matrix);

    for (const bzOff of [-0.52, 0.52]) {
      dummy.position.set(cx + Math.sin(yaw) * bzOff, hy + 0.92, z + Math.cos(yaw) * bzOff);
      dummy.scale.set(0.75, 0.62, 0.75);
      dummy.updateMatrix();
      bushInst.setMatrixAt(i * 2 + (bzOff < 0 ? 0 : 1), dummy.matrix);
    }

    // Pedestrian-scale boulevard lamp right next to planter
    const lx = roadCenterX(z) + side * (OUTER_BARRIER_OFFSET + 4.8);
    dummy.position.set(lx, hy + 2.2, z + 3.2);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPostInst.setMatrixAt(i, dummy.matrix);
    dummy.position.y = hy + 4.45;
    dummy.updateMatrix();
    lampHeadInst.setMatrixAt(i, dummy.matrix);
  }
  [planterInst, bushInst, lampPostInst, lampHeadInst].forEach((m) => m.computeBoundingSphere());
  group.add(planterInst, bushInst, lampPostInst, lampHeadInst);

  // Roadside electrical / traffic-control utility cabinets
  const cabCount = 34;
  const cabInst = new THREE.InstancedMesh(trackGeo(new RoundedBoxGeometry(1.15, 1.65, 0.72, 2, 0.08)), cabinetMat, cabCount);
  for (let i = 0; i < cabCount; i++) {
    const z = -120 - ((i / cabCount) * (HIGHWAY_LOOP_LENGTH - 240));
    const side = i % 2 === 0 ? 1 : -1;
    const cx = roadCenterX(z) + side * (OUTER_BARRIER_OFFSET + 5.1);
    const hy = roadHeightY(z) + 0.12;
    dummy.position.set(cx, hy + 0.82, z);
    dummy.rotation.set(0, Math.atan(roadTangentDXDZ(z)), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cabInst.setMatrixAt(i, dummy.matrix);
  }
  cabInst.computeBoundingSphere();
  group.add(cabInst);

  // =========================================================================
  // 6. ROADSIDE SOLAR PANEL ARRAYS along the Bahrain coastal desert highway
  // =========================================================================
  const solarRows = 24;
  const solarBaseInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.18, 1.4, 2.2)), solarFrameMat, solarRows);
  const solarInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(3.4, 0.08, 4.6)), solarPanelMat, solarRows);
  for (let i = 0; i < solarRows; i++) {
    const z = -3450 - (i % 12) * 7.5 - (i >= 12 ? 520 : 0);
    const cx = roadCenterX(z) - (OUTER_BARRIER_OFFSET + 16 + (i % 2) * 6.5);
    const hy = roadHeightY(z) - 0.15;
    dummy.position.set(cx, hy + 0.7, z);
    dummy.rotation.set(0, Math.atan(roadTangentDXDZ(z)), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    solarBaseInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, hy + 1.55, z);
    dummy.rotation.set(0, Math.atan(roadTangentDXDZ(z)), -0.38);
    dummy.updateMatrix();
    solarInst.setMatrixAt(i, dummy.matrix);
  }
  solarBaseInst.computeBoundingSphere();
  solarInst.computeBoundingSphere();
  group.add(solarBaseInst, solarInst);

  // =========================================================================
  // 7. CONSTRUCTION SITE KITBASH: Stacked shipping containers & amber arrow beacons
  // =========================================================================
  const containerPalette = [0x9f1239, 0x1d4ed8, 0xd97706, 0x0f766e, 0x334155];
  const siteZs = [-1820, -3860];
  const contInst = new THREE.InstancedMesh(trackGeo(new RoundedBoxGeometry(2.5, 2.6, 6.2, 2, 0.12)), containerMat, siteZs.length * 6);
  const warnInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(2.2, 0.9, 0.25)), warningMat, siteZs.length * 2);
  let cIdx = 0;
  let wIdx = 0;
  for (const sz of siteZs) {
    const side = sz === -1820 ? -1 : 1;
    const baseX = roadCenterX(sz) + side * 42;
    const hy = roadHeightY(sz);
    for (let k = 0; k < 6; k++) {
      const stacked = k >= 4;
      dummy.position.set(
        baseX + (k % 2) * 3.1,
        hy + (stacked ? 3.9 : 1.3),
        sz - 6 + Math.floor((k % 4) / 2) * 7.2
      );
      dummy.rotation.set(0, (k % 3 - 1) * 0.08, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      contInst.setMatrixAt(cIdx, dummy.matrix);
      color.setHex(containerPalette[(cIdx + k) % containerPalette.length]);
      contInst.setColorAt(cIdx, color);
      cIdx++;
    }
    for (let b = 0; b < 2; b++) {
      dummy.position.set(roadCenterX(sz) + side * (OUTER_BARRIER_OFFSET + 2.4), hy + 2.1, sz - 18 + b * 36);
      dummy.rotation.set(0, Math.atan(roadTangentDXDZ(sz)), 0);
      dummy.updateMatrix();
      warnInst.setMatrixAt(wIdx++, dummy.matrix);
    }
  }
  contInst.count = cIdx;
  warnInst.count = wIdx;
  if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
  contInst.computeBoundingSphere();
  warnInst.computeBoundingSphere();
  group.add(contInst, warnInst);

  // Subtle pulsing aviation warning beacons & construction arrows
  const update = (elapsed: number) => {
    const pulse = Math.sin(elapsed * 2.8) > 0.25 ? 0xff2b2b : 0x3b0808;
    beaconMat.color.setHex(pulse);
    const arrowPulse = Math.floor(elapsed * 2.2) % 2 === 0 ? 0xffb703 : 0x5c3600;
    warningMat.color.setHex(arrowPulse);
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    parent.remove(group);
  };

  return { group, update, dispose };
}
