import * as THREE from 'three';
import {
  CARRIAGEWAY_WIDTH,
  HIGHWAY_LOOP_LENGTH,
  MEDIAN_HALF_WIDTH,
  OUTER_BARRIER_OFFSET,
  roadCenterX,
  roadHeightY,
  roadTangentDXDZ,
} from './physics';

export interface CrowdSystemHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number, playerZ: number) => void;
  dispose: () => void;
}

interface PedestrianAgent {
  role: 'commuter' | 'bus_stop' | 'crosswalk';
  z: number;
  side: number;
  latOff: number;
  speed: number;
  phase: number;
  crossProgress: number; // 0..1 across crosswalk
  crossDir: number; // -1 towards median, +1 towards sidewalk
}

const CROSSWALK_ZS = [-912, -1972, -2842];
const BUS_STOP_ZS = [-560, -1380, -2340, -3180];

/**
 * Articulated multi-part pedestrian crowd system (torso, head, left/right swinging
 * arms, left/right striding legs) drawn with 6 InstancedMeshes for high framerate.
 * Features sidewalk commuters, bus-stop clusters, and crosswalk pedestrians
 * synced to the Bahrain traffic light cycle (elapsed % 20.5).
 */
export function createCrowdSystem(parent: THREE.Object3D): CrowdSystemHandle {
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

  const count = 96;
  const agents: PedestrianAgent[] = [];

  for (let i = 0; i < count; i++) {
    if (i < 12) {
      // Crosswalk pedestrians at Seef, Financial Harbour & Juffair junctions
      const cz = CROSSWALK_ZS[i % CROSSWALK_ZS.length];
      agents.push({
        role: 'crosswalk',
        z: cz + ((i % 4) - 1.5) * 0.9,
        side: 1,
        latOff: OUTER_BARRIER_OFFSET + 1.6,
        speed: 1.45 + (i % 3) * 0.25,
        phase: i * 1.1,
        crossProgress: (i % 2) * 0.15,
        crossDir: i % 2 === 0 ? -1 : 1,
      });
    } else if (i < 28) {
      // Bus-stop waiting clusters
      const bz = BUS_STOP_ZS[i % BUS_STOP_ZS.length];
      agents.push({
        role: 'bus_stop',
        z: bz + ((i % 4) - 1.5) * 1.15,
        side: 1,
        latOff: OUTER_BARRIER_OFFSET + 2.9 + (i % 2) * 0.65,
        speed: 0,
        phase: i * 1.7,
        crossProgress: 0,
        crossDir: 0,
      });
    } else {
      // Sidewalk commuters walking in both directions
      const side = i % 2 === 0 ? 1 : -1;
      agents.push({
        role: 'commuter',
        z: -((i / count) * HIGHWAY_LOOP_LENGTH),
        side,
        latOff: OUTER_BARRIER_OFFSET + 2.0 + (i % 3) * 0.95,
        speed: (1.05 + (i % 5) * 0.22) * (i % 4 === 0 ? -1 : 1),
        phase: i * 1.3,
        crossProgress: 0,
        crossDir: 0,
      });
    }
  }

  const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc99c7c, roughness: 0.78 }));
  const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.88 }));

  const torsoGeo = trackGeo(new THREE.CapsuleGeometry(0.165, 0.34, 8, 16));
  const headGeo = trackGeo(new THREE.SphereGeometry(0.13, 18, 16));
  const armGeo = trackGeo(new THREE.CapsuleGeometry(0.052, 0.34, 6, 12));
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.44, 6, 12));

  const torsoInst = new THREE.InstancedMesh(torsoGeo, shirtMat, count);
  const headInst = new THREE.InstancedMesh(headGeo, skinMat, count);
  const armLInst = new THREE.InstancedMesh(armGeo, shirtMat, count);
  const armRInst = new THREE.InstancedMesh(armGeo, shirtMat, count);
  const legLInst = new THREE.InstancedMesh(legGeo, pantsMat, count);
  const legRInst = new THREE.InstancedMesh(legGeo, pantsMat, count);

  const outfitPalette = [
    0xf5f5f5, // crisp white thobe / shirt
    0x18191d, // dark abaya / jacket
    0x2563eb,
    0x991b1b,
    0x166534,
    0xd97706,
    0xe5e7eb,
    0x334155,
    0x7c2d12,
  ];
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    color.setHex(outfitPalette[i % outfitPalette.length]);
    torsoInst.setColorAt(i, color);
    armLInst.setColorAt(i, color);
    armRInst.setColorAt(i, color);
  }
  [torsoInst, armLInst, armRInst].forEach((m) => {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  [torsoInst, headInst, armLInst, armRInst, legLInst, legRInst].forEach((m) => {
    m.frustumCulled = false;
    group.add(m);
  });

  const dummy = new THREE.Object3D();

  const update = (dt: number, elapsed: number, playerZ: number) => {
    // Sync crosswalk walkers with traffic light phase (Red 0..8s => pedestrians walk)
    const sigCycle = elapsed % 20.5;
    const pedCanCross = sigCycle < 7.2;

    for (let i = 0; i < count; i++) {
      const a = agents[i];
      let walking = false;
      let facingYaw = 0;
      let worldX = 0;

      if (a.role === 'commuter') {
        a.z = (a.z + a.speed * dt) % HIGHWAY_LOOP_LENGTH;
        if (a.z > 0) a.z -= HIGHWAY_LOOP_LENGTH;
        walking = true;
        facingYaw = (a.speed >= 0 ? 0 : Math.PI) + Math.atan(roadTangentDXDZ(a.z));
        worldX = roadCenterX(a.z) + a.side * a.latOff;
      } else if (a.role === 'bus_stop') {
        walking = false;
        facingYaw = -Math.PI / 2 + Math.atan(roadTangentDXDZ(a.z));
        worldX = roadCenterX(a.z) + a.side * a.latOff;
      } else {
        // Crosswalk pedestrians step across right carriageway when traffic signal is RED
        const startX = OUTER_BARRIER_OFFSET + 1.4;
        const endX = MEDIAN_HALF_WIDTH + 0.8;
        if (pedCanCross) {
          a.crossProgress = Math.min(1, a.crossProgress + (dt * a.speed) / CARRIAGEWAY_WIDTH);
          walking = a.crossProgress < 0.99;
        } else {
          a.crossProgress = Math.max(0, a.crossProgress - (dt * a.speed * 1.15) / CARRIAGEWAY_WIDTH);
          walking = a.crossProgress > 0.01;
        }
        const localX = THREE.MathUtils.lerp(startX, endX, a.crossProgress);
        worldX = roadCenterX(a.z) + localX;
        facingYaw = pedCanCross ? -Math.PI / 2 : Math.PI / 2;
      }

      // Distance culling for smooth 60 FPS
      let dzPlayer = Math.abs(a.z - playerZ);
      if (dzPlayer > HIGHWAY_LOOP_LENGTH * 0.5) dzPlayer = HIGHWAY_LOOP_LENGTH - dzPlayer;
      if (dzPlayer > 360) {
        dummy.position.set(0, -120, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        torsoInst.setMatrixAt(i, dummy.matrix);
        headInst.setMatrixAt(i, dummy.matrix);
        armLInst.setMatrixAt(i, dummy.matrix);
        armRInst.setMatrixAt(i, dummy.matrix);
        legLInst.setMatrixAt(i, dummy.matrix);
        legRInst.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const wy = roadHeightY(a.z) + (a.role === 'crosswalk' && a.crossProgress > 0.05 && a.crossProgress < 0.95 ? 0.02 : 0.13);
      const stride = walking ? Math.sin(elapsed * 6.2 + a.phase) : Math.sin(elapsed * 1.4 + a.phase) * 0.03;
      const bob = walking ? Math.abs(stride) * 0.055 : 0;
      const sinY = Math.sin(facingYaw);
      const cosY = Math.cos(facingYaw);

      // Torso
      dummy.position.set(worldX, wy + 0.92 + bob, a.z);
      dummy.rotation.set(0, facingYaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      torsoInst.setMatrixAt(i, dummy.matrix);

      // Head
      dummy.position.set(worldX, wy + 1.38 + bob, a.z);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);

      // Left / Right swinging arms
      for (const sgn of [-1, 1]) {
        const armLat = sgn * 0.24;
        const ax = worldX + cosY * armLat;
        const az = a.z - sinY * armLat;
        dummy.position.set(ax, wy + 0.92 + bob, az);
        dummy.rotation.set(stride * -0.62 * sgn, facingYaw, 0);
        dummy.updateMatrix();
        if (sgn < 0) armLInst.setMatrixAt(i, dummy.matrix);
        else armRInst.setMatrixAt(i, dummy.matrix);
      }

      // Left / Right striding legs
      for (const sgn of [-1, 1]) {
        const legLat = sgn * 0.095;
        const lx = worldX + cosY * legLat;
        const lz = a.z - sinY * legLat;
        dummy.position.set(lx, wy + 0.32 + bob * 0.4, lz);
        dummy.rotation.set(stride * 0.68 * sgn, facingYaw, 0);
        dummy.updateMatrix();
        if (sgn < 0) legLInst.setMatrixAt(i, dummy.matrix);
        else legRInst.setMatrixAt(i, dummy.matrix);
      }
    }

    torsoInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    armLInst.instanceMatrix.needsUpdate = true;
    armRInst.instanceMatrix.needsUpdate = true;
    legLInst.instanceMatrix.needsUpdate = true;
    legRInst.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    parent.remove(group);
  };

  return { group, update, dispose };
}
