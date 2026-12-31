import * as THREE from 'three';
import {
  HIGHWAY_LOOP_LENGTH,
  OUTER_BARRIER_OFFSET,
  getLaneOffsetX,
  roadCenterX,
  roadHeightY,
} from './physics';

export interface TrafficPathsHandle {
  group: THREE.Group;
  laneCurves: THREE.CatmullRomCurve3[];
  roundaboutCurve: THREE.CatmullRomCurve3;
  getCurvatureSlowdown: (z: number) => number;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * Explicit CatmullRomCurve3 spline paths for all 8 Bahrain highway lanes,
 * both Seef exit ramps, and the Seef District roundabout ring.
 * Also provides curvature-based speed modulation and a toggleable 3D visualizer.
 */
export function createTrafficPaths(scene: THREE.Scene): TrafficPathsHandle {
  const group = new THREE.Group();
  group.visible = false;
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

  const laneCurves: THREE.CatmullRomCurve3[] = [];
  const samples = 96;

  // Build smooth spline curves for all 8 highway lanes (0..3 westbound -Z, 4..7 eastbound +Z)
  for (let lane = 0; lane < 8; lane++) {
    const offX = getLaneOffsetX(lane);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= samples; i++) {
      const z = -((i / samples) * HIGHWAY_LOOP_LENGTH);
      pts.push(new THREE.Vector3(roadCenterX(z) + offX, roadHeightY(z) + 0.14, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    laneCurves.push(curve);

    const isFast = lane % 4 < 2;
    const isWest = lane < 4;
    const color = isWest ? (isFast ? 0x38bdf8 : 0x0ea5e9) : (isFast ? 0xfb923c : 0xf59e0b);
    const mat = trackMat(new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.72 }));
    const linePts = curve.getPoints(220);
    const lineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(linePts));
    group.add(new THREE.Line(lineGeo, mat));
  }

  // Exit ramp splines at Seef (-920) & Juffair (-2850)
  const rampMat = trackMat(new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.85 }));
  for (const exitZ of [-920, -2850]) {
    const cx = roadCenterX(exitZ);
    const hy = roadHeightY(exitZ);
    const rampPts = [
      new THREE.Vector3(cx + getLaneOffsetX(3), hy + 0.16, exitZ + 72),
      new THREE.Vector3(cx + OUTER_BARRIER_OFFSET + 6, hy + 0.14, exitZ + 32),
      new THREE.Vector3(cx + OUTER_BARRIER_OFFSET + 18, hy + 0.12, exitZ - 4),
      new THREE.Vector3(cx + OUTER_BARRIER_OFFSET + 42, hy + 0.12, exitZ),
    ];
    if (exitZ === -920) {
      rampPts.push(new THREE.Vector3(cx + OUTER_BARRIER_OFFSET + 62, hy + 0.12, exitZ));
    }
    const rampCurve = new THREE.CatmullRomCurve3(rampPts);
    const rampGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(rampCurve.getPoints(48)));
    group.add(new THREE.Line(rampGeo, rampMat));
  }

  // Seef District roundabout closed loop spline
  const rbZ = -920;
  const rbCenterX = roadCenterX(rbZ) + OUTER_BARRIER_OFFSET + 78;
  const rbY = roadHeightY(rbZ) + 0.18;
  const rbPts: THREE.Vector3[] = [];
  const rbRadius = 13.8;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    rbPts.push(new THREE.Vector3(rbCenterX + Math.cos(a) * rbRadius, rbY, rbZ + Math.sin(a) * rbRadius));
  }
  const roundaboutCurve = new THREE.CatmullRomCurve3(rbPts, true, 'centripetal');
  const rbMat = trackMat(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.92 }));
  const rbGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(roundaboutCurve.getPoints(80)));
  group.add(new THREE.Line(rbGeo, rbMat));

  // Pre-bake curvature lookup along the highway loop for O(1) AI traffic speed modulation
  const curveSteps = 256;
  const slowdownTable = new Float32Array(curveSteps);
  for (let i = 0; i < curveSteps; i++) {
    const z = -((i / curveSteps) * HIGHWAY_LOOP_LENGTH);
    const dz = 14;
    const x0 = roadCenterX(z + dz);
    const x1 = roadCenterX(z);
    const x2 = roadCenterX(z - dz);
    const secondDeriv = Math.abs(x2 - 2 * x1 + x0) / (dz * dz);
    // Smooth speed multiplier between 0.78 (tighter sweeps) and 1.0 (straightaways)
    slowdownTable[i] = Math.max(0.78, Math.min(1.0, 1.0 - secondDeriv * 280));
  }

  const getCurvatureSlowdown = (z: number): number => {
    const norm = (((-z) % HIGHWAY_LOOP_LENGTH) + HIGHWAY_LOOP_LENGTH) % HIGHWAY_LOOP_LENGTH;
    const idx = Math.floor((norm / HIGHWAY_LOOP_LENGTH) * curveSteps) % curveSteps;
    return slowdownTable[idx];
  };

  const setVisible = (visible: boolean) => {
    group.visible = visible;
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    scene.remove(group);
  };

  return { group, laneCurves, roundaboutCurve, getCurvatureSlowdown, setVisible, dispose };
}
