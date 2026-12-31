import * as THREE from 'three';

export type VfxQuality = 'low' | 'medium' | 'high';

interface ParticlePool {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  positions: Float32Array;
  velocities: Float32Array;
  ages: Float32Array;
  lifetimes: Float32Array;
  cursor: number;
  maxCount: number;
}

export interface VFXUpdateInput {
  dt: number;
  carX: number;
  carY: number;
  carZ: number;
  heading: number;
  speedKmh: number;
  lateralSlip: number;
  rearSlipRatio: number;
  isWet: boolean;
  isDusty: boolean;
  throttle: number;
  shiftPop: boolean;
  isSkidding?: boolean;
  quality: VfxQuality;
}

export interface VFXSystemHandle {
  update: (inp: VFXUpdateInput) => void;
  resetSkids: () => void;
  dispose: () => void;
}

function makeSoftPuffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.45, 'rgba(240,244,248,0.48)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPool(
  scene: THREE.Scene,
  maxCount: number,
  color: number,
  size: number,
  opacity: number,
  map: THREE.CanvasTexture
): ParticlePool {
  const positions = new Float32Array(maxCount * 3);
  const velocities = new Float32Array(maxCount * 3);
  const ages = new Float32Array(maxCount);
  const lifetimes = new Float32Array(maxCount);
  for (let i = 0; i < maxCount; i++) {
    positions[i * 3 + 1] = -999;
    ages[i] = 99;
    lifetimes[i] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return { points, geo, mat, positions, velocities, ages, lifetimes, cursor: 0, maxCount };
}

function spawn(
  pool: ParticlePool,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  life: number
): void {
  const i = pool.cursor;
  pool.cursor = (pool.cursor + 1) % pool.maxCount;
  pool.positions[i * 3] = x;
  pool.positions[i * 3 + 1] = y;
  pool.positions[i * 3 + 2] = z;
  pool.velocities[i * 3] = vx;
  pool.velocities[i * 3 + 1] = vy;
  pool.velocities[i * 3 + 2] = vz;
  pool.ages[i] = 0;
  pool.lifetimes[i] = life;
}

function stepPool(pool: ParticlePool, dt: number, drag: number, gravity: number): void {
  let dirty = false;
  for (let i = 0; i < pool.maxCount; i++) {
    if (pool.ages[i] < pool.lifetimes[i]) {
      pool.ages[i] += dt;
      if (pool.ages[i] >= pool.lifetimes[i]) {
        pool.positions[i * 3 + 1] = -999;
      } else {
        const idx = i * 3;
        pool.velocities[idx] *= drag;
        pool.velocities[idx + 1] = pool.velocities[idx + 1] * drag + gravity * dt;
        pool.velocities[idx + 2] *= drag;
        pool.positions[idx] += pool.velocities[idx] * dt;
        pool.positions[idx + 1] += pool.velocities[idx + 1] * dt;
        pool.positions[idx + 2] += pool.velocities[idx + 2] * dt;
      }
      dirty = true;
    }
  }
  if (dirty) {
    (pool.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

export function createVFXSystem(
  scene: THREE.Scene,
  skidMarkMap?: THREE.Texture
): VFXSystemHandle {
  const puffTex = makeSoftPuffTexture();
  const smokePool = createPool(scene, 140, 0xe2e8f0, 1.55, 0.38, puffTex);
  const sprayPool = createPool(scene, 120, 0xcbdcf0, 0.95, 0.32, puffTex);
  const dustPool = createPool(scene, 90, 0xc8aa7e, 1.35, 0.25, puffTex);
  const exhaustPool = createPool(scene, 70, 0xd1d5db, 0.65, 0.24, puffTex);

  // Persistent fading tire skid mark decal pool (instanced quads on asphalt)
  const skidMax = 240;
  const skidGeo = new THREE.PlaneGeometry(0.32, 1.15);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x0b0d10,
    map: skidMarkMap,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const skidInst = new THREE.InstancedMesh(skidGeo, skidMat, skidMax);
  skidInst.frustumCulled = false;
  const skidAges = new Float32Array(skidMax);
  skidAges.fill(99);
  let skidCursor = 0;
  let skidDistAccum = 0;
  let lastSkidX = 0;
  let lastSkidZ = 0;
  const skidDummy = new THREE.Object3D();
  skidDummy.position.set(0, -999, 0);
  skidDummy.scale.set(0.001, 0.001, 0.001);
  skidDummy.updateMatrix();
  for (let i = 0; i < skidMax; i++) skidInst.setMatrixAt(i, skidDummy.matrix);
  skidInst.instanceMatrix.needsUpdate = true;
  scene.add(skidInst);

  // Ambient floating Bahrain desert dust motes drifting softly around the player
  const moteCount = 140;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 44;
    motePos[i * 3 + 1] = 0.6 + Math.random() * 8;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xe6cfa8,
    size: 0.22,
    map: puffTex,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  scene.add(motePoints);

  const resetSkids = () => {
    skidDummy.position.set(0, -999, 0);
    skidDummy.scale.set(0.001, 0.001, 0.001);
    skidDummy.updateMatrix();
    for (let i = 0; i < skidMax; i++) {
      skidAges[i] = 99;
      skidInst.setMatrixAt(i, skidDummy.matrix);
    }
    skidInst.instanceMatrix.needsUpdate = true;
  };

  const update = (inp: VFXUpdateInput) => {
    const qMult = inp.quality === 'low' ? 0.3 : inp.quality === 'medium' ? 0.65 : 1.0;
    const sinH = Math.sin(inp.heading);
    const cosH = Math.cos(inp.heading);
    // Forward is (-sinH, -cosH), Right is (cosH, -sinH)
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;

    // 1. Rear tire smoke on drift / wheelspin
    const smokeIntensity = Math.max(0, Math.min(1, inp.lateralSlip * 1.15 + inp.rearSlipRatio * 0.65));
    if (smokeIntensity > 0.2 && inp.speedKmh > 6) {
      const rate = smokeIntensity * qMult;
      if (Math.random() < rate * 0.95) {
        for (const sgn of [-0.88, 0.88]) {
          const wx = inp.carX - fwdX * 1.42 + rightX * sgn + (Math.random() - 0.5) * 0.24;
          const wz = inp.carZ - fwdZ * 1.42 + rightZ * sgn + (Math.random() - 0.5) * 0.24;
          spawn(
            smokePool,
            wx,
            inp.carY + 0.16,
            wz,
            (Math.random() - 0.5) * 1.1,
            0.9 + Math.random() * 1.0,
            (Math.random() - 0.5) * 1.1,
            0.75 + Math.random() * 0.65
          );
        }
      }
    }

    // 2. Persistent tire skid mark decals during drift / handbrake / heavy ABS braking
    const skidding = Boolean(inp.isSkidding) || inp.lateralSlip > 0.26 || inp.rearSlipRatio > 0.38;
    const dMove = Math.hypot(inp.carX - lastSkidX, inp.carZ - lastSkidZ);
    if (skidding && inp.speedKmh > 8 && dMove > 0.72) {
      skidDistAccum += dMove;
      lastSkidX = inp.carX;
      lastSkidZ = inp.carZ;
      for (const sgn of [-0.88, 0.88]) {
        const idx = skidCursor;
        skidCursor = (skidCursor + 1) % skidMax;
        skidAges[idx] = 0;
        skidDummy.position.set(inp.carX - fwdX * 1.42 + rightX * sgn, inp.carY + 0.032, inp.carZ - fwdZ * 1.42 + rightZ * sgn);
        skidDummy.rotation.set(0, inp.heading, 0);
        skidDummy.scale.set(1, 1, Math.min(1.6, 0.8 + skidDistAccum * 0.15));
        skidDummy.updateMatrix();
        skidInst.setMatrixAt(idx, skidDummy.matrix);
      }
      skidDistAccum = 0;
      skidInst.instanceMatrix.needsUpdate = true;
    } else if (!skidding) {
      lastSkidX = inp.carX;
      lastSkidZ = inp.carZ;
      skidDistAccum = 0;
    }

    // Gently retire old skid marks after ~28s
    let skidDirty = false;
    for (let i = 0; i < skidMax; i++) {
      if (skidAges[i] < 28) {
        skidAges[i] += inp.dt;
        if (skidAges[i] >= 28) {
          skidDummy.position.set(0, -999, 0);
          skidDummy.scale.set(0.001, 0.001, 0.001);
          skidDummy.updateMatrix();
          skidInst.setMatrixAt(i, skidDummy.matrix);
          skidDirty = true;
        }
      }
    }
    if (skidDirty) skidInst.instanceMatrix.needsUpdate = true;

    // 3. Wet road water spray behind all 4 wheels in rain
    if (inp.isWet && inp.speedKmh > 25 && Math.random() < Math.min(1, inp.speedKmh / 140) * qMult) {
      for (const [fOff, rOff] of [
        [1.42, -0.86],
        [1.42, 0.86],
        [-1.42, -0.88],
        [-1.42, 0.88],
      ]) {
        const wx = inp.carX + fwdX * fOff + rightX * rOff;
        const wz = inp.carZ + fwdZ * fOff + rightZ * rOff;
        spawn(
          sprayPool,
          wx,
          inp.carY + 0.18,
          wz,
          -fwdX * (2 + Math.random() * 3) + (Math.random() - 0.5) * 1.2,
          0.6 + Math.random() * 1.1,
          -fwdZ * (2 + Math.random() * 3) + (Math.random() - 0.5) * 1.2,
          0.35 + Math.random() * 0.28
        );
      }
    }

    // 4. Bahrain desert road dust plume (dusty weather or fast cruise)
    if (inp.isDusty && inp.speedKmh > 30 && Math.random() < 0.55 * qMult) {
      for (const sgn of [-0.95, 0.95]) {
        const wx = inp.carX - fwdX * 1.55 + rightX * sgn;
        const wz = inp.carZ - fwdZ * 1.55 + rightZ * sgn;
        spawn(
          dustPool,
          wx,
          inp.carY + 0.2,
          wz,
          (Math.random() - 0.5) * 1.5,
          0.5 + Math.random() * 0.7,
          (Math.random() - 0.5) * 1.5,
          0.9 + Math.random() * 0.6
        );
      }
    }

    // 5. Exhaust smoke / heat puff on hard acceleration or gear shifts
    if ((inp.shiftPop || (inp.throttle > 0.72 && Math.random() < 0.22 * qMult)) && inp.quality !== 'low') {
      const count = inp.shiftPop ? 4 : 1;
      for (let k = 0; k < count; k++) {
        const side = k % 2 === 0 ? -0.44 : 0.44;
        const wx = inp.carX - fwdX * 2.42 + rightX * side;
        const wz = inp.carZ - fwdZ * 2.42 + rightZ * side;
        spawn(
          exhaustPool,
          wx,
          inp.carY + 0.29,
          wz,
          -fwdX * (2.5 + Math.random() * 2.0) + (Math.random() - 0.5) * 0.5,
          0.3 + Math.random() * 0.4,
          -fwdZ * (2.5 + Math.random() * 2.0) + (Math.random() - 0.5) * 0.5,
          0.32 + Math.random() * 0.22
        );
      }
    }

    // 6. Ambient floating desert dust motes around the player
    motePoints.visible = inp.quality !== 'low';
    if (motePoints.visible) {
      moteMat.opacity = inp.isDusty ? 0.55 : inp.isWet ? 0.1 : 0.24;
      motePoints.position.set(inp.carX, inp.carY, inp.carZ);
      const mp = moteGeo.attributes.position as THREE.BufferAttribute;
      const arr = mp.array as Float32Array;
      for (let i = 0; i < moteCount; i++) {
        arr[i * 3] += (inp.isDusty ? 2.4 : 0.6) * inp.dt;
        if (arr[i * 3] > 22) arr[i * 3] = -22;
      }
      mp.needsUpdate = true;
    }

    const drag = Math.pow(0.45, inp.dt);
    stepPool(smokePool, inp.dt, drag, 0.45);
    stepPool(sprayPool, inp.dt, drag, -2.6);
    stepPool(dustPool, inp.dt, drag, 0.25);
    stepPool(exhaustPool, inp.dt, drag, 0.5);
  };

  const dispose = () => {
    [smokePool, sprayPool, dustPool, exhaustPool].forEach((p) => {
      scene.remove(p.points);
      p.geo.dispose();
      p.mat.dispose();
    });
    scene.remove(skidInst, motePoints);
    skidGeo.dispose();
    skidMat.dispose();
    moteGeo.dispose();
    moteMat.dispose();
    puffTex.dispose();
  };

  return { update, resetSkids, dispose };
}
