import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GraphicsSettings, WeatherType } from '../types';
import {
  CARRIAGEWAY_WIDTH,
  HIGHWAY_LOOP_LENGTH,
  MEDIAN_HALF_WIDTH,
  OUTER_BARRIER_OFFSET,
  SHOULDER_WIDTH,
  roadCenterX,
  roadHeightY,
  roadTangentDXDZ,
} from './physics';
import {
  ProceduralTextureSet,
  RegulatorySignKind,
  createBahrainSignTexture,
  createBahrainStoreSignTexture,
  createBillboardTexture,
  createBuildingFacadeTextures,
  createCrosswalkTexture,
  createRegulatorySignTexture,
} from './textures';
import { createCrowdSystem } from './crowdSystem';
import { KitbashPlacement, buildBahrainKitbashDetails } from './kitbash';

export interface BahrainWorldHandle {
  group: THREE.Group;
  garageGroup: THREE.Group;
  skyMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
  rainPoints: THREE.Points;
  wtcTurbines: THREE.Group[];
  asphaltMat: THREE.MeshPhysicalMaterial;
  buildingGlassMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  trafficSignalMats: { red: THREE.MeshBasicMaterial; yellow: THREE.MeshBasicMaterial; green: THREE.MeshBasicMaterial };
  updateWeatherAndTime: (weather: WeatherType, timeOfDay: number, playerX: number, playerY: number, playerZ: number, dt: number, elapsed: number) => void;
  setGarageMode: (inGarage: boolean) => void;
  applyGraphicsSettings: (gs: GraphicsSettings) => void;
  dispose: () => void;
}

function buildCurvedRibbonGeometry(
  zStart: number,
  zEnd: number,
  segments: number,
  xOffsetLeft: number,
  xOffsetRight: number,
  yOffset: number,
  uvRepeatZ: number,
  flipNormal = false
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = zStart + (zEnd - zStart) * t;
    const cx = roadCenterX(z);
    const y = roadHeightY(z) + yOffset;
    const v = t * uvRepeatZ;

    positions.push(cx + xOffsetLeft, y, z);
    uvs.push(0, v);
    positions.push(cx + xOffsetRight, y, z);
    uvs.push(1, v);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (flipNormal) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedWallGeometry(
  zStart: number,
  zEnd: number,
  segments: number,
  xOffset: number,
  width: number,
  height: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const hw = width * 0.5;
  // Build solid box-extruded Jersey barrier profile along Z (4 vertices per ring: left-bot, left-top, right-top, right-bot)
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = zStart + (zEnd - zStart) * t;
    const cx = roadCenterX(z) + xOffset;
    const y = roadHeightY(z);
    const v = (z - zStart) / 8;

    positions.push(cx - hw, y - 0.1, z); uvs.push(0, v);
    positions.push(cx - hw * 0.55, y + height, z); uvs.push(0.3, v);
    positions.push(cx + hw * 0.55, y + height, z); uvs.push(0.7, v);
    positions.push(cx + hw, y - 0.1, z); uvs.push(1, v);

    if (i < segments) {
      const r0 = i * 4;
      const r1 = (i + 1) * 4;
      // Left wall
      indices.push(r0 + 0, r0 + 1, r1 + 0, r0 + 1, r1 + 1, r1 + 0);
      // Top cap
      indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
      // Right wall
      indices.push(r0 + 2, r0 + 3, r1 + 2, r0 + 3, r1 + 3, r1 + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createBahrainWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): BahrainWorldHandle {
  const group = new THREE.Group();
  scene.add(group);

  const createdGeos: THREE.BufferGeometry[] = [];
  const createdMats: THREE.Material[] = [];
  const createdTex: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
    createdGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T) => {
    createdMats.push(m);
    return m;
  };

  // =========================================================================
  // 1. PROCEDURAL ATMOSPHERIC SKY DOME (Realistic Bahrain Sunset & Day/Night)
  // =========================================================================
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#1d4f8a') },
    uHorizonColor: { value: new THREE.Color('#e6b88a') },
    uBottomColor: { value: new THREE.Color('#c4a077') },
    uSunDir: { value: new THREE.Vector3(0.4, 0.25, -0.88).normalize() },
    uSunColor: { value: new THREE.Color('#ffe0a8') },
    uStarIntensity: { value: 0.0 },
    uCloudiness: { value: 0.15 },
  };
  const skyGeo = trackGeo(new THREE.SphereGeometry(2600, 48, 28));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uBottomColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uStarIntensity;
        uniform float uCloudiness;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, -1.0, 1.0);
          vec3 col;
          if (h >= 0.0) {
            col = mix(uHorizonColor, uTopColor, pow(max(h, 0.0001), 0.55));
          } else {
            col = mix(uHorizonColor, uBottomColor, clamp(-h * 3.5, 0.0, 1.0));
          }

          // Mie atmospheric glow & sun disc (safe positive base prevents NaN in bloom pass)
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0001);
          col += uSunColor * pow(sunDot, 10.0) * 0.42;
          col += uSunColor * pow(sunDot, 140.0) * 1.45;
          col += uSunColor * smoothstep(0.9985, 0.9996, sunDot) * 2.2;

          // Subtle soft high-altitude desert clouds
          if (h > 0.02 && uCloudiness > 0.01) {
            vec2 cuv = d.xz / (h + 0.18) * 1.8;
            float n = noise(cuv) * 0.6 + noise(cuv * 2.3 + 4.1) * 0.4;
            float cMask = smoothstep(0.55 - uCloudiness * 0.25, 0.85, n) * smoothstep(0.02, 0.25, h);
            vec3 cloudCol = mix(vec3(0.92, 0.9, 0.88), uSunColor, 0.35 + pow(sunDot, 3.0) * 0.45);
            col = mix(col, cloudCol, cMask * (0.28 + uCloudiness * 0.5));
          }

          // Stars at night
          if (uStarIntensity > 0.01 && h > 0.08) {
            float st = hash(floor(d.xz / (d.y + 0.01) * 140.0));
            if (st > 0.9965) {
              col += vec3(0.9, 0.94, 1.0) * uStarIntensity * smoothstep(0.08, 0.35, h);
            }
          }

          gl_FragColor = vec4(clamp(col, 0.0, 4.0), 1.0);
        }
      `,
    })
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // =========================================================================
  // 2. THREE-POINT OUTDOOR LIGHTING RIG (Single Shadow Caster for 60 FPS)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0xaad0f5, 0x8d6e4c, 0.95);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe7c2, 2.35);
  sunLight.position.set(120, 140, -160);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 360;
    const d = 48;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
  }
  group.add(sunLight, sunLight.target);

  const fillLight = new THREE.DirectionalLight(0x88b4e6, 0.45);
  fillLight.position.set(-100, 60, 80);
  group.add(fillLight);

  // =========================================================================
  // 3. BAHRAIN SHEIKH ISA BIN SALMAN HIGHWAY (Dual 4-lane curved loop)
  // Extend past loop ends (-4980..+180) so wrap seam is invisible!
  // =========================================================================
  const zStart = 180;
  const zEnd = -HIGHWAY_LOOP_LENGTH - 180;
  const segs = 340;

  const asphaltMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.asphaltMap,
      roughnessMap: textures.asphaltRoughnessMap,
      normalMap: textures.asphaltNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.86,
      metalness: 0.08,
      clearcoat: 0.0,
      clearcoatRoughness: 0.8,
      envMapIntensity: 0.7,
    })
  ) as THREE.MeshPhysicalMaterial;

  const shoulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.shoulderMap,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteBarrierMap,
      normalMap: textures.concreteNormalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: textures.concreteRoughnessMap,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  // Right carriageway (heading -Z, player's default carriageway)
  const rightRoadGeo = trackGeo(
    buildCurvedRibbonGeometry(
      zStart,
      zEnd,
      segs,
      MEDIAN_HALF_WIDTH,
      MEDIAN_HALF_WIDTH + CARRIAGEWAY_WIDTH,
      0,
      210,
      false
    )
  );
  const rightRoad = new THREE.Mesh(rightRoadGeo, asphaltMat);
  rightRoad.receiveShadow = true;
  group.add(rightRoad);

  // Left carriageway (oncoming, heading +Z)
  const leftRoadGeo = trackGeo(
    buildCurvedRibbonGeometry(
      zStart,
      zEnd,
      segs,
      -(MEDIAN_HALF_WIDTH + CARRIAGEWAY_WIDTH),
      -MEDIAN_HALF_WIDTH,
      0,
      210,
      false
    )
  );
  const leftRoad = new THREE.Mesh(leftRoadGeo, asphaltMat);
  leftRoad.receiveShadow = true;
  group.add(leftRoad);

  // Hard shoulders on both sides
  const rShGeo = trackGeo(
    buildCurvedRibbonGeometry(
      zStart,
      zEnd,
      segs,
      MEDIAN_HALF_WIDTH + CARRIAGEWAY_WIDTH,
      OUTER_BARRIER_OFFSET,
      -0.01,
      210,
      false
    )
  );
  const lShGeo = trackGeo(
    buildCurvedRibbonGeometry(
      zStart,
      zEnd,
      segs,
      -OUTER_BARRIER_OFFSET,
      -(MEDIAN_HALF_WIDTH + CARRIAGEWAY_WIDTH),
      -0.01,
      210,
      false
    )
  );
  const rSh = new THREE.Mesh(rShGeo, shoulderMat);
  const lSh = new THREE.Mesh(lShGeo, shoulderMat);
  rSh.receiveShadow = true;
  lSh.receiveShadow = true;
  group.add(rSh, lSh);

  // Median paved island
  const medIslandGeo = trackGeo(
    buildCurvedRibbonGeometry(zStart, zEnd, segs, -MEDIAN_HALF_WIDTH, MEDIAN_HALF_WIDTH, 0.05, 120, false)
  );
  const medIsland = new THREE.Mesh(medIslandGeo, concreteMat);
  medIsland.receiveShadow = true;
  group.add(medIsland);

  // Highway embankment / desert base right beneath the road
  const embGeo = trackGeo(
    buildCurvedRibbonGeometry(
      zStart,
      zEnd,
      segs,
      -OUTER_BARRIER_OFFSET - 34,
      OUTER_BARRIER_OFFSET + 34,
      -0.18,
      100,
      false
    )
  );
  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sandMap,
      normalMap: textures.sandNormalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: textures.sandRoughnessMap,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const embMesh = new THREE.Mesh(embGeo, sandMat);
  embMesh.receiveShadow = true;
  group.add(embMesh);

  // Central concrete Jersey Barrier + Outer guard walls
  const medBarrier = new THREE.Mesh(
    trackGeo(buildCurvedWallGeometry(zStart, zEnd, segs, 0, 0.95, 1.05)),
    concreteMat
  );
  medBarrier.castShadow = !isSoftwareGl;
  medBarrier.receiveShadow = true;
  group.add(medBarrier);

  const rightBarrier = new THREE.Mesh(
    trackGeo(buildCurvedWallGeometry(zStart, zEnd, segs, OUTER_BARRIER_OFFSET + 0.35, 0.7, 0.9)),
    concreteMat
  );
  const leftBarrier = new THREE.Mesh(
    trackGeo(buildCurvedWallGeometry(zStart, zEnd, segs, -OUTER_BARRIER_OFFSET - 0.35, 0.7, 0.9)),
    concreteMat
  );
  group.add(rightBarrier, leftBarrier);

  // Vast surrounding Bahrain desert ground plane extending past fog horizon
  const desertPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5800, 7600)), sandMat);
  desertPlane.rotation.x = -Math.PI / 2;
  desertPlane.position.set(0, -0.35, -HIGHWAY_LOOP_LENGTH * 0.5);
  desertPlane.receiveShadow = true;
  group.add(desertPlane);

  // Shimmering Arabian Gulf water on the eastern coastal flank!
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f5d78,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35,
    })
  );
  const gulfWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2400, 7600)), waterMat);
  gulfWater.rotation.x = -Math.PI / 2;
  gulfWater.position.set(1290, -0.15, -HIGHWAY_LOOP_LENGTH * 0.5);
  group.add(gulfWater);

  // Exit ramp turnoff apron near Seef District (visible wide side service road + traffic light)
  const exitMat = asphaltMat;
  for (const exitZ of [-920, -2850]) {
    const cx = roadCenterX(exitZ);
    const hy = roadHeightY(exitZ);
    const ramp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 0.25, 160)), exitMat);
    ramp.position.set(cx + OUTER_BARRIER_OFFSET + 14, hy - 0.16, exitZ);
    ramp.rotation.y = Math.atan(roadTangentDXDZ(exitZ)) - 0.16;
    group.add(ramp);
  }

  // =========================================================================
  // 4. TRAFFIC LIGHT GANTRIES, CROSSWALKS & SERVICE ROADS (Seef, Bahrain Bay, Juffair)
  // =========================================================================
  const trafficSignalMats = {
    red: trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 })) as THREE.MeshBasicMaterial,
    yellow: trackMat(new THREE.MeshBasicMaterial({ color: 0x332800 })) as THREE.MeshBasicMaterial,
    green: trackMat(new THREE.MeshBasicMaterial({ color: 0x062e16 })) as THREE.MeshBasicMaterial,
  };
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3f4650, metalness: 0.72, roughness: 0.36 }));
  const crosswalkTex = createCrosswalkTexture();
  createdTex.push(crosswalkTex);
  const crosswalkMat = trackMat(
    new THREE.MeshBasicMaterial({ map: crosswalkTex, transparent: true, opacity: 0.9, depthWrite: false })
  );
  const pavementMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9b9588, roughness: 0.94, metalness: 0.02 }));
  const junctionZs = [-920, -1980, -2850];
  for (const tz of junctionZs) {
    const cx = roadCenterX(tz);
    const ty = roadHeightY(tz);
    const yaw = Math.atan(roadTangentDXDZ(tz));
    // Traffic light gantry overlooking right carriageway + service road
    const tx = cx + OUTER_BARRIER_OFFSET + 3.2;
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 7.2, 20)), poleMat);
    pole.position.set(tx, ty + 3.6, tz);
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 0.22, 0.22)), poleMat);
    arm.position.set(tx - 3.6, ty + 6.9, tz);
    const box = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.58, 1.55, 0.48, 3, 0.08)), trackMat(new THREE.MeshStandardMaterial({ color: 0x16181c })));
    box.position.set(tx - 6.8, ty + 6.45, tz);
    const rLamp = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.17, 24)), trafficSignalMats.red);
    rLamp.position.set(tx - 6.8, ty + 6.9, tz + 0.25);
    const yLamp = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.17, 24)), trafficSignalMats.yellow);
    yLamp.position.set(tx - 6.8, ty + 6.45, tz + 0.25);
    const gLamp = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.17, 24)), trafficSignalMats.green);
    gLamp.position.set(tx - 6.8, ty + 6.0, tz + 0.25);
    // Secondary signal facing oncoming side
    const rBack = rLamp.clone(); rBack.position.z = tz - 0.25; rBack.rotation.y = Math.PI;
    const gBack = gLamp.clone(); gBack.position.z = tz - 0.25; gBack.rotation.y = Math.PI;
    group.add(pole, arm, box, rLamp, yLamp, gLamp, rBack, gBack);

    // Zebra pedestrian crosswalk on service junction
    const cross = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14.5, 4.2)), crosswalkMat);
    cross.rotation.x = -Math.PI / 2;
    cross.rotation.z = -yaw;
    cross.position.set(cx + MEDIAN_HALF_WIDTH + CARRIAGEWAY_WIDTH * 0.5, ty + 0.03, tz + 8);
    group.add(cross);

    // Connected cross-street & roundabout plaza on right flank
    const crossRoad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(110, 0.14, 18)), asphaltMat);
    crossRoad.position.set(cx + OUTER_BARRIER_OFFSET + 54, ty - 0.12, tz);
    crossRoad.rotation.y = yaw;
    group.add(crossRoad);
    if (tz === -920) {
      // Seef District roundabout plaza connected cleanly to cross street
      const rbOuter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(20, 20, 0.16, 52)), asphaltMat);
      rbOuter.position.set(cx + OUTER_BARRIER_OFFSET + 78, ty - 0.11, tz);
      const rbIsland = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.2, 7.6, 0.55, 44)), pavementMat);
      rbIsland.position.set(cx + OUTER_BARRIER_OFFSET + 78, ty + 0.12, tz);
      const rbMonument = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.8, 0.35, 20, 52)), trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e8eb, metalness: 0.55, roughness: 0.25 })));
      rbMonument.position.set(cx + OUTER_BARRIER_OFFSET + 78, ty + 3.2, tz);
      group.add(rbOuter, rbIsland, rbMonument);
    }
  }

  // Continuous paved city sidewalks flanking both outer shoulders
  for (const side of [-1, 1]) {
    const swGeo = trackGeo(
      buildCurvedRibbonGeometry(
        zStart,
        zEnd,
        segs,
        side > 0 ? OUTER_BARRIER_OFFSET + 0.8 : -OUTER_BARRIER_OFFSET - 5.4,
        side > 0 ? OUTER_BARRIER_OFFSET + 5.4 : -OUTER_BARRIER_OFFSET - 0.8,
        0.12,
        180,
        false
      )
    );
    const sw = new THREE.Mesh(swGeo, pavementMat);
    sw.receiveShadow = true;
    group.add(sw);
  }

  // Highway speed / traffic camera radar gantries
  for (const rz of [-620, -1480, -2420, -3380, -4120]) {
    const cx = roadCenterX(rz);
    const hy = roadHeightY(rz);
    const yaw = Math.atan(roadTangentDXDZ(rz));
    const camG = new THREE.Group();
    camG.position.set(cx, hy, rz);
    camG.rotation.y = yaw;
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 18)), poleMat);
    post.position.set(OUTER_BARRIER_OFFSET + 1.1, 3.1, 0);
    const radarBox = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.65, 0.45, 0.5, 3, 0.06)), trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })));
    radarBox.position.set(OUTER_BARRIER_OFFSET + 0.4, 5.9, 0);
    const flashLens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.12, 22)), trackMat(new THREE.MeshBasicMaterial({ color: 0x1e293b })));
    flashLens.position.set(OUTER_BARRIER_OFFSET + 0.4, 5.9, 0.26);
    camG.add(post, radarBox, flashLens);
    group.add(camG);
  }

  // Bilingual Arabic/English Bahrain Regulatory & Warning Signs (all 10 types)
  const regSigns: { z: number; kind: RegulatorySignKind; ar: string; en: string; val?: string }[] = [
    { z: -260, kind: 'speed_limit', ar: 'الحد الأقصى للسرعة', en: 'SPEED LIMIT', val: '100' },
    { z: -780, kind: 'roundabout', ar: 'دوار', en: 'ROUNDABOUT' },
    { z: -875, kind: 'pedestrian', ar: 'معبر مشاة', en: 'PEDESTRIAN CROSSING' },
    { z: -905, kind: 'stop', ar: 'قف', en: 'STOP' },
    { z: -1020, kind: 'speed_limit', ar: 'الحد الأقصى للسرعة', en: 'SPEED LIMIT', val: '80' },
    { z: -1240, kind: 'no_parking', ar: 'ممنوع الوقوف', en: 'NO PARKING' },
    { z: -1580, kind: 'merging', ar: 'دمج حركة المرور', en: 'MERGING TRAFFIC' },
    { z: -1790, kind: 'road_works', ar: 'أعمال طرق', en: 'ROAD WORKS' },
    { z: -1940, kind: 'give_way', ar: 'أعط الأولوية', en: 'GIVE WAY' },
    { z: -2060, kind: 'no_entry', ar: 'ممنوع الدخول', en: 'NO ENTRY' },
    { z: -2680, kind: 'school_zone', ar: 'منطقة مدارس', en: 'SCHOOL ZONE' },
    { z: -2730, kind: 'speed_limit', ar: 'الحد الأقصى للسرعة', en: 'SPEED LIMIT', val: '60' },
    { z: -3720, kind: 'speed_limit', ar: 'الحد الأقصى للسرعة', en: 'SPEED LIMIT', val: '120' },
  ];
  for (const rs of regSigns) {
    const cx = roadCenterX(rs.z);
    const hy = roadHeightY(rs.z);
    const yaw = Math.atan(roadTangentDXDZ(rs.z));
    const sTex = createRegulatorySignTexture(rs.kind, rs.ar, rs.en, rs.val);
    createdTex.push(sTex);
    const sMat = trackMat(new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.35, metalness: 0.1 }));
    const sg = new THREE.Group();
    sg.position.set(cx, hy, rs.z);
    sg.rotation.y = yaw;
    const sPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 3.6, 16)), poleMat);
    sPost.position.set(OUTER_BARRIER_OFFSET + 1.2, 1.8, 0);
    const sBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 1.44, 0.08)), sMat);
    sBoard.position.set(OUTER_BARRIER_OFFSET + 1.2, 3.7, 0);
    sg.add(sPost, sBoard);
    group.add(sg);
  }

  // 2 Bahrain Traffic Police Checkpoints with cones & flashing red/blue cruiser lightbars
  const policeRedMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff1e2a })) as THREE.MeshBasicMaterial;
  const policeBlueMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1e88ff })) as THREE.MeshBasicMaterial;
  const policeBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.28, metalness: 0.35 }));
  const policeNavyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f2744, roughness: 0.32, metalness: 0.4 }));
  const coneOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xff5a00, roughness: 0.6 }));
  const coneGeoInst = trackGeo(new THREE.ConeGeometry(0.22, 0.68, 20));
  const coneMatrices: THREE.Matrix4[] = [];
  for (const cpZ of [-1180, -3040]) {
    const cx = roadCenterX(cpZ);
    const hy = roadHeightY(cpZ);
    const yaw = Math.atan(roadTangentDXDZ(cpZ));
    const cpG = new THREE.Group();
    cpG.position.set(cx, hy, cpZ);
    cpG.rotation.y = yaw;
    cpG.updateMatrixWorld(true);

    // Checkpoint tent/kiosk & sign on shoulder
    const booth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 2.7, 3.4)), policeNavyMat);
    booth.position.set(OUTER_BARRIER_OFFSET + 3.2, 1.35, 0);
    cpG.add(booth);

    // Collect hazard cones for instanced batch
    for (let k = -3; k <= 3; k++) {
      const m = new THREE.Matrix4();
      const localM = new THREE.Matrix4().makeTranslation(OUTER_BARRIER_OFFSET - 0.6, 0.34, k * 4.2);
      m.multiplyMatrices(cpG.matrixWorld, localM);
      coneMatrices.push(m);
    }

    // Parked Bahrain Police SUV cruiser with flashing roof lightbar
    const cruiser = new THREE.Group();
    cruiser.position.set(OUTER_BARRIER_OFFSET - 1.3, 0.05, 3.5);
    cruiser.rotation.y = -0.25;
    const cBody = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(1.98, 0.92, 4.9, 3, 0.14)), policeBodyMat);
    cBody.position.y = 0.85;
    const cStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.02, 0.24, 4.86)), policeNavyMat);
    cStripe.position.y = 0.88;
    const cCab = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(1.74, 0.72, 2.9, 3, 0.12)), policeNavyMat);
    cCab.position.set(0, 1.62, 0.25);
    const lRed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.26)), policeRedMat);
    lRed.position.set(-0.32, 2.08, 0.1);
    const lBlue = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.26)), policeBlueMat);
    lBlue.position.set(0.32, 2.08, 0.1);
    cruiser.add(cBody, cStripe, cCab, lRed, lBlue);
    cpG.add(cruiser);
    group.add(cpG);
  }
  if (coneMatrices.length > 0) {
    const coneInst = new THREE.InstancedMesh(coneGeoInst, coneOrangeMat, coneMatrices.length);
    coneMatrices.forEach((m, i) => coneInst.setMatrixAt(i, m));
    coneInst.computeBoundingSphere();
    group.add(coneInst);
  }

  // =========================================================================
  // 5. BAHRAIN STREETLIGHTS (Central median twin-arm poles — InstancedMesh)
  // =========================================================================
  const lampSpacing = 52;
  const lampCount = Math.floor(HIGHWAY_LOOP_LENGTH / lampSpacing);
  const lampPoleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.17, 10.5, 14));
  const lampPoleInst = new THREE.InstancedMesh(lampPoleGeo, poleMat, lampCount);
  const lampArmGeo = trackGeo(new THREE.BoxGeometry(7.2, 0.18, 0.18));
  const lampArmInst = new THREE.InstancedMesh(lampArmGeo, poleMat, lampCount);

  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffefc9,
      emissive: 0xffc766,
      emissiveIntensity: 0.2,
    })
  );
  const bulbGeo = trackGeo(new RoundedBoxGeometry(1.1, 0.12, 0.36, 2, 0.04));
  const bulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampCount * 2);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < lampCount; i++) {
    const z = -i * lampSpacing;
    const cx = roadCenterX(z);
    const hy = roadHeightY(z);
    const yaw = Math.atan(roadTangentDXDZ(z));
    dummy.position.set(cx, hy + 5.25, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, hy + 10.4, z);
    dummy.updateMatrix();
    lampArmInst.setMatrixAt(i, dummy.matrix);

    for (let s = 0; s < 2; s++) {
      const off = s === 0 ? -3.1 : 3.1;
      dummy.position.set(cx + Math.cos(yaw) * off, hy + 10.28, z - Math.sin(yaw) * off);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i * 2 + s, dummy.matrix);
    }
  }
  lampPoleInst.computeBoundingSphere();
  lampArmInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  group.add(lampPoleInst, lampArmInst, bulbInst);

  // =========================================================================
  // 6. OVERHEAD BILINGUAL ARABIC/ENGLISH BAHRAIN HIGHWAY SIGNS
  // =========================================================================
  const signConfigs = [
    { z: -380, en: 'MANAMA · SEEF DISTRICT', ar: 'المنامة · ضاحية السيف', sub: 'SHEIKH ISA BIN SALMAN HWY   2.0 km', exit: 'EXIT 12' },
    { z: -1150, en: 'BAHRAIN FINANCIAL HARBOUR', ar: 'مرفأ البحرين المالي', sub: 'KING FAISAL CORNICHE   1.2 km', exit: 'EXIT 14' },
    { z: -1950, en: 'KING FAHD CAUSEWAY', ar: 'جسر الملك فهد', sub: 'SAUDI ARABIA · SAAR   14 km', exit: 'EXIT 18' },
    { z: -2780, en: 'RIFFA · SITRA · ISA TOWN', ar: 'الرفاع · سترة · مدينة عيسى', sub: 'SOUTHBOUND INTERCHANGE   800 m', exit: 'EXIT 21' },
    { z: -3620, en: 'BAHRAIN INT. AIRPORT', ar: 'مطار البحرين الدولي', sub: 'MUHARRAQ · AL HADD   9.5 km', exit: 'EXIT 25' },
    { z: -4350, en: 'AL BUDAIYA · JANABIYAH', ar: 'البديع · الجنبية', sub: 'WESTBOUND CORRIDOR   500 m', exit: 'EXIT 29' },
  ];

  const gantryMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c6470, metalness: 0.78, roughness: 0.35 }));
  signConfigs.forEach((sc) => {
    const cx = roadCenterX(sc.z);
    const hy = roadHeightY(sc.z);
    const yaw = Math.atan(roadTangentDXDZ(sc.z));
    const gantry = new THREE.Group();
    gantry.position.set(cx, hy, sc.z);
    gantry.rotation.y = yaw;

    // Two support columns on either side of right carriageway
    const pLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 8.6, 0.55)), gantryMat);
    pLeft.position.set(MEDIAN_HALF_WIDTH - 0.5, 4.3, 0);
    const pRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 8.6, 0.55)), gantryMat);
    pRight.position.set(OUTER_BARRIER_OFFSET + 0.8, 4.3, 0);
    const truss = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(CARRIAGEWAY_WIDTH + SHOULDER_WIDTH + 2.4, 0.7, 0.65)), gantryMat);
    truss.position.set(MEDIAN_HALF_WIDTH + (CARRIAGEWAY_WIDTH + SHOULDER_WIDTH) * 0.5, 8.2, 0);

    const signTex = createBahrainSignTexture(sc.en, sc.ar, sc.sub, sc.exit);
    createdTex.push(signTex);
    const signMat = trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42, metalness: 0.1 }));
    const signBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.6, 3.2, 0.25)), signMat);
    signBoard.position.set(MEDIAN_HALF_WIDTH + CARRIAGEWAY_WIDTH * 0.5, 7.6, 0.42);
    gantry.add(pLeft, pRight, truss, signBoard);
    group.add(gantry);
  });

  // Highway concrete overpass bridges (instanced deck, parapets & piers)
  {
    const bridgeZs = [-720, -1620, -2520, -3420, -4220];
    const bUnitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const bridgeInst = new THREE.InstancedMesh(bUnitBox, concreteMat, bridgeZs.length * 5);
    bridgeInst.castShadow = !isSoftwareGl;
    bridgeInst.receiveShadow = true;
    const bDummy = new THREE.Object3D();
    const bParent = new THREE.Matrix4();
    const bLocal = new THREE.Matrix4();
    const bWorld = new THREE.Matrix4();
    let bi = 0;
    const parts: [number, number, number, number, number, number][] = [
      [0, 8.8, 0, 64, 1.5, 11],
      [0, 9.8, 5.2, 64, 1.1, 0.55],
      [0, 9.8, -5.2, 64, 1.1, 0.55],
      [-OUTER_BARRIER_OFFSET - 3.5, 4.4, 0, 2.4, 9, 4.2],
      [OUTER_BARRIER_OFFSET + 3.5, 4.4, 0, 2.4, 9, 4.2],
    ];
    for (const bz of bridgeZs) {
      bDummy.position.set(roadCenterX(bz), roadHeightY(bz), bz);
      bDummy.rotation.set(0, Math.atan(roadTangentDXDZ(bz)), 0);
      bDummy.scale.set(1, 1, 1);
      bDummy.updateMatrix();
      bParent.copy(bDummy.matrix);
      for (const [px, py, pz, sx, sy, sz] of parts) {
        bDummy.position.set(px, py, pz);
        bDummy.rotation.set(0, 0, 0);
        bDummy.scale.set(sx, sy, sz);
        bDummy.updateMatrix();
        bLocal.copy(bDummy.matrix);
        bWorld.multiplyMatrices(bParent, bLocal);
        bridgeInst.setMatrixAt(bi++, bWorld);
      }
    }
    bridgeInst.computeBoundingSphere();
    group.add(bridgeInst);
  }

  // =========================================================================
  // 7. ICONIC BAHRAIN ARCHITECTURE & SKYLINE
  // =========================================================================
  const buildingGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.buildingGlassMap,
      normalMap: textures.buildingGlassNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      emissiveMap: textures.buildingGlassEmissiveMap,
      emissive: new THREE.Color(0xffdfa8),
      emissiveIntensity: 0.15,
      roughness: 0.16,
      metalness: 0.78,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    })
  );

  const limestoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.buildingLimestoneMap,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  const whiteTowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e8eb,
      roughness: 0.35,
      metalness: 0.25,
    })
  );

  // ICONIC BAHRAIN WORLD TRADE CENTER (Twin sail towers + 3 spinning wind turbines!)
  const wtcTurbines: THREE.Group[] = [];
  const wtcGroup = new THREE.Group();
  const wtcZ = -1320;
  wtcGroup.position.set(roadCenterX(wtcZ) + 125, 0, wtcZ);
  wtcGroup.rotation.y = -0.35;

  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(28, 0);
  sailShape.quadraticCurveTo(22, 95, 4, 210);
  sailShape.lineTo(0, 210);
  sailShape.closePath();
  const sailGeo = trackGeo(new THREE.ExtrudeGeometry(sailShape, { depth: 18, curveSegments: 28, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.35, bevelSegments: 3 }));
  sailGeo.translate(0, 0, -9);

  const leftSail = new THREE.Mesh(sailGeo, buildingGlassMat);
  leftSail.position.set(-46, 0, 0);
  leftSail.scale.set(-1, 1, 1);
  const rightSail = new THREE.Mesh(sailGeo, buildingGlassMat);
  rightSail.position.set(46, 0, 0);

  // Podium base
  const wtcPodium = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(108, 22, 34)), limestoneMat);
  wtcPodium.position.set(0, 11, 0);
  wtcGroup.add(leftSail, rightSail, wtcPodium);

  // 3 connecting bridges + spinning wind turbines!
  for (const ty of [68, 116, 162]) {
    const span = ty === 68 ? 64 : ty === 116 ? 50 : 34;
    const bridgeBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(span, 3.2, 3.5)), whiteTowerMat);
    bridgeBeam.position.set(0, ty, 0);
    wtcGroup.add(bridgeBeam);

    const turbine = new THREE.Group();
    turbine.position.set(0, ty, 3.2);
    const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 1.6, 3.4, 22)), whiteTowerMat);
    hub.rotation.x = Math.PI / 2;
    turbine.add(hub);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(1.2, 14, 0.4, 2, 0.08)), whiteTowerMat);
      const a = (b / 3) * Math.PI * 2;
      blade.position.set(Math.sin(a) * 7, Math.cos(a) * 7, 0);
      blade.rotation.z = -a;
      turbine.add(blade);
    }
    wtcGroup.add(turbine);
    wtcTurbines.push(turbine);
  }
  group.add(wtcGroup);

  // BAHRAIN FINANCIAL HARBOUR (Dual sleek curved towers + waterfront podium)
  const bfhZ = -1520;
  const bfhGroup = new THREE.Group();
  bfhGroup.position.set(roadCenterX(bfhZ) + 150, 0, bfhZ);
  const bfhPodium = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(92, 16, 36)), whiteTowerMat);
  bfhPodium.position.set(0, 8, 0);
  bfhGroup.add(bfhPodium);
  for (const ox of [-26, 26]) {
    const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(14, 18, 200, 32)), buildingGlassMat);
    tower.position.set(ox, 100, 0);
    const crown = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(14, 34, 32)), whiteTowerMat);
    crown.position.set(ox, 217, 0);
    bfhGroup.add(tower, crown);
  }
  group.add(bfhGroup);

  // Additional distinct architectural facade materials (zero repetitive identical boxes!)
  const fTeal = createBuildingFacadeTextures('glass_teal', 101);
  const fGold = createBuildingFacadeTextures('glass_gold', 202);
  const fRes = createBuildingFacadeTextures('residential_balcony', 303);
  const fDark = createBuildingFacadeTextures('modern_dark', 404);
  const fMall = createBuildingFacadeTextures('mall_limestone', 505);
  createdTex.push(
    fTeal.map, fTeal.emissiveMap, fGold.map, fGold.emissiveMap,
    fRes.map, fRes.emissiveMap, fDark.map, fDark.emissiveMap,
    fMall.map, fMall.emissiveMap
  );
  const glassTealMat = trackMat(new THREE.MeshStandardMaterial({ map: fTeal.map, emissiveMap: fTeal.emissiveMap, emissive: 0xffdfab, emissiveIntensity: 0.14, roughness: 0.16, metalness: 0.72 }));
  const glassGoldMat = trackMat(new THREE.MeshStandardMaterial({ map: fGold.map, emissiveMap: fGold.emissiveMap, emissive: 0xffe0ad, emissiveIntensity: 0.14, roughness: 0.2, metalness: 0.7 }));
  const resBalconyMat = trackMat(new THREE.MeshStandardMaterial({ map: fRes.map, emissiveMap: fRes.emissiveMap, emissive: 0xffd599, emissiveIntensity: 0.12, roughness: 0.72, metalness: 0.08 }));
  const modernDarkMat = trackMat(new THREE.MeshStandardMaterial({ map: fDark.map, emissiveMap: fDark.emissiveMap, emissive: 0xcfe4ff, emissiveIntensity: 0.16, roughness: 0.18, metalness: 0.78 }));
  const mallMat = trackMat(new THREE.MeshStandardMaterial({ map: fMall.map, emissiveMap: fMall.emissiveMap, emissive: 0xffe4ad, emissiveIntensity: 0.22, roughness: 0.65, metalness: 0.12 }));
  const nightWindowMats = [buildingGlassMat, glassTealMat, glassGoldMat, resBalconyMat, modernDarkMat, mallMat];

  // Helper to create illuminated Arabic + English Bahrain storefront signs
  const signMats: THREE.MeshStandardMaterial[] = [];
  const makeSignMat = (en: string, ar: string, bg: string, accent: string, text = '#ffffff') => {
    const tex = createBahrainStoreSignTexture(en, ar, bg, accent, text);
    createdTex.push(tex);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.35 })
    ) as THREE.MeshStandardMaterial;
    signMats.push(mat);
    return mat;
  };

  // BAHRAIN BAY ICONIC H-TOWER (Inspired by Four Seasons Bahrain Bay)
  const bayZ = -1120;
  const bayGroup = new THREE.Group();
  bayGroup.position.set(roadCenterX(bayZ) + 128, 0, bayZ);
  bayGroup.rotation.y = -0.25;
  const legL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 175, 22)), whiteTowerMat);
  legL.position.set(-24, 87.5, 0);
  const legR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 175, 22)), whiteTowerMat);
  legR.position.set(24, 87.5, 0);
  const core = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36, 138, 18)), glassTealMat);
  core.position.set(0, 74, 0);
  const crownDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(64, 8, 26)), whiteTowerMat);
  crownDeck.position.set(0, 146, 0);
  const baySign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(24, 7.5)), makeSignMat('BAHRAIN BAY HOTEL', 'فندق خليج البحرين', '#0b1e33', '#d4a64a'));
  baySign.position.set(0, 18, -11.5);
  baySign.rotation.y = Math.PI;
  bayGroup.add(legL, legR, core, crownDeck, baySign);
  group.add(bayGroup);

  // SEEF MALL & CITY CENTRE BAHRAIN (Shopping Malls with glowing signs & parking decks)
  const mallSpecs = [
    { z: -480, side: -1, dist: 62, en: 'SEEF MALL BAHRAIN', ar: 'مجمع السيف البحرين', bg: '#162844', acc: '#e0a938' },
    { z: -760, side: 1, dist: 68, en: 'CITY CENTRE BAHRAIN', ar: 'سيتي سنتر البحرين', bg: '#0d314d', acc: '#ce1126' },
  ];
  for (const ms of mallSpecs) {
    const mz = ms.z;
    const mg = new THREE.Group();
    mg.position.set(roadCenterX(mz) + ms.side * ms.dist, roadHeightY(mz) - 0.3, mz);
    mg.rotation.y = Math.atan(roadTangentDXDZ(mz));
    const hall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(46, 18, 92)), mallMat);
    hall.position.y = 9;
    const atrium = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(14, 16, 7, 36)), glassTealMat);
    atrium.position.set(0, 21, 0);
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 1.2, 34)), whiteTowerMat);
    canopy.position.set(ms.side > 0 ? -26 : 26, 6.2, 0);
    const mSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(24, 7.5)), makeSignMat(ms.en, ms.ar, ms.bg, ms.acc));
    mSign.position.set(ms.side > 0 ? -23.5 : 23.5, 14.5, 0);
    mSign.rotation.y = ms.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    mg.add(hall, atrium, canopy, mSign);
    group.add(mg);
  }

  // BAPCO-STYLE PETROL STATIONS (Illuminated canopies, pumps, store & service aprons)
  const canopyGlowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5e0, emissiveIntensity: 0.75, roughness: 0.2 }));
  const bapcoRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc91627, roughness: 0.35 }));
  const pumpMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
  for (const pz of [-310, -2140]) {
    const pg = new THREE.Group();
    const px = roadCenterX(pz) + OUTER_BARRIER_OFFSET + 20;
    const py = roadHeightY(pz) - 0.1;
    pg.position.set(px, py, pz);
    pg.rotation.y = Math.atan(roadTangentDXDZ(pz));
    const apron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 0.12, 46)), asphaltMat);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(18, 1.1, 24)), whiteTowerMat);
    roof.position.set(-2, 5.8, 0);
    const fascia = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(18.3, 0.45, 24.3)), bapcoRedMat);
    fascia.position.set(-2, 6.2, 0);
    const under = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.8, 0.15, 22.8)), canopyGlowMat);
    under.position.set(-2, 5.18, 0);
    for (const [cxOff, czOff] of [[-7, -8], [3, -8], [-7, 8], [3, 8]]) {
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 5.4, 20)), whiteTowerMat);
      col.position.set(cxOff, 2.7, czOff);
      pg.add(col);
    }
    for (const dz of [-4.5, 4.5]) {
      const island = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.25, 5.2)), pavementMat);
      island.position.set(-2, 0.16, dz);
      const pump = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.9, 1.8, 1.1, 2, 0.08)), pumpMat);
      pump.position.set(-2, 1.1, dz);
      pg.add(island, pump);
    }
    const shop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9, 4.6, 18)), mallMat);
    shop.position.set(9.5, 2.3, 0);
    const fSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14, 4.2)), makeSignMat('BAHRAIN FUEL · 24H', 'محطة وقود البحرين', '#a8101f', '#1c69d4'));
    fSign.position.set(-11.2, 6.2, 0);
    fSign.rotation.y = -Math.PI / 2;
    pg.add(apron, roof, fascia, under, shop, fSign);
    group.add(pg);
  }

  // LUXURY BMW / EURO MOTORS CAR DEALERSHIP SHOWROOM
  {
    const dz = -610;
    const dg = new THREE.Group();
    dg.position.set(roadCenterX(dz) + OUTER_BARRIER_OFFSET + 28, roadHeightY(dz) - 0.1, dz);
    dg.rotation.y = Math.atan(roadTangentDXDZ(dz));
    const showroom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 9.5, 38)), glassTealMat);
    showroom.position.y = 4.75;
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24.6, 1.8, 38.6)), whiteTowerMat);
    frame.position.y = 9.8;
    const dSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(18, 5.5)), makeSignMat('BAHRAIN MOTORS · BMW', 'معرض البحرين للسيارات', '#0c1626', '#1c69d4'));
    dSign.position.set(-12.4, 9.8, 0);
    dSign.rotation.y = -Math.PI / 2;
    dg.add(showroom, frame, dSign);
    group.add(dg);
  }

  // MULTI-STOREY PARKING BUILDINGS (Slatted open concrete decks!)
  for (const pkz of [-1680, -3280]) {
    const pkg = new THREE.Group();
    const side = pkz === -1680 ? -1 : 1;
    pkg.position.set(roadCenterX(pkz) + side * 46, roadHeightY(pkz) - 0.2, pkz);
    pkg.rotation.y = Math.atan(roadTangentDXDZ(pkz));
    for (let fl = 0; fl < 4; fl++) {
      const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 0.85, 42)), concreteMat);
      slab.position.y = fl * 3.8 + 0.4;
      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24.4, 1.15, 42.4)), trackMat(new THREE.MeshStandardMaterial({ color: 0x3a404a, roughness: 0.7 })));
      rail.position.y = fl * 3.8 + 1.4;
      pkg.add(slab, rail);
    }
    const pSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9, 3.2)), makeSignMat('PARKING P', 'موقف سيارات', '#1c69d4', '#facc15'));
    pSign.position.set(side > 0 ? -12.3 : 12.3, 14.5, 0);
    pSign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    pkg.add(pSign);
    group.add(pkg);
  }

  // SCHOOLS & JUFFAIR CAFE STRIP (ground-floor restaurants/cafes with glowing Arabic/English signs)
  const cafeList = [
    { z: -2600, en: 'KARAK & GRILL CAFE', ar: 'كافيه كرك ومشاوي', bg: '#241a10', acc: '#f59e0b' },
    { z: -2720, en: 'AL FATEH SCHOOL', ar: 'مدرسة الفاتح', bg: '#13314d', acc: '#22c55e' },
    { z: -2960, en: 'JUFFAIR RESIDENCE', ar: 'أبراج الجفير', bg: '#182438', acc: '#38bdf8' },
    { z: -3480, en: 'SAAR BISTRO & COFFEE', ar: 'مطعم ومقهى سار', bg: '#2b191d', acc: '#ef4444' },
  ];
  for (const cf of cafeList) {
    const cg = new THREE.Group();
    cg.position.set(roadCenterX(cf.z) - 48, roadHeightY(cf.z) - 0.2, cf.z);
    cg.rotation.y = Math.atan(roadTangentDXDZ(cf.z));
    const bldg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(22, cf.en.includes('SCHOOL') ? 10 : 28, 34)),
      cf.en.includes('SCHOOL') ? mallMat : resBalconyMat
    );
    bldg.position.y = cf.en.includes('SCHOOL') ? 5 : 14;
    const storeSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(16, 4.8)), makeSignMat(cf.en, cf.ar, cf.bg, cf.acc));
    storeSign.position.set(11.3, 4.8, 0);
    storeSign.rotation.y = Math.PI / 2;
    cg.add(bldg, storeSign);
    group.add(cg);
  }

  // CONSTRUCTION SITES WITH ROTATING YELLOW TOWER CRANES
  const craneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.35 }));
  const craneJibs: THREE.Group[] = [];
  for (const cz of [-1820, -3860]) {
    const side = cz === -1820 ? -1 : 1;
    const cg = new THREE.Group();
    cg.position.set(roadCenterX(cz) + side * 66, 0, cz);
    const coreB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20, 42, 22)), concreteMat);
    coreB.position.y = 21;
    const mast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 68, 2.6)), craneMat);
    mast.position.set(14, 34, 8);
    const jibPivot = new THREE.Group();
    jibPivot.position.set(14, 68, 8);
    const jib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(46, 1.8, 2.0)), craneMat);
    jib.position.set(14, 0, 0);
    const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7, 3.2, 3.2)), concreteMat);
    counter.position.set(-10, 0.4, 0);
    jibPivot.add(jib, counter);
    craneJibs.push(jibPivot);
    const fence = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36, 2.2, 38)), bapcoRedMat);
    fence.position.set(4, 1.1, 0);
    fence.visible = false; // replaced by clean perimeter strip below
    cg.add(coreB, mast, jibPivot);
    group.add(cg);
  }

  // ROADSIDE ADVERTISING BILLBOARDS (Arabic/English Gulf highway ads)
  const billboardData = [
    { z: -290, h: 'VISIT BAHRAIN', s: 'Pearl of the Arabian Gulf', a: '#0f2744', b: '#1c69d4' },
    { z: -1020, h: 'BAHRAIN GP', s: 'Sakhir International Circuit', a: '#4f0c14', b: '#ce1126' },
    { z: -1860, h: 'MANAMA LIVING', s: 'Luxury Bayfront Residences', a: '#102e28', b: '#0d725b' },
    { z: -2700, h: 'BMW M4 CSL', s: '550 PS · Built for the Track', a: '#15181e', b: '#1c69d4' },
    { z: -3560, h: 'SEEF SHOPPING', s: 'Over 350 Global Brands', a: '#2b1b0e', b: '#c27b1a' },
  ];
  for (const bb of billboardData) {
    const cx = roadCenterX(bb.z) + OUTER_BARRIER_OFFSET + 8.2;
    const hy = roadHeightY(bb.z);
    const bTex = createBillboardTexture(bb.h, bb.s, bb.a, bb.b);
    createdTex.push(bTex);
    const bMat = trackMat(new THREE.MeshStandardMaterial({ map: bTex, emissiveMap: bTex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3 }));
    signMats.push(bMat as THREE.MeshStandardMaterial);
    const bGroup = new THREE.Group();
    bGroup.position.set(cx, hy, bb.z);
    bGroup.rotation.y = Math.atan(roadTangentDXDZ(bb.z)) - 0.14;
    const bPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.45, 11.5, 20)), poleMat);
    bPost.position.y = 5.75;
    const bBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.5, 5.0, 0.45)), bMat);
    bBoard.position.y = 12.2;
    bGroup.add(bPost, bBoard);
    group.add(bGroup);
  }

  // BUS STOP SHELTERS along service pavement (instanced)
  {
    const busStopZs = [-560, -1380, -2340, -3180];
    const sBackInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.15, 2.7, 5.2)), glassTealMat, busStopZs.length);
    const sTopInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(2.4, 0.18, 5.6)), bapcoRedMat, busStopZs.length);
    const sBenchInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.65, 0.48, 3.8)), poleMat, busStopZs.length);
    const sd = new THREE.Object3D();
    const sp = new THREE.Matrix4();
    const sl = new THREE.Matrix4();
    const sw = new THREE.Matrix4();
    busStopZs.forEach((bz, idx) => {
      sd.position.set(roadCenterX(bz) + OUTER_BARRIER_OFFSET + 3.4, roadHeightY(bz) + 0.1, bz);
      sd.rotation.set(0, Math.atan(roadTangentDXDZ(bz)), 0);
      sd.scale.set(1, 1, 1);
      sd.updateMatrix();
      sp.copy(sd.matrix);

      sd.rotation.set(0, 0, 0);
      sd.position.set(1.1, 1.35, 0);
      sd.updateMatrix();
      sl.copy(sd.matrix);
      sw.multiplyMatrices(sp, sl);
      sBackInst.setMatrixAt(idx, sw);

      sd.position.set(0.2, 2.75, 0);
      sd.updateMatrix();
      sl.copy(sd.matrix);
      sw.multiplyMatrices(sp, sl);
      sTopInst.setMatrixAt(idx, sw);

      sd.position.set(0.6, 0.35, 0);
      sd.updateMatrix();
      sl.copy(sd.matrix);
      sw.multiplyMatrices(sp, sl);
      sBenchInst.setMatrixAt(idx, sw);
    });
    [sBackInst, sTopInst, sBenchInst].forEach((m) => m.computeBoundingSphere());
    group.add(sBackInst, sTopInst, sBenchInst);
  }

  // Dense Manama skyline, Juffair balcony apartments, hotels & limestone villa neighborhoods (GPU InstancedMesh pools!)
  const rng = (() => {
    let s = 4242;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  })();

  const rooftops: KitbashPlacement[] = [];
  const towerMats = [buildingGlassMat, glassTealMat, glassGoldMat, modernDarkMat, resBalconyMat];
  const unitBldgBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitTowerCylGeo = trackGeo(new THREE.CylinderGeometry(0.88, 1, 1, 28));
  const unitCrownCylGeo = trackGeo(new THREE.CylinderGeometry(0.65, 0.9, 5, 28));

  const boxMatsByTowerMat = new Map<THREE.Material, THREE.Matrix4[]>();
  const cylMatsByTowerMat = new Map<THREE.Material, THREE.Matrix4[]>();
  const whiteBoxMats: THREE.Matrix4[] = [];
  const whiteCylMats: THREE.Matrix4[] = [];
  const limestoneBoxMats: THREE.Matrix4[] = [];
  towerMats.forEach((m) => {
    boxMatsByTowerMat.set(m, []);
    cylMatsByTowerMat.set(m, []);
  });

  const pushMatrix = (arr: THREE.Matrix4[], px: number, py: number, pz: number, sx: number, sy: number, sz: number, ry = 0) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    arr.push(dummy.matrix.clone());
  };

  for (let i = 0; i < 118; i++) {
    const z = -90 - rng() * (HIGHWAY_LOOP_LENGTH - 180);
    const side = rng() > 0.45 ? 1 : -1;
    const dist = 54 + rng() * 190;
    const x = roadCenterX(z) + side * dist;
    const inCityCore = Math.abs(z + 1350) < 1250 || Math.abs(z + 2800) < 650;
    const isSkyscraper = inCityCore ? rng() > 0.25 : rng() > 0.62;

    if (isSkyscraper) {
      const w = 16 + rng() * 24;
      const d = 16 + rng() * 24;
      const h = (inCityCore ? 60 : 34) + rng() * (inCityCore ? 140 : 65);
      const tMat = towerMats[Math.floor(rng() * towerMats.length)];
      const shapeRoll = rng();
      if (shapeRoll < 0.35) {
        // Stepped modern tower with recessed upper tier
        const arr = boxMatsByTowerMat.get(tMat)!;
        pushMatrix(arr, x, h * 0.31 - 0.3, z, w, h * 0.62, d);
        pushMatrix(arr, x, h * 0.81 - 0.3, z, w * 0.72, h * 0.38, d * 0.72);
        pushMatrix(whiteBoxMats, x, h + 6.5, z, w * 0.16, 14, d * 0.16);
        rooftops.push({ x, y: h - 0.3, z, w: w * 0.72, d: d * 0.72, hasHelipad: i % 11 === 0 });
      } else if (shapeRoll < 0.62) {
        // Sleek cylindrical glass office tower
        const r = Math.min(w, d) * 0.48;
        const arr = cylMatsByTowerMat.get(tMat)!;
        pushMatrix(arr, x, h * 0.5 - 0.3, z, r, h, r);
        pushMatrix(whiteCylMats, x, h + 2.2, z, r, 1, r);
        rooftops.push({ x, y: h + 4.4, z, w: r * 1.1, d: r * 1.1, hasHelipad: i % 9 === 0 });
      } else {
        // Residential/hotel block with cantilevered rooftop cap
        const ry = rng() * 0.35 - 0.175;
        const arr = boxMatsByTowerMat.get(tMat)!;
        pushMatrix(arr, x, h * 0.5 - 0.3, z, w, h, d, ry);
        pushMatrix(whiteBoxMats, x, h + 1.1, z, w * 1.04, 3.2, d * 1.04, ry);
        rooftops.push({ x, y: h + 2.6, z, w, d, hasHelipad: i % 13 === 0 });
      }
    } else {
      // Bahraini sandstone residential villa + courtyard wall
      const w = 13 + rng() * 14;
      const d = 13 + rng() * 14;
      const h = 7 + rng() * 11;
      const arr = i % 2 === 0 ? boxMatsByTowerMat.get(resBalconyMat)! : limestoneBoxMats;
      pushMatrix(arr, x, h * 0.5 - 0.3, z, w, h, d);
      pushMatrix(limestoneBoxMats, x, 0.9, z, w + 5, 2.4, d + 5);
    }
  }

  const flushInstanced = (geo: THREE.BufferGeometry, mat: THREE.Material, matsList: THREE.Matrix4[]) => {
    if (matsList.length === 0) return;
    const im = new THREE.InstancedMesh(geo, mat, matsList.length);
    matsList.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.computeBoundingSphere();
    group.add(im);
  };
  towerMats.forEach((m) => {
    flushInstanced(unitBldgBoxGeo, m, boxMatsByTowerMat.get(m)!);
    flushInstanced(unitTowerCylGeo, m, cylMatsByTowerMat.get(m)!);
  });
  flushInstanced(unitBldgBoxGeo, whiteTowerMat, whiteBoxMats);
  flushInstanced(unitCrownCylGeo, whiteTowerMat, whiteCylMats);
  flushInstanced(unitBldgBoxGeo, limestoneMat, limestoneBoxMats);

  // Modular architectural & roadside kitbash details (HVAC, masts, helipads, crash barrels, delineators, planters)
  const kitbash = buildBahrainKitbashDetails(group, rooftops, isSoftwareGl);

  // Three traditional Bahraini Mosques with dome & tall minaret
  for (const mz of [-640, -2380, -3720]) {
    const mx = roadCenterX(mz) - 72;
    const mosque = new THREE.Group();
    mosque.position.set(mx, 0, mz);
    const hall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 12, 26)), limestoneMat);
    hall.position.y = 6;
    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(7.6, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.55)), whiteTowerMat);
    dome.position.y = 12;
    const minaret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 2.1, 38, 24)), limestoneMat);
    minaret.position.set(14, 19, 10);
    const minCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.9, 6.5, 24)), whiteTowerMat);
    minCap.position.set(14, 41, 10);
    mosque.add(hall, dome, minaret, minCap);
    group.add(mosque);
  }

  // PARKED CARS (InstancedMesh pools along mall lots, dealership, petrol station & curb bays)
  const parkedColors = [0xf2f4f7, 0xcbd2d9, 0x1e222a, 0x3b4958, 0x8f242c, 0x706556, 0x1b4b75];
  const parkedBodyGeo = trackGeo(new RoundedBoxGeometry(1.88, 0.72, 4.55, 3, 0.14));
  const parkedCabGeo = trackGeo(new RoundedBoxGeometry(1.62, 0.58, 2.3, 3, 0.12));
  const parkedCount = 56;
  const parkedBodyInst = new THREE.InstancedMesh(parkedBodyGeo, trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.45 })), parkedCount);
  const parkedCabInst = new THREE.InstancedMesh(parkedCabGeo, trackMat(new THREE.MeshStandardMaterial({ color: 0x0c131c, roughness: 0.14, metalness: 0.5 })), parkedCount);
  const pCol = new THREE.Color();
  const pDummy = new THREE.Object3D();
  for (let i = 0; i < parkedCount; i++) {
    const cluster = i % 4;
    let pz = -480;
    let px = 0;
    let yaw = 0;
    if (cluster === 0) {
      // Seef Mall / City Centre parking rows
      pz = -440 - (i % 14) * 6.5;
      px = roadCenterX(pz) - 36;
      yaw = Math.PI * 0.5;
    } else if (cluster === 1) {
      pz = -592 - (i % 14) * 5.8;
      px = roadCenterX(pz) + OUTER_BARRIER_OFFSET + 11.5;
      yaw = Math.PI * 0.5;
    } else if (cluster === 2) {
      pz = -720 - (i % 14) * 6.2;
      px = roadCenterX(pz) + 38;
      yaw = Math.PI * 0.5;
    } else {
      pz = -200 - (i / parkedCount) * (HIGHWAY_LOOP_LENGTH - 400);
      px = roadCenterX(pz) + (i % 2 === 0 ? 1 : -1) * (OUTER_BARRIER_OFFSET + 7.2);
      yaw = Math.atan(roadTangentDXDZ(pz));
    }
    const py = roadHeightY(pz);
    pDummy.position.set(px, py + 0.62, pz);
    pDummy.rotation.set(0, yaw, 0);
    pDummy.scale.set(1, 1, 1);
    pDummy.updateMatrix();
    parkedBodyInst.setMatrixAt(i, pDummy.matrix);
    pDummy.position.set(px, py + 1.24, pz);
    pDummy.updateMatrix();
    parkedCabInst.setMatrixAt(i, pDummy.matrix);
    pCol.setHex(parkedColors[i % parkedColors.length]);
    parkedBodyInst.setColorAt(i, pCol);
  }
  parkedBodyInst.computeBoundingSphere();
  parkedCabInst.computeBoundingSphere();
  if (parkedBodyInst.instanceColor) parkedBodyInst.instanceColor.needsUpdate = true;
  group.add(parkedBodyInst, parkedCabInst);

  // ARTICULATED LIVING CROWD SYSTEM (torso, head, swinging arms & legs synced to traffic lights)
  const crowd = createCrowdSystem(group);

  // =========================================================================
  // 8. DATE PALM TREES (InstancedMesh with per-instance scale & tint variation)
  // =========================================================================
  const palmCount = 220;
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.95 }));
  const frondMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.85 }));

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 8.2, 14));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);

  // Frond canopy cluster (6 blades merged into one crisp star crown shape)
  const frondGeo = trackGeo(new THREE.ConeGeometry(3.4, 2.2, 14));
  frondGeo.scale(1, 0.45, 1);
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmCount * 2);

  const colorTint = new THREE.Color();
  for (let i = 0; i < palmCount; i++) {
    const z = -((i / palmCount) * HIGHWAY_LOOP_LENGTH);
    const side = i % 2 === 0 ? 1 : -1;
    const offset = OUTER_BARRIER_OFFSET + 6.5 + rng() * 14;
    const px = roadCenterX(z) + side * offset;
    const py = roadHeightY(z) - 0.35;
    const sc = 0.82 + rng() * 0.42;

    dummy.position.set(px, py + 4.1 * sc, z);
    dummy.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, py + 8.0 * sc, z);
    dummy.scale.set(sc * 1.15, sc, sc * 1.15);
    dummy.updateMatrix();
    frondInst.setMatrixAt(i * 2, dummy.matrix);
    dummy.rotation.y += 0.55;
    dummy.rotation.z = 0.14;
    dummy.position.set(px, py + 7.4 * sc, z);
    dummy.scale.set(sc * 1.0, sc * 0.8, sc * 1.0);
    dummy.updateMatrix();
    frondInst.setMatrixAt(i * 2 + 1, dummy.matrix);

    colorTint.setHSL(0.28 + rng() * 0.05, 0.38, 0.28 + rng() * 0.12);
    frondInst.setColorAt(i * 2, colorTint);
    frondInst.setColorAt(i * 2 + 1, colorTint);
  }
  trunkInst.computeBoundingSphere();
  frondInst.computeBoundingSphere();
  if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
  group.add(trunkInst, frondInst);

  // =========================================================================
  // 9. RAIN PARTICLE SYSTEM (Tracks player vehicle seamlessly)
  // =========================================================================
  const rainCount = 1200;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 70;
    rainPositions[i * 3 + 1] = Math.random() * 28;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
  }
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = trackMat(
    new THREE.PointsMaterial({
      map: textures.rainDropMap,
      size: 0.65,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.frustumCulled = false;
  group.add(rainPoints);

  // =========================================================================
  // 10. PREMIUM BMW SHOWROOM GARAGE SCENE (Polished concrete & softbox LEDs)
  // =========================================================================
  const garageGroup = new THREE.Group();
  garageGroup.visible = false;
  scene.add(garageGroup);

  const garageFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.garageFloorMap,
      roughnessMap: textures.garageFloorRoughnessMap,
      roughness: 0.36,
      metalness: 0.35,
      envMapIntensity: 1.25,
    })
  );
  const garageFloor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(18, 18, 0.2, 72)), garageFloorMat);
  garageFloor.position.y = -0.1;
  garageFloor.receiveShadow = true;
  garageGroup.add(garageFloor);

  // Turntable circular ring with subtle BMW M blue LED edge
  const turntable = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(3.45, 3.6, 0.06, 72)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x20252d, roughness: 0.32, metalness: 0.5 }))
  );
  turntable.position.y = -0.025;
  turntable.receiveShadow = true;
  garageGroup.add(turntable);

  const ringLed = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(3.52, 0.035, 16, 96)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x1c69d4 }))
  );
  ringLed.rotation.x = Math.PI / 2;
  ringLed.position.y = 0.012;
  garageGroup.add(ringLed);

  // Curved matte dark showroom backdrop wall
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111419, roughness: 0.85, metalness: 0.1 }));
  const cylWall = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(16, 16, 11, 72, 1, true)), wallMat);
  cylWall.scale.set(-1, 1, 1);
  cylWall.position.y = 5.4;
  garageGroup.add(cylWall);

  // Overhead illuminated showroom softbox light strips
  const ledStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xeef6ff,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    })
  );
  for (const lz of [-3.2, 0, 3.2]) {
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.08, 0.28)), ledStripMat);
    strip.position.set(0, 4.6, lz);
    garageGroup.add(strip);
  }
  // M tricolor light accent on back wall
  const mColors = [0x0066b1, 0x2e8be6, 0xe31837];
  mColors.forEach((hex, idx) => {
    const bar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 3.2, 0.1)),
      trackMat(new THREE.MeshBasicMaterial({ color: hex }))
    );
    bar.position.set(-2.0 + idx * 0.24, 2.2, -13.2);
    bar.rotation.z = -0.22;
    garageGroup.add(bar);
  });

  // Garage key/fill lights
  const gKey = new THREE.DirectionalLight(0xf6f9ff, 2.0);
  gKey.position.set(6, 9, 7);
  const gRim = new THREE.DirectionalLight(0x88b8ff, 1.15);
  gRim.position.set(-7, 5, -6);
  const gHemi = new THREE.HemisphereLight(0xdceaff, 0x1a1d24, 1.1);
  garageGroup.add(gKey, gRim, gHemi);

  // Weather & Time updater
  const _topCol = new THREE.Color();
  const _horCol = new THREE.Color();
  const _sunCol = new THREE.Color();
  const _fogCol = new THREE.Color();
  let lastSignalPhase = -1;

  const updateWeatherAndTime = (
    weather: WeatherType,
    timeOfDay: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    dt: number,
    elapsed: number
  ) => {
    // Keep sky dome & sun shadow camera centered on player
    skyMesh.position.set(playerX, playerY, playerZ);

    // Sun angle from 0..24h time
    const sunElev = Math.sin(((timeOfDay - 6) / 12) * Math.PI); // +1 noon, 0 sunrise/sunset, -1 midnight
    const sunAz = ((timeOfDay - 6) / 12) * Math.PI;
    skyUniforms.uSunDir.value.set(Math.cos(sunAz) * 0.72, Math.max(-0.25, sunElev * 0.82), -0.68).normalize();

    sunLight.position.set(
      playerX + skyUniforms.uSunDir.value.x * 110,
      playerY + Math.max(22, skyUniforms.uSunDir.value.y * 130),
      playerZ + skyUniforms.uSunDir.value.z * 110
    );
    sunLight.target.position.set(playerX, playerY, playerZ);
    sunLight.target.updateMatrixWorld();

    // Base palette by sun elevation (extra rich golden-orange Bahrain sunset!)
    if (sunElev > 0.35) {
      // Bright Gulf afternoon
      _topCol.set('#2262ab');
      _horCol.set('#dfd1bb');
      _sunCol.set('#fff1cf');
      _fogCol.set('#d8cbb6');
      sunLight.intensity = 2.4;
      sunLight.color.set('#ffeed1');
      hemiLight.intensity = 0.95;
      skyUniforms.uStarIntensity.value = 0;
    } else if (sunElev > -0.05) {
      // Iconic Bahrain Sunset / Golden hour
      const t = (sunElev + 0.05) / 0.4;
      _topCol.set('#1f3460').lerp(new THREE.Color('#2d5a96'), t);
      _horCol.set('#e86b35').lerp(new THREE.Color('#f5b461'), t);
      _sunCol.set('#ff8235').lerp(new THREE.Color('#ffd37a'), t);
      _fogCol.set('#d47f4a').lerp(new THREE.Color('#e0ab70'), t);
      sunLight.intensity = 1.65 + t * 0.55;
      sunLight.color.set('#ff994a');
      hemiLight.intensity = 0.72;
      skyUniforms.uStarIntensity.value = Math.max(0, 0.28 * (1 - t));
    } else {
      // Clear Bahrain Night
      _topCol.set('#050914');
      _horCol.set('#121d30');
      _sunCol.set('#5a7ba8');
      _fogCol.set('#0d1626');
      sunLight.intensity = 0.32;
      sunLight.color.set('#8ab4f8');
      hemiLight.intensity = 0.46;
      skyUniforms.uStarIntensity.value = 0.95;
    }

    // Weather overrides
    let fogDensity = 0.00072;
    let rainOpacity = 0;
    let wetAsphalt = false;
    skyUniforms.uCloudiness.value = 0.12;

    if (weather === 'cloudy') {
      _topCol.lerp(new THREE.Color('#4f5c6b'), 0.65);
      _horCol.lerp(new THREE.Color('#8e969e'), 0.65);
      _fogCol.lerp(new THREE.Color('#8c949c'), 0.65);
      sunLight.intensity *= 0.58;
      skyUniforms.uCloudiness.value = 0.75;
      fogDensity = 0.0011;
    } else if (weather === 'dusty') {
      _topCol.set('#967c5c');
      _horCol.set('#cfab7c');
      _fogCol.set('#c49f71');
      sunLight.intensity = 1.4;
      sunLight.color.set('#ffd39b');
      hemiLight.intensity = 0.85;
      skyUniforms.uCloudiness.value = 0.45;
      fogDensity = 0.0029;
    } else if (weather === 'blue_hour') {
      _topCol.set('#0e2042');
      _horCol.set('#3d5a8a');
      _sunCol.set('#d47f5e');
      _fogCol.set('#223456');
      sunLight.intensity = 0.62;
      sunLight.color.set('#9fbdf5');
      hemiLight.intensity = 0.62;
      skyUniforms.uStarIntensity.value = 0.38;
      fogDensity = 0.0009;
    } else if (weather === 'fog') {
      _topCol.lerp(new THREE.Color('#1c2533'), 0.75);
      _horCol.set('#616d7a');
      _fogCol.set('#4c5766');
      sunLight.intensity *= 0.4;
      fogDensity = 0.0048;
      skyUniforms.uCloudiness.value = 0.88;
    } else if (weather === 'light_rain') {
      _topCol.lerp(new THREE.Color('#303b4a'), 0.72);
      _horCol.lerp(new THREE.Color('#5a6776'), 0.72);
      _fogCol.lerp(new THREE.Color('#566370'), 0.75);
      sunLight.intensity *= 0.48;
      skyUniforms.uCloudiness.value = 0.9;
      fogDensity = 0.0018;
      rainOpacity = 0.42;
      wetAsphalt = true;
    } else if (weather === 'heavy_rain') {
      _topCol.lerp(new THREE.Color('#19212c'), 0.82);
      _horCol.lerp(new THREE.Color('#333e4d'), 0.82);
      _fogCol.lerp(new THREE.Color('#303a47'), 0.85);
      sunLight.intensity *= 0.34;
      skyUniforms.uCloudiness.value = 1.0;
      fogDensity = 0.0032;
      rainOpacity = 0.75;
      wetAsphalt = true;
    }

    skyUniforms.uTopColor.value.copy(_topCol);
    skyUniforms.uHorizonColor.value.copy(_horCol);
    skyUniforms.uSunColor.value.copy(_sunCol);
    skyUniforms.uBottomColor.value.copy(_fogCol);

    if (group.visible) {
      scene.background = _fogCol;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_fogCol);
        scene.fog.density = fogDensity;
      } else {
        scene.fog = new THREE.FogExp2(_fogCol.getHex(), fogDensity);
      }
    }

    // Dynamic wet road reflections & physical clearcoat shimmer in rain!
    asphaltMat.roughness = wetAsphalt ? 0.22 : 0.86;
    asphaltMat.metalness = wetAsphalt ? 0.44 : 0.08;
    asphaltMat.clearcoat = wetAsphalt ? 0.85 : 0.0;
    asphaltMat.clearcoatRoughness = wetAsphalt ? 0.14 : 0.8;
    asphaltMat.envMapIntensity = wetAsphalt ? 1.85 : 0.7;

    // Night illumination for ALL Bahrain skyscrapers, shops, billboards, petrol stations & streetlights
    const isDark =
      sunElev < 0.16 ||
      weather === 'heavy_rain' ||
      weather === 'night' ||
      weather === 'blue_hour' ||
      weather === 'fog';
    const winIntensity = weather === 'blue_hour' ? 0.95 : isDark ? 1.25 : 0.08;
    for (const wm of nightWindowMats) {
      wm.emissiveIntensity = winIntensity;
    }
    for (const sm of signMats) {
      sm.emissiveIntensity = isDark ? 1.05 : 0.32;
    }
    canopyGlowMat.emissiveIntensity = isDark ? 1.8 : 0.4;
    lampBulbMat.emissiveIntensity = isDark ? 2.8 : 0.12;

    // Rain particle update
    rainMat.opacity = rainOpacity;
    rainPoints.visible = rainOpacity > 0.01;
    if (rainPoints.visible) {
      rainPoints.position.set(playerX, playerY, playerZ);
      const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed = weather === 'heavy_rain' ? 38 : 26;
      for (let i = 0; i < rainCount; i++) {
        arr[i * 3 + 1] -= fallSpeed * dt;
        if (arr[i * 3 + 1] < -2) arr[i * 3 + 1] = 26;
      }
      posAttr.needsUpdate = true;
    }

    // Spin Bahrain WTC wind turbines & rotate construction site cranes!
    wtcTurbines.forEach((t, idx) => {
      t.rotation.z += dt * (1.2 + idx * 0.15);
    });
    craneJibs.forEach((j, idx) => {
      j.rotation.y += dt * (0.08 + idx * 0.03);
    });

    // Update articulated pedestrian crowd system (sidewalk commuters, bus stops, crosswalks)
    crowd.update(dt, elapsed, playerZ);
    kitbash.update(elapsed);

    // Cycle junction traffic light (Red 8s -> Green 10s -> Yellow 2.5s)
    const cycle = elapsed % 20.5;
    const phase = cycle < 8 ? 0 : cycle < 18 ? 1 : 2;
    if (phase !== lastSignalPhase) {
      lastSignalPhase = phase;
      trafficSignalMats.red.color.setHex(phase === 0 ? 0xff2b2b : 0x300808);
      trafficSignalMats.green.color.setHex(phase === 1 ? 0x22c55e : 0x062e16);
      trafficSignalMats.yellow.color.setHex(phase === 2 ? 0xfacc15 : 0x332800);
    }

    // Flash Bahrain Police checkpoint lightbars (alternating red/blue strobe)
    const policeToggle = Math.floor(elapsed * 7.5) % 2 === 0;
    policeRedMat.color.setHex(policeToggle ? 0xff1e2a : 0x38080c);
    policeBlueMat.color.setHex(policeToggle ? 0x081a38 : 0x1e88ff);
  };

  const applyGraphicsSettings = (gs: GraphicsSettings) => {
    if (isSoftwareGl || gs.shadowQuality === 'off') {
      sunLight.castShadow = false;
      return;
    }
    sunLight.castShadow = true;
    const sz = gs.shadowQuality === 'high' ? 2048 : gs.shadowQuality === 'medium' ? 1024 : 512;
    if (sunLight.shadow.mapSize.x !== sz) {
      sunLight.shadow.mapSize.set(sz, sz);
      sunLight.shadow.map?.dispose();
      sunLight.shadow.map = null;
    }
    asphaltMat.envMapIntensity = gs.reflectionQuality === 'high' ? 0.9 : gs.reflectionQuality === 'medium' ? 0.65 : 0.4;
    buildingGlassMat.envMapIntensity = gs.reflectionQuality === 'high' ? 1.35 : gs.reflectionQuality === 'medium' ? 0.9 : 0.5;
  };

  const setGarageMode = (inGarage: boolean) => {
    group.visible = !inGarage;
    garageGroup.visible = inGarage;
    if (inGarage) {
      scene.background = new THREE.Color('#0c0f14');
      scene.fog = new THREE.FogExp2(0x0c0f14, 0.028);
    }
  };

  const dispose = () => {
    kitbash.dispose();
    crowd.dispose();
    createdGeos.forEach((g) => g.dispose());
    createdMats.forEach((m) => m.dispose());
    createdTex.forEach((t) => t.dispose());
    scene.remove(group, garageGroup);
  };

  return {
    group,
    garageGroup,
    skyMesh,
    sunLight,
    hemiLight,
    fillLight,
    rainPoints,
    wtcTurbines,
    asphaltMat,
    buildingGlassMat,
    lampBulbMat,
    trafficSignalMats,
    updateWeatherAndTime,
    setGarageMode,
    applyGraphicsSettings,
    dispose,
  };
}
