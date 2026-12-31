import * as THREE from 'three';

export interface CrashRigHandle {
  group: THREE.Group;
  triggerImpact: (x: number, y: number, z: number, intensity: number, dirX?: number, dirZ?: number) => void;
  update: (dt: number, getGroundY: (z: number) => number) => void;
  reset: () => void;
  dispose: () => void;
}

/**
 * Physics-driven collision FX rig:
 * - High-velocity metallic spark shower with gravity and asphalt bounce
 * - Tumbling detachable car debris shards (carbon, paint, glass) settling on the road
 */
export function createCrashRig(scene: THREE.Scene): CrashRigHandle {
  const group = new THREE.Group();
  scene.add(group);

  // 1. Metallic collision sparks pool
  const sparkCount = 110;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkVel = new Float32Array(sparkCount * 3);
  const sparkAge = new Float32Array(sparkCount);
  const sparkLife = new Float32Array(sparkCount);
  for (let i = 0; i < sparkCount; i++) {
    sparkPos[i * 3 + 1] = -999;
    sparkAge[i] = 99;
    sparkLife[i] = 0.5;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    color: 0xffb347,
    size: 0.24,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  group.add(sparkPoints);

  // 2. Tumbling detachable debris shards (InstancedMesh)
  const shardCount = 48;
  const shardGeo = new THREE.BoxGeometry(0.18, 0.05, 0.26);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.55,
  });
  const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  shardInst.frustumCulled = false;
  const shardPalette = [0x1c2028, 0x3b4250, 0xd91c2b, 0x94a3b8, 0x0f172a];
  const color = new THREE.Color();
  for (let i = 0; i < shardCount; i++) {
    color.setHex(shardPalette[i % shardPalette.length]);
    shardInst.setColorAt(i, color);
  }
  if (shardInst.instanceColor) shardInst.instanceColor.needsUpdate = true;
  group.add(shardInst);

  const shards = Array.from({ length: shardCount }, () => ({
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    vrz: 0,
    age: 99,
    life: 4,
    scale: 1,
  }));

  let sparkCursor = 0;
  let shardCursor = 0;
  const dummy = new THREE.Object3D();

  const triggerImpact = (
    x: number,
    y: number,
    z: number,
    intensity: number,
    dirX = 0,
    dirZ = -1
  ) => {
    const power = Math.max(0.25, Math.min(1.5, intensity));
    const nSparks = Math.round(14 + power * 28);
    for (let i = 0; i < nSparks; i++) {
      const idx = sparkCursor;
      sparkCursor = (sparkCursor + 1) % sparkCount;
      sparkPos[idx * 3] = x + (Math.random() - 0.5) * 0.6;
      sparkPos[idx * 3 + 1] = y + 0.45 + Math.random() * 0.4;
      sparkPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.6;
      sparkVel[idx * 3] = (dirX * 4 + (Math.random() - 0.5) * 10) * power;
      sparkVel[idx * 3 + 1] = (2.5 + Math.random() * 5.5) * power;
      sparkVel[idx * 3 + 2] = (dirZ * 4 + (Math.random() - 0.5) * 10) * power;
      sparkAge[idx] = 0;
      sparkLife[idx] = 0.25 + Math.random() * 0.35;
    }
    (sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    const nShards = Math.round(3 + power * 7);
    for (let i = 0; i < nShards; i++) {
      const s = shards[shardCursor];
      shardCursor = (shardCursor + 1) % shardCount;
      s.x = x + (Math.random() - 0.5) * 0.9;
      s.y = y + 0.55 + Math.random() * 0.45;
      s.z = z + (Math.random() - 0.5) * 0.9;
      s.vx = (dirX * 3.5 + (Math.random() - 0.5) * 7.5) * power;
      s.vy = (3.0 + Math.random() * 4.5) * power;
      s.vz = (dirZ * 3.5 + (Math.random() - 0.5) * 7.5) * power;
      s.rx = Math.random() * Math.PI;
      s.ry = Math.random() * Math.PI;
      s.rz = Math.random() * Math.PI;
      s.vrx = (Math.random() - 0.5) * 16;
      s.vry = (Math.random() - 0.5) * 16;
      s.vrz = (Math.random() - 0.5) * 16;
      s.age = 0;
      s.life = 5.5 + Math.random() * 2.5;
      s.scale = 0.65 + Math.random() * 0.95;
    }
  };

  const update = (dt: number, getGroundY: (z: number) => number) => {
    let sparkDirty = false;
    for (let i = 0; i < sparkCount; i++) {
      if (sparkAge[i] < sparkLife[i]) {
        sparkAge[i] += dt;
        const idx = i * 3;
        if (sparkAge[i] >= sparkLife[i]) {
          sparkPos[idx + 1] = -999;
        } else {
          sparkVel[idx + 1] -= 15.5 * dt;
          sparkPos[idx] += sparkVel[idx] * dt;
          sparkPos[idx + 1] += sparkVel[idx + 1] * dt;
          sparkPos[idx + 2] += sparkVel[idx + 2] * dt;
          const gy = getGroundY(sparkPos[idx + 2]) + 0.05;
          if (sparkPos[idx + 1] < gy) {
            sparkPos[idx + 1] = gy;
            sparkVel[idx + 1] = Math.abs(sparkVel[idx + 1]) * 0.48;
            sparkVel[idx] *= 0.72;
            sparkVel[idx + 2] *= 0.72;
          }
        }
        sparkDirty = true;
      }
    }
    if (sparkDirty) {
      (sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    let shardDirty = false;
    for (let i = 0; i < shardCount; i++) {
      const s = shards[i];
      if (s.age < s.life) {
        s.age += dt;
        if (s.age >= s.life) {
          dummy.position.set(0, -999, 0);
          dummy.scale.set(0.001, 0.001, 0.001);
        } else {
          s.vy -= 14.8 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          const gy = getGroundY(s.z) + 0.04;
          if (s.y < gy) {
            s.y = gy;
            s.vy = Math.abs(s.vy) * 0.34;
            s.vx *= 0.65;
            s.vz *= 0.65;
            s.vrx *= 0.55;
            s.vry *= 0.55;
            s.vrz *= 0.55;
          }
          s.rx += s.vrx * dt;
          s.ry += s.vry * dt;
          s.rz += s.vrz * dt;
          const fade = s.age > s.life - 1 ? Math.max(0.001, s.life - s.age) : 1;
          dummy.position.set(s.x, s.y, s.z);
          dummy.rotation.set(s.rx, s.ry, s.rz);
          dummy.scale.setScalar(s.scale * fade);
        }
        dummy.updateMatrix();
        shardInst.setMatrixAt(i, dummy.matrix);
        shardDirty = true;
      }
    }
    if (shardDirty) {
      shardInst.instanceMatrix.needsUpdate = true;
    }
  };

  const reset = () => {
    for (let i = 0; i < sparkCount; i++) {
      sparkPos[i * 3 + 1] = -999;
      sparkAge[i] = 99;
    }
    (sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    dummy.position.set(0, -999, 0);
    dummy.scale.set(0.001, 0.001, 0.001);
    dummy.updateMatrix();
    for (let i = 0; i < shardCount; i++) {
      shards[i].age = 99;
      shardInst.setMatrixAt(i, dummy.matrix);
    }
    shardInst.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    sparkGeo.dispose();
    sparkMat.dispose();
    shardGeo.dispose();
    shardMat.dispose();
    scene.remove(group);
  };

  return { group, triggerImpact, update, reset, dispose };
}
