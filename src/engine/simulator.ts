import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  AppScreen,
  CameraMode,
  CarConfig,
  ComputedSpecs,
  DrivingMode,
  GameMode,
  GameSettings,
  GearboxMode,
  TelemetryState,
  WeatherType,
  computeCarSpecs,
  loadRecords,
  saveRecords,
} from '../types';
import { ProceduralAudioEngine } from './audio';
import { BahrainWorldHandle, createBahrainWorld } from './bahrainWorld';
import { CarModelRig, createBMWM4CSL } from './carModel';
import {
  InputState,
  VehiclePhysicsState,
  createInitialPhysicsState,
  getRoadSectionName,
  pollGamepad,
  resetVehicleOnRoad,
  roadHeightY,
  roadSlopeDYDZ,
  stepVehiclePhysics,
} from './physics';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import { TrafficSystemHandle, createTrafficSystem } from './traffic';
import { TrafficPathsHandle, createTrafficPaths } from './trafficPaths';
import { CrashRigHandle, createCrashRig } from './crashRig';
import {
  TrafficEnforcementHandle,
  TrafficEnforcementState,
  createTrafficEnforcement,
} from './trafficRules';
import { VFXSystemHandle, createVFXSystem } from './vfx';

const CAMERA_ORDER: CameraMode[] = ['chase', 'close_chase', 'cockpit', 'bonnet', 'wheel', 'cinematic'];

// Pre-allocated math helpers outside render loop (zero GC in hot loop)
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _smoothLookAt = new THREE.Vector3();
const _fwdVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface SimulatorCallbacks {
  onTelemetry: (t: TelemetryState) => void;
  onTogglePause: () => void;
  onOpenGarage: () => void;
  onContextLost: (lost: boolean) => void;
}

export class SimulatorEngine {
  private container: HTMLElement;
  private callbacks: SimulatorCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;
  private world: BahrainWorldHandle;
  private traffic: TrafficSystemHandle;
  private trafficPaths: TrafficPathsHandle;
  private crashRig: CrashRigHandle;
  private car: CarModelRig;
  private audio: ProceduralAudioEngine;
  private vfx: VFXSystemHandle;
  private enforcement: TrafficEnforcementHandle;
  private lastEnforcement: TrafficEnforcementState = {
    activeViolation: null,
    radarFlash: 0,
    totalFinesBD: 0,
    violationCount: 0,
    speedLimitKmh: 100,
  };
  private policeNearby = false;
  private passSfxCooldown = 0;
  private thunderCooldown = 9;
  private prevBoostForBov = 0;
  private gForceX = 0;
  private gForceZ = 0;
  private prevPhysSpeedMs = 0;

  private config: CarConfig;
  private specs: ComputedSpecs;
  private settings: GameSettings;
  private phys: VehiclePhysicsState;
  private screen: AppScreen = 'menu';
  private drivingMode: DrivingMode = 'sport_plus';
  private gearboxMode: GearboxMode = 'auto';
  private cameraMode: CameraMode = 'chase';
  private weather: WeatherType = 'sunset';
  private timeOfDay = 17.65; // Iconic Bahrain Golden Sunset!
  private gameMode: GameMode = 'free_roam';
  private paused = false;

  private lightsOn = true;
  private highBeam = false;
  private leftInd = false;
  private rightInd = false;
  private hazards = false;
  private hornActive = false;

  private keys = new Set<string>();
  private shiftUpPending = false;
  private shiftDownPending = false;
  private prevPadButtons: boolean[] = [];
  private controllerName: string | null = null;

  // Garage interactive orbit state (opens on heroic Front 3/4 view)
  private garageYaw = 2.48;
  private garagePitch = 0.20;
  private garageDist = 5.9;
  private garageDragging = false;
  private garageAutoRotate = true;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private flameTimer = 0;
  private collisionFlash = 0;
  private shiftFlashTimer = 0;
  private elapsed = 0;
  private lastTime = 0;
  private frameId = 0;
  private disposed = false;
  private lastTelemetryTime = 0;
  private lastRecordSave = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;

  // Touch inputs for mobile/tablet playability
  private touchInput: Partial<InputState> = {};

  constructor(
    container: HTMLElement,
    initialConfig: CarConfig,
    initialSettings: GameSettings,
    callbacks: SimulatorCallbacks
  ) {
    this.container = container;
    this.config = initialConfig;
    this.settings = initialSettings;
    this.specs = computeCarSpecs(initialConfig);
    this.callbacks = callbacks;

    const saved = loadRecords();
    this.phys = createInitialPhysicsState(
      saved.bestSpeedKmh,
      saved.bestDrift,
      saved.bestTimeTrial,
      saved.odometerKm
    );

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const initW = Math.max(320, container.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(240, container.clientHeight || window.innerHeight || 720);
    this.renderer.setSize(initW, initH);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#d47f4a');
    this.scene.fog = new THREE.FogExp2('#d47f4a', 0.00075);

    this.camera = new THREE.PerspectiveCamera(
      initialSettings.camera.fov,
      initW / initH,
      0.1,
      initialSettings.graphics.drawDistance
    );

    // Mandatory studio environment map for crisp metallic clearcoat reflections on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Procedural PBR textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Build Bahrain Sheikh Isa Bin Salman Highway + Showroom Garage
    this.world = createBahrainWorld(this.scene, this.textures, this.isSoftwareGl);

    // Build hero composite BMW M4 CSL and place it flush on the highway immediately
    this.car = createBMWM4CSL(this.textures, initialConfig, this.isSoftwareGl);
    this.car.root.position.set(this.phys.x, this.phys.y, this.phys.z);
    this.car.root.rotation.set(0, this.phys.heading, 0);
    this.scene.add(this.car.root);

    // Build AI traffic system & explicit spline traffic paths
    this.trafficPaths = createTrafficPaths(this.scene);
    this.trafficPaths.setVisible(Boolean(initialSettings.showTrafficPaths));
    this.traffic = createTrafficSystem(this.scene);

    // Crash rig (bouncing sparks + tumbling detachable debris shards)
    this.crashRig = createCrashRig(this.scene);

    // VFX particle pools (tire smoke, rain spray, dust, exhaust puffs, skid decals, dust motes)
    this.vfx = createVFXSystem(this.scene, this.textures.skidMarkMap);

    // Bahrain traffic enforcement (speed cameras, red lights, police patrols)
    this.enforcement = createTrafficEnforcement();

    // Procedural Web Audio engine
    this.audio = new ProceduralAudioEngine(initialSettings);
    this.audio.updateSettings(initialSettings, initialConfig.performance.exhaustType);
    this.world.applyGraphicsSettings(initialSettings.graphics);

    // Post-processing Bloom + OutputPass (tone mapping + sRGB) on real GPUs only
    if (!this.isSoftwareGl) {
      try {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW * 0.5, initH * 0.5), 0.22, 0.38, 1.0);
        this.bloomPass.enabled = initialSettings.bloomEnabled;
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(new OutputPass());
      } catch {
        this.composer = null;
        this.bloomPass = null;
      }
    }

    // Initialize world weather and snap camera directly beside the BMW M4 CSL on frame 0
    this.world.updateWeatherAndTime(
      this.weather,
      this.timeOfDay,
      this.phys.x,
      this.phys.y,
      this.phys.z,
      0.016,
      0
    );
    this.snapCameraForScreen('menu');

    this.attachEvents();
    this.lastTime = performance.now();
    this.tick();
  }

  private snapCameraForScreen(screen: AppScreen): void {
    const h = this.phys.heading;
    _fwdVec.set(-Math.sin(h), 0, -Math.cos(h));
    if (screen === 'garage') {
      const tx = Math.sin(this.garageYaw) * Math.cos(this.garagePitch) * this.garageDist;
      const ty = Math.sin(this.garagePitch) * this.garageDist + 0.72;
      const tz = Math.cos(this.garageYaw) * Math.cos(this.garagePitch) * this.garageDist;
      this.camera.position.set(tx, ty, tz);
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(0, 0.72, 0);
    } else if (screen === 'menu') {
      // Heroic Front 3/4 sunset view looking across the BMW M4 CSL toward Manama
      const ang = this.elapsed * 0.16 + 2.48;
      const dist = 6.2;
      this.camera.position.set(
        this.phys.x + Math.sin(ang) * dist,
        this.phys.y + 1.48,
        this.phys.z + Math.cos(ang) * dist
      );
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.phys.x, this.phys.y + 0.9, this.phys.z);
    } else {
      const dist = this.settings.camera.chaseDistance;
      this.camera.position
        .set(this.phys.x, this.phys.y + 2.18 + this.settings.camera.heightOffset, this.phys.z)
        .addScaledVector(_fwdVec, -dist);
      _smoothLookAt.set(this.phys.x, this.phys.y + 1.05, this.phys.z).addScaledVector(_fwdVec, 11);
      this.camera.fov = this.settings.camera.fov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_smoothLookAt);
    }
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w * 0.5, h * 0.5);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    // Allow typing freely inside plate number input or text inputs
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    this.audio.unlock();
    const code = e.code;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }

    if (!this.keys.has(code)) {
      if (this.screen === 'driving') {
        if (code === 'KeyC') this.cycleCamera();
        else if (code === 'KeyR') this.resetCar();
        else if (code === 'KeyG') this.toggleGearbox();
        else if (code === 'KeyL') {
          if (this.lightsOn && !this.highBeam) this.highBeam = true;
          else if (this.lightsOn && this.highBeam) {
            this.lightsOn = false;
            this.highBeam = false;
          } else {
            this.lightsOn = true;
          }
        } else if (code === 'KeyH') {
          this.hornActive = true;
          this.audio.setHorn(true);
        } else if (code === 'KeyZ') {
          this.leftInd = !this.leftInd;
          if (this.leftInd) this.rightInd = false;
        } else if (code === 'KeyX') {
          this.rightInd = !this.rightInd;
          if (this.rightInd) this.leftInd = false;
        } else if (code === 'KeyB') {
          this.hazards = !this.hazards;
        } else if (code === 'KeyT') {
          this.phys.tcEnabled = !this.phys.tcEnabled;
        } else if (code === 'KeyE') {
          this.shiftUpPending = true;
        } else if (code === 'KeyQ') {
          this.shiftDownPending = true;
        } else if (code === 'KeyP' || code === 'Escape') {
          this.callbacks.onTogglePause();
        } else if (code === 'KeyM') {
          this.callbacks.onOpenGarage();
        }
      } else if (this.screen === 'garage' && code === 'KeyM') {
        this.callbacks.onOpenGarage();
      }
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyH') {
      this.hornActive = false;
      this.audio.setHorn(false);
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.screen !== 'garage') return;
    this.garageDragging = true;
    this.garageAutoRotate = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.garageDragging || this.screen !== 'garage') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.garageYaw -= dx * 0.008;
    this.garagePitch = THREE.MathUtils.clamp(this.garagePitch + dy * 0.005, 0.06, 0.85);
  };

  private handlePointerUp = () => {
    this.garageDragging = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.screen !== 'garage') return;
    e.preventDefault();
    this.garageDist = THREE.MathUtils.clamp(this.garageDist + e.deltaY * 0.004, 3.6, 10.5);
  };

  // =========================================================================
  // PUBLIC API FOR REACT UI
  // =========================================================================
  public setScreen(screen: AppScreen): void {
    const prev = this.screen;
    this.screen = screen;
    const inGarage = screen === 'garage';
    this.world.setGarageMode(inGarage);
    this.traffic.group.visible = !inGarage;
    this.trafficPaths.setVisible(!inGarage && Boolean(this.settings.showTrafficPaths));
    this.crashRig.group.visible = !inGarage;

    if (inGarage) {
      this.car.root.position.set(0, 0, 0);
      this.car.root.rotation.set(0, 0, 0);
      this.car.bodyGroup.rotation.set(0, 0, 0);
      this.car.bodyGroup.position.set(0, 0, 0);
      this.car.wheels.frontLeftPivot.rotation.y = 0.22;
      this.car.wheels.frontRightPivot.rotation.y = 0.22;
      this.garageAutoRotate = true;
      this.snapCameraForScreen('garage');
      this.audio.playDoorClick();
    } else if (prev === 'garage' && screen === 'driving') {
      this.car.root.position.set(this.phys.x, this.phys.y, this.phys.z);
      this.car.root.rotation.set(0, this.phys.heading, 0);
      this.snapCameraForScreen('driving');
      this.audio.playColdStart();
    } else if (prev === 'menu' && screen === 'driving') {
      this.snapCameraForScreen('driving');
      this.audio.playColdStart();
    } else if (screen === 'menu') {
      this.car.root.position.set(this.phys.x, this.phys.y, this.phys.z);
      this.car.root.rotation.set(0, this.phys.heading, 0);
      this.snapCameraForScreen('menu');
      if (prev === 'driving') this.audio.playShutdown();
    }

    if (screen !== 'driving') {
      this.hornActive = false;
      this.audio.setHorn(false);
    }
  }

  public setCarConfig(config: CarConfig): void {
    this.config = config;
    this.specs = computeCarSpecs(config);
    this.car.applyConfig(config);
    this.audio.updateSettings(this.settings, config.performance.exhaustType);
  }

  public setSettings(settings: GameSettings): void {
    this.settings = settings;
    this.audio.updateSettings(settings, this.config.performance.exhaustType);
    if (this.bloomPass) {
      this.bloomPass.enabled = settings.bloomEnabled;
    }
    this.world.applyGraphicsSettings(settings.graphics);
    this.trafficPaths.setVisible(this.screen !== 'garage' && Boolean(settings.showTrafficPaths));
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && settings.graphics.shadowQuality !== 'off';
    if (Math.abs(this.camera.far - settings.graphics.drawDistance) > 10) {
      this.camera.far = settings.graphics.drawDistance;
      this.camera.updateProjectionMatrix();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.hornActive = false;
      this.audio.setHorn(false);
    }
  }

  public setDrivingMode(mode: DrivingMode): void {
    this.drivingMode = mode;
    if (mode === 'track') this.phys.tcEnabled = false;
    else this.phys.tcEnabled = true;
  }

  public setGearboxMode(mode: GearboxMode): void {
    this.gearboxMode = mode;
  }

  public toggleGearbox(): void {
    this.gearboxMode = this.gearboxMode === 'auto' ? 'manual' : 'auto';
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
  }

  public setWeather(weather: WeatherType, suggestedTime?: number): void {
    this.weather = weather;
    if (suggestedTime !== undefined) this.timeOfDay = suggestedTime;
  }

  public setTimeOfDay(hour: number): void {
    this.timeOfDay = ((hour % 24) + 24) % 24;
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    if (mode === 'speed_test') {
      resetVehicleOnRoad(this.phys);
      this.phys.speedTestState = 'ready';
      this.phys.speedTest0to100 = null;
      this.phys.speedTest0to200 = null;
      this.phys.speedTestQuarterMile = null;
      this.phys.speedTestTimer = 0;
      this.phys.speedTestDist = 0;
    } else if (mode === 'time_trial') {
      resetVehicleOnRoad(this.phys);
      this.phys.timeTrialActive = true;
      this.phys.timeTrialTime = 0;
      this.phys.timeTrialCheckpoint = 0;
    } else if (mode === 'drift') {
      this.drivingMode = 'sport_plus';
      this.phys.tcEnabled = false;
      this.phys.driftScore = 0;
      this.phys.driftCombo = 1;
    }
  }

  public resetCar(): void {
    resetVehicleOnRoad(this.phys);
    if (this.gameMode === 'speed_test') {
      this.phys.speedTestState = 'ready';
      this.phys.speedTest0to100 = null;
      this.phys.speedTest0to200 = null;
      this.phys.speedTestQuarterMile = null;
    }
    this.car.updateDamage(0);
    this.car.updateBrakeGlow(65);
    this.crashRig.reset();
    this.vfx.resetSkids();
  }

  public repairCar(): void {
    this.phys.damagePercent = 0;
    this.phys.tireWearPercent = 0;
    this.phys.brakeTempC = 65;
    this.car.applyConfig(this.config);
    this.car.updateDamage(0);
    this.car.updateBrakeGlow(65);
    this.crashRig.reset();
    this.vfx.resetSkids();
    this.audio.playDoorClick();
  }

  public clearFines(): void {
    this.enforcement.clear();
    this.lastEnforcement = {
      ...this.lastEnforcement,
      activeViolation: null,
      totalFinesBD: 0,
      violationCount: 0,
      radarFlash: 0,
    };
  }

  public previewRev(): void {
    this.audio.unlock();
    this.audio.playColdStart();
    setTimeout(() => this.audio.playExhaustPop(0.95), 420);
    setTimeout(() => this.audio.playExhaustPop(0.7), 620);
    this.flameTimer = 0.22;
  }

  public setTouchInput(partial: Partial<InputState>): void {
    this.touchInput = partial;
  }

  public toggleLights(): void {
    this.lightsOn = !this.lightsOn;
    if (!this.lightsOn) this.highBeam = false;
  }

  public toggleTC(): void {
    this.phys.tcEnabled = !this.phys.tcEnabled;
  }

  public triggerHorn(active: boolean): void {
    this.audio.unlock();
    this.hornActive = active;
    this.audio.setHorn(active);
  }

  public setGarageCameraPreset(yaw: number, pitch: number, dist: number): void {
    this.garageAutoRotate = false;
    this.garageYaw = yaw;
    this.garagePitch = pitch;
    this.garageDist = dist;
  }

  // =========================================================================
  // SOFTWARE-WEBGL-SAFE FRAME PACING LOOP
  // =========================================================================
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // FPS tracking
    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (!this.paused) {
      this.elapsed += dt;
      if (this.settings.dayNightCycle && this.screen !== 'garage') {
        this.timeOfDay = (this.timeOfDay + dt * 0.08 * this.settings.cycleSpeed) % 24;
      }
    }

    if (this.screen === 'garage') {
      this.updateGarageView(dt);
    } else {
      this.updateDrivingWorld(dt);
    }

    // Render frame (use EffectComposer only when Bloom enabled on real GPU; fallback cleanly)
    if (this.composer && this.settings.bloomEnabled && !this.isSoftwareGl) {
      try {
        this.composer.render();
      } catch {
        this.composer = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Throttled telemetry emit to React UI
    if (now - this.lastTelemetryTime > 65) {
      this.lastTelemetryTime = now;
      this.emitTelemetry();
    }

    // Periodically persist personal best records
    if (now - this.lastRecordSave > 4000) {
      this.lastRecordSave = now;
      saveRecords({
        bestSpeedKmh: Math.round(this.phys.bestSpeedKmh),
        bestDrift: this.phys.driftBest,
        bestTimeTrial: this.phys.timeTrialBest,
        best0to100: this.phys.speedTest0to100,
        odometerKm: Number(this.phys.odometerKm.toFixed(2)),
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateGarageView(dt: number): void {
    if (this.garageAutoRotate && !this.garageDragging) {
      this.garageYaw += dt * 0.24;
    }
    const targetX = Math.sin(this.garageYaw) * Math.cos(this.garagePitch) * this.garageDist;
    const targetY = Math.sin(this.garagePitch) * this.garageDist + 0.72;
    const targetZ = Math.cos(this.garageYaw) * Math.cos(this.garagePitch) * this.garageDist;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 6, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 6, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 6, dt);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 6, dt);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 0.72, 0);

    // Subtle DRL & tail glow in showroom
    this.car.drlMat.emissiveIntensity = 2.4;
    this.car.headlightMat.emissiveIntensity = 1.4;
    this.car.tailLightMat.emissiveIntensity = 1.6;
    this.car.brakeLightMat.emissiveIntensity = 0.5;
    this.car.headlightSpots.forEach((s) => (s.intensity = 0));

    // Flame preview fade
    this.updateExhaustFlames(dt);
    this.audio.update(900, 0, 0, 0, 0, false, 'sunny', false, dt);
  }

  private updateDrivingWorld(dt: number): void {
    const pad = pollGamepad(this.prevPadButtons);
    this.prevPadButtons = pad.buttons;
    this.controllerName = pad.controllerName;
    if (pad.justPressedCamera && this.screen === 'driving') this.cycleCamera();
    if (pad.controllerName && pad.justPressedHorn && this.screen === 'driving') {
      this.audio.setHorn(true);
    }

    const input: InputState = {
      throttle:
        this.screen === 'driving' && !this.paused
          ? Math.max(
              this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0,
              pad.input.throttle ?? 0,
              this.touchInput.throttle ?? 0
            )
          : 0,
      brake:
        this.screen === 'driving' && !this.paused
          ? Math.max(
              this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0,
              pad.input.brake ?? 0,
              this.touchInput.brake ?? 0
            )
          : 0,
      steerLeft:
        this.screen === 'driving' && !this.paused
          ? Math.max(
              this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0,
              pad.input.steerLeft ?? 0,
              this.touchInput.steerLeft ?? 0
            )
          : 0,
      steerRight:
        this.screen === 'driving' && !this.paused
          ? Math.max(
              this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0,
              pad.input.steerRight ?? 0,
              this.touchInput.steerRight ?? 0
            )
          : 0,
      handbrake:
        this.screen === 'driving' && !this.paused
          ? this.keys.has('Space') || Boolean(pad.input.handbrake) || Boolean(this.touchInput.handbrake)
          : false,
      shiftUpRequest: this.shiftUpPending || Boolean(pad.input.shiftUpRequest),
      shiftDownRequest: this.shiftDownPending || Boolean(pad.input.shiftDownRequest),
    };
    this.shiftUpPending = false;
    this.shiftDownPending = false;

    const prevZ = this.phys.z;
    if (!this.paused && this.screen === 'driving') {
      stepVehiclePhysics(
        this.phys,
        input,
        this.config,
        this.specs,
        this.drivingMode,
        this.gearboxMode,
        this.weather,
        this.gameMode,
        dt
      );
    }

    // Track longitudinal & lateral G-force for subtle cockpit head motion
    const curSpeedMs = this.phys.localSpeedFwd;
    const rawAccelZ = (curSpeedMs - this.prevPhysSpeedMs) / Math.max(0.008, dt);
    this.prevPhysSpeedMs = curSpeedMs;
    this.gForceZ = THREE.MathUtils.damp(this.gForceZ, THREE.MathUtils.clamp(rawAccelZ * 0.012, -0.09, 0.09), 7, dt);
    this.gForceX = THREE.MathUtils.damp(this.gForceX, THREE.MathUtils.clamp(this.phys.yawRate * curSpeedMs * 0.008, -0.08, 0.08), 7, dt);

    // Wastegate blow-off flutter on throttle lift while boosted
    if (this.prevBoostForBov > 0.72 && input.throttle < 0.08 && this.screen === 'driving') {
      this.audio.playBlowOff(this.prevBoostForBov);
    }
    this.prevBoostForBov = this.phys.boostBar;

    // Audio triggers for shifts, pops, and barrier crashes
    if (this.phys.shiftPopTrigger) {
      this.audio.playExhaustPop(0.85);
      this.flameTimer = 0.14;
      this.shiftFlashTimer = 0.18;
    } else if (this.phys.exhaustPopTrigger) {
      this.audio.playExhaustPop(0.55);
      this.flameTimer = 0.08;
    }
    if (this.phys.collisionIntensity > 0.1) {
      this.audio.playCrash(this.phys.collisionIntensity);
      this.collisionFlash = Math.min(1, this.phys.collisionIntensity);
      this.crashRig.triggerImpact(
        this.phys.x,
        this.phys.y,
        this.phys.z,
        this.phys.collisionIntensity,
        -Math.sin(this.phys.heading),
        -Math.cos(this.phys.heading)
      );
    }
    this.collisionFlash = Math.max(0, this.collisionFlash - dt * 2.5);
    this.shiftFlashTimer = Math.max(0, this.shiftFlashTimer - dt);

    // Sync car 3D rig to physics state (heading=0 faces -Z, so negate dY/dZ for nose-up pitch)
    const slope = roadSlopeDYDZ(this.phys.z);
    const roadPitch = -Math.atan(slope) * Math.cos(this.phys.heading);
    this.car.root.position.set(this.phys.x, this.phys.y, this.phys.z);
    this.car.root.rotation.set(roadPitch, this.phys.heading, 0);

    // Chassis weight transfer pitch & roll
    this.car.bodyGroup.rotation.x = this.phys.chassisPitch;
    this.car.bodyGroup.rotation.z = this.phys.chassisRoll;

    // Suspension wheel offsets + steer pivots + rotation
    this.car.wheels.suspOffsets.forEach((sg, idx) => {
      sg.position.y = 0.345 + this.phys.suspTravel[idx];
    });
    this.car.wheels.frontLeftPivot.rotation.y = this.phys.steerAngle;
    this.car.wheels.frontRightPivot.rotation.y = this.phys.steerAngle;
    this.car.wheels.frontLeftSpin.rotation.x = -this.phys.wheelSpinAng;
    this.car.wheels.frontRightSpin.rotation.x = -this.phys.wheelSpinAng;
    this.car.wheels.rearLeftSpin.rotation.x = -this.phys.wheelSpinAng;
    this.car.wheels.rearRightSpin.rotation.x = -this.phys.wheelSpinAng;

    // Steering wheel rotates realistically (up to 450 deg lock-to-lock visual)
    this.car.steeringWheel.rotation.z = this.phys.steeringVisual * 2.35;

    // Damage visuals & glowing hot carbon-ceramic brake discs
    this.car.updateDamage(this.phys.damagePercent);
    this.car.updateBrakeGlow(this.phys.brakeTempC);

    // Live weather & Bahrain sky update
    const sunElev = Math.sin(((this.timeOfDay - 6) / 12) * Math.PI);
    const isNight =
      sunElev < 0.14 ||
      this.weather === 'night' ||
      this.weather === 'heavy_rain' ||
      this.weather === 'blue_hour' ||
      this.weather === 'fog';
    this.world.updateWeatherAndTime(
      this.weather,
      this.timeOfDay,
      this.phys.x,
      this.phys.y,
      this.phys.z,
      dt,
      this.elapsed
    );

    // Car lights (Headlights, DRLs, Brakes, Reverse, Turn Indicators)
    const beamIntensity = this.lightsOn ? (this.highBeam ? 85 : 52) : 0;
    this.car.headlightSpots.forEach((s) => {
      s.intensity = isNight ? beamIntensity : beamIntensity * 0.25;
      s.distance = this.highBeam ? 120 : 75;
    });
    this.car.headlightMat.emissiveIntensity = this.lightsOn ? (this.highBeam ? 3.2 : 2.0) : 0.2;
    this.car.drlMat.emissiveIntensity = 2.4;
    this.car.tailLightMat.emissiveIntensity = this.lightsOn || isNight ? 1.9 : 0.5;
    this.car.brakeLightMat.emissiveIntensity = input.brake > 0.1 || input.handbrake ? 3.8 : this.lightsOn ? 1.1 : 0.2;
    this.car.reverseLightMat.emissiveIntensity = this.phys.gear === -1 ? 2.6 : 0;

    const blink = Math.floor(this.elapsed * 2.6) % 2 === 0;
    this.car.leftIndicatorMat.emissiveIntensity = (this.leftInd || this.hazards) && blink ? 3.0 : 0;
    this.car.rightIndicatorMat.emissiveIntensity = (this.rightInd || this.hazards) && blink ? 3.0 : 0;

    // Live cockpit instrument cluster update
    this.car.clusterRenderer.update(
      this.phys.rpm,
      this.phys.maxRpm,
      this.phys.speedKmh,
      this.phys.gear,
      this.drivingMode,
      this.phys.engineTempC,
      this.phys.fuelPercent,
      this.phys.tcEnabled
    );

    // Exhaust flames decay
    this.updateExhaustFlames(dt);

    // AI traffic update + collisions + Doppler pass sound + enforcement
    let nearestTrafficDist = 999;
    this.passSfxCooldown = Math.max(0, this.passSfxCooldown - dt);
    if (!this.paused) {
      const hit = this.traffic.update(
        dt,
        this.phys.x,
        this.phys.z,
        this.phys.localSpeedFwd,
        this.settings.trafficDensity,
        isNight,
        this.elapsed,
        this.trafficPaths.getCurvatureSlowdown
      );
      nearestTrafficDist = hit.nearestTrafficDist;
      this.policeNearby = hit.policeNearby;
      if (hit.nearestTrafficDist < 5.6 && this.phys.speedKmh > 60 && this.passSfxCooldown <= 0 && this.screen === 'driving') {
        this.audio.playPassingTraffic(Math.min(1, this.phys.speedKmh / 160));
        this.passSfxCooldown = 1.6;
      }
      if (hit.collided) {
        this.phys.x += hit.pushX;
        this.phys.z += hit.pushZ;
        this.phys.vx *= 0.42;
        this.phys.vz *= 0.42;
        this.phys.damagePercent = Math.min(100, this.phys.damagePercent + hit.impactIntensity * 16);
        this.collisionFlash = Math.min(1, hit.impactIntensity);
        this.audio.playCrash(hit.impactIntensity);
        this.crashRig.triggerImpact(
          this.phys.x,
          this.phys.y,
          this.phys.z,
          hit.impactIntensity * 1.15,
          Math.sign(hit.pushX || 1),
          Math.sign(hit.pushZ || -1)
        );
      }

      if (this.screen === 'driving') {
        this.lastEnforcement = this.enforcement.update({
          dt,
          elapsed: this.elapsed,
          enabled: this.settings.trafficRulesEnabled,
          x: this.phys.x,
          z: this.phys.z,
          prevZ,
          speedKmh: this.phys.speedKmh,
          wrongWay: this.phys.wrongWay,
          steering: this.phys.steeringVisual,
          indicatorActive: this.leftInd || this.rightInd || this.hazards,
          nearestTrafficDist,
          policeNearby: this.policeNearby,
        });
      }

      // Reactive VFX particles (tire smoke, rain water spray, dust plumes, exhaust puffs, skid decals, dust motes)
      const isWet = this.weather === 'light_rain' || this.weather === 'heavy_rain';
      this.vfx.update({
        dt,
        carX: this.phys.x,
        carY: this.phys.y,
        carZ: this.phys.z,
        heading: this.phys.heading,
        speedKmh: this.phys.speedKmh,
        lateralSlip: this.phys.lateralSlip,
        rearSlipRatio: this.phys.rearSlipRatio,
        isWet,
        isDusty: this.weather === 'dusty',
        throttle: input.throttle,
        shiftPop: this.phys.shiftPopTrigger || this.phys.exhaustPopTrigger,
        isSkidding: this.phys.absActive || input.handbrake,
        quality: this.settings.graphics.vfxQuality,
      });

      // Step ballistic sparks & tumbling crash debris shards
      this.crashRig.update(dt, roadHeightY);

      // Occasional ambient thunder in heavy rain
      if (this.weather === 'heavy_rain' && this.screen === 'driving') {
        this.thunderCooldown -= dt;
        if (this.thunderCooldown <= 0) {
          this.audio.playThunder();
          this.thunderCooldown = 14 + Math.random() * 14;
        }
      }
    }

    // Update driving cameras
    this.updateCamera(dt, input.throttle);

    // Continuous procedural Web Audio update (interior filter + brake squeal)
    const brakeIntensity =
      input.brake > 0.2 && this.phys.brakeTempC > 240 && this.phys.speedKmh > 18
        ? Math.min(1, input.brake * ((this.phys.brakeTempC - 240) / 360))
        : 0;
    this.audio.update(
      this.phys.rpm,
      input.throttle,
      this.phys.boostBar,
      this.phys.speedKmh,
      this.phys.lateralSlip,
      this.leftInd || this.rightInd || this.hazards,
      this.weather,
      this.screen === 'driving' && !this.paused,
      dt,
      this.cameraMode === 'cockpit',
      brakeIntensity
    );
  }

  private updateExhaustFlames(dt: number): void {
    const fm = this.car.exhaustFlames[0]?.material as THREE.MeshBasicMaterial | undefined;
    if (!fm) return;
    if (this.flameTimer > 0) {
      this.flameTimer = Math.max(0, this.flameTimer - dt);
      fm.opacity = Math.min(0.95, this.flameTimer * 6.5);
      const sc = 0.7 + Math.random() * 0.65;
      this.car.exhaustFlames.forEach((f) => f.scale.set(1, sc, 1));
    } else {
      fm.opacity = 0;
    }
  }

  private updateCamera(dt: number, throttle: number): void {
    const h = this.phys.heading;
    _fwdVec.set(-Math.sin(h), 0, -Math.cos(h));
    _rightVec.set(Math.cos(h), 0, -Math.sin(h));

    // Menu cinematic showcase orbit around the car on the Bahrain sunset highway (Front 3/4 start)
    if (this.screen === 'menu') {
      const ang = this.elapsed * 0.16 + 2.48;
      const dist = 6.2;
      _camTargetPos.set(
        this.phys.x + Math.sin(ang) * dist,
        this.phys.y + 1.48 + Math.sin(this.elapsed * 0.35) * 0.18,
        this.phys.z + Math.cos(ang) * dist
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 4, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 4, dt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 4, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.phys.x, this.phys.y + 0.9, this.phys.z);
      return;
    }

    const shakeStrength =
      this.settings.camera.shake *
      (Math.min(1, this.phys.speedKmh / 260) * 0.045 + this.collisionFlash * 0.22);
    const sx = (Math.random() - 0.5) * shakeStrength;
    const sy = (Math.random() - 0.5) * shakeStrength;

    const baseFov = this.settings.camera.fov;
    const speedFovAdd = this.settings.motionEffects ? Math.min(14, (this.phys.speedKmh / 280) * 14 + throttle * 2) : 0;

    if (this.cameraMode === 'chase' || this.cameraMode === 'close_chase') {
      const dist =
        this.cameraMode === 'close_chase'
          ? Math.max(4.0, this.settings.camera.chaseDistance - 1.35)
          : this.settings.camera.chaseDistance;
      const height = (this.cameraMode === 'close_chase' ? 1.82 : 2.18) + this.settings.camera.heightOffset;
      _camTargetPos
        .set(this.phys.x, this.phys.y + height, this.phys.z)
        .addScaledVector(_fwdVec, -dist)
        .addScaledVector(_rightVec, this.phys.steeringVisual * -0.42);

      const dampPos = this.phys.speedKmh > 10 ? 9.5 : 6.0;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x + sx, dampPos, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y + sy, dampPos, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, dampPos, dt);

      _camLookAt.set(this.phys.x, this.phys.y + 1.05, this.phys.z).addScaledVector(_fwdVec, 11);
      _smoothLookAt.x = THREE.MathUtils.damp(_smoothLookAt.x, _camLookAt.x, 12, dt);
      _smoothLookAt.y = THREE.MathUtils.damp(_smoothLookAt.y, _camLookAt.y, 12, dt);
      _smoothLookAt.z = THREE.MathUtils.damp(_smoothLookAt.z, _camLookAt.z, 12, dt);

      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, baseFov + speedFovAdd, 5, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_smoothLookAt);
    } else if (this.cameraMode === 'cockpit') {
      // Exact driver eye position inside BMW M4 CSL LHD cockpit + subtle G-force head shift
      this.camera.position
        .set(this.phys.x, this.phys.y + 1.08 + this.settings.camera.heightOffset * 0.25, this.phys.z)
        .addScaledVector(_rightVec, -0.35 + sx * 0.15 - this.gForceX)
        .addScaledVector(_fwdVec, -0.14 - this.gForceZ);
      _camLookAt
        .set(this.phys.x, this.phys.y + 0.99 + sy * 0.2, this.phys.z)
        .addScaledVector(_rightVec, -0.32 + this.phys.steeringVisual * 0.85)
        .addScaledVector(_fwdVec, 18);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, baseFov + 4 + speedFovAdd * 0.55, 6, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_camLookAt);
    } else if (this.cameraMode === 'bonnet') {
      this.camera.position
        .set(this.phys.x, this.phys.y + 1.02 + sy * 0.4, this.phys.z)
        .addScaledVector(_fwdVec, 1.15)
        .addScaledVector(_rightVec, sx * 0.3);
      _camLookAt
        .set(this.phys.x, this.phys.y + 0.88, this.phys.z)
        .addScaledVector(_fwdVec, 24);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, baseFov + 6 + speedFovAdd * 0.8, 6, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_camLookAt);
    } else if (this.cameraMode === 'wheel') {
      // Low front wheel-arch tracking view showing steering, glowing brake disc & asphalt speed
      this.camera.position
        .set(this.phys.x, this.phys.y + 0.46 + sy * 0.25, this.phys.z)
        .addScaledVector(_fwdVec, -0.55)
        .addScaledVector(_rightVec, -1.28);
      _camLookAt
        .set(this.phys.x, this.phys.y + 0.34, this.phys.z)
        .addScaledVector(_fwdVec, 6.2)
        .addScaledVector(_rightVec, -0.82);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, baseFov + 10 + speedFovAdd * 0.9, 6, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_camLookAt);
    } else {
      // Cinematic low sweeping roadside tracking camera
      const sway = Math.sin(this.elapsed * 0.45) * 4.2;
      _camTargetPos
        .set(this.phys.x, this.phys.y + 1.35, this.phys.z)
        .addScaledVector(_fwdVec, -5.8)
        .addScaledVector(_rightVec, sway);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 3.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 3.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 3.2, dt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50 + speedFovAdd * 0.6, 4, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.phys.x, this.phys.y + 0.85, this.phys.z);
    }
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry({
      speedKmh: this.phys.speedKmh,
      rpm: this.phys.rpm,
      maxRpm: this.phys.maxRpm,
      gear: this.phys.gear,
      gearboxMode: this.gearboxMode,
      drivingMode: this.drivingMode,
      throttle:
        this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : (this.touchInput.throttle ?? 0),
      brake:
        this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : (this.touchInput.brake ?? 0),
      steering: this.phys.steeringVisual,
      boostBar: this.phys.boostBar,
      tcActive: this.phys.tcActive,
      tcEnabled: this.phys.tcEnabled,
      absActive: this.phys.absActive,
      handbrake: this.keys.has('Space') || Boolean(this.touchInput.handbrake),
      lightsOn: this.lightsOn,
      highBeam: this.highBeam,
      leftIndicator: this.leftInd,
      rightIndicator: this.rightInd,
      hazardLights: this.hazards,
      engineTempC: this.phys.engineTempC,
      fuelPercent: this.phys.fuelPercent,
      tripKm: this.phys.tripKm,
      odometerKm: this.phys.odometerKm,
      bestSpeedKmh: this.phys.bestSpeedKmh,
      damagePercent: this.phys.damagePercent,
      isDrifting: this.phys.isDrifting,
      driftAngleDeg: this.phys.driftAngleDeg,
      driftScore: this.phys.driftScore,
      driftCombo: this.phys.driftCombo,
      driftBest: this.phys.driftBest,
      speedTestState: this.phys.speedTestState,
      speedTest0to100: this.phys.speedTest0to100,
      speedTest0to200: this.phys.speedTest0to200,
      speedTestQuarterMile: this.phys.speedTestQuarterMile,
      timeTrialActive: this.phys.timeTrialActive,
      timeTrialTime: this.phys.timeTrialTime,
      timeTrialBest: this.phys.timeTrialBest,
      timeTrialCheckpoint: this.phys.timeTrialCheckpoint,
      timeTrialTotalCheckpoints: this.phys.timeTrialTotalCheckpoints,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      cameraMode: this.cameraMode,
      gameMode: this.gameMode,
      roadSectionName: getRoadSectionName(this.phys.z),
      controllerName: this.controllerName,
      fps: this.currentFps,
      paused: this.paused,
      wrongWay: this.phys.wrongWay,
      collisionFlash: this.collisionFlash,
      shiftFlash: this.shiftFlashTimer > 0,
      speedLimitKmh: this.lastEnforcement.speedLimitKmh,
      activeViolation: this.lastEnforcement.activeViolation,
      totalFinesBD: this.lastEnforcement.totalFinesBD,
      violationCount: this.lastEnforcement.violationCount,
      radarFlash: this.lastEnforcement.radarFlash,
      brakeTempC: this.phys.brakeTempC,
      tireTempC: this.phys.tireTempC,
      tireWearPercent: this.phys.tireWearPercent,
      seatbeltWarning: this.phys.speedKmh > 18 && this.phys.tripKm < 0.08,
      engineWarning: this.phys.damagePercent > 50 || this.phys.engineTempC > 112,
      policeNearby: this.policeNearby,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.vfx.dispose();
    this.crashRig.dispose();
    this.car.dispose();
    this.traffic.dispose();
    this.trafficPaths.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
