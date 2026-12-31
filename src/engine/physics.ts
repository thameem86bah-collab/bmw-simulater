import {
  CarConfig,
  ComputedSpecs,
  DrivingMode,
  GameMode,
  GearboxMode,
  WeatherType,
  computeCarSpecs,
} from '../types';

// =========================================================================
// SHARED BAHRAIN HIGHWAY GEOMETRY MATH (Seamless 4800m looping corridor)
// Sheikh Isa Bin Salman Highway: sweeping coastal curves & gentle elevation
// =========================================================================
export const HIGHWAY_LOOP_LENGTH = 4800; // meters
export const CARRIAGEWAY_WIDTH = 15.6; // 4 lanes * 3.9m per direction
export const MEDIAN_HALF_WIDTH = 1.6;
export const SHOULDER_WIDTH = 2.8;
export const OUTER_BARRIER_OFFSET = MEDIAN_HALF_WIDTH + CARRIAGEWAY_WIDTH + SHOULDER_WIDTH; // ~20.0m from centerline
export const LANE_WIDTH = CARRIAGEWAY_WIDTH / 4; // 3.9m

// Seamless periodic functions (exact period = HIGHWAY_LOOP_LENGTH)
const K1 = (Math.PI * 2) / HIGHWAY_LOOP_LENGTH;

export function wrapRoadZ(z: number): number {
  let wz = z % HIGHWAY_LOOP_LENGTH;
  if (wz > 0) wz -= HIGHWAY_LOOP_LENGTH; // Keep in [-HIGHWAY_LOOP_LENGTH, 0]
  return wz;
}

export function roadCenterX(z: number): number {
  // Smooth grand highway sweepers inspired by Sheikh Isa Bin Salman Hwy
  return (
    Math.sin(z * K1) * 85 +
    Math.sin(z * K1 * 2 + 0.7) * 32 +
    Math.cos(z * K1 * 3 - 0.4) * 14
  );
}

export function roadTangentDXDZ(z: number): number {
  return (
    Math.cos(z * K1) * 85 * K1 +
    Math.cos(z * K1 * 2 + 0.7) * 32 * K1 * 2 -
    Math.sin(z * K1 * 3 - 0.4) * 14 * K1 * 3
  );
}

export function roadHeightY(z: number): number {
  // Gentle causeway rise & overpass undulations
  return (
    Math.max(0, Math.sin(z * K1 * 2) * 3.2 + 1.2) +
    Math.sin(z * K1 * 4 + 1.1) * 0.9 +
    0.9
  );
}

export function roadSlopeDYDZ(z: number): number {
  const h1 = roadHeightY(z + 0.5);
  const h0 = roadHeightY(z - 0.5);
  return h1 - h0;
}

// Get right-side northbound/westbound carriageway lane center X offset from roadCenterX
export function getLaneOffsetX(laneIndex: number): number {
  // Lanes 0..3 are right carriageway (heading -Z, player's default direction)
  // Lanes 4..7 are left carriageway (heading +Z, oncoming traffic)
  if (laneIndex < 4) {
    return MEDIAN_HALF_WIDTH + LANE_WIDTH * (laneIndex + 0.5);
  }
  const on = laneIndex - 4;
  return -(MEDIAN_HALF_WIDTH + LANE_WIDTH * (on + 0.5));
}

export function getRoadSectionName(z: number): string {
  const wz = Math.abs(wrapRoadZ(z));
  if (wz < 850) return 'Seef District · Sheikh Isa Bin Salman Hwy';
  if (wz < 1750) return 'Bahrain Bay & World Trade Center';
  if (wz < 2650) return 'Bahrain Financial Harbour · Diplomatic Area';
  if (wz < 3650) return 'Juffair & Al Fateh · Corniche Blvd';
  return 'Saar & Budaiya Interchange · Manama West';
}

export interface InputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steerLeft: number; // 0..1
  steerRight: number; // 0..1
  handbrake: boolean;
  shiftUpRequest: boolean;
  shiftDownRequest: boolean;
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // rad, 0 faces -Z
  vx: number; // world m/s
  vz: number;
  localSpeedFwd: number; // m/s (+ forward)
  localSpeedLat: number; // m/s (+ right)
  speedKmh: number;
  yawRate: number;
  steerAngle: number; // front wheel rad
  steeringVisual: number; // -1..1 for steering wheel
  rpm: number;
  maxRpm: number;
  gear: number; // -1=R, 0=N, 1..8
  shiftTimer: number; // >0 while shifting
  shiftPopTrigger: boolean;
  exhaustPopTrigger: boolean;
  boostBar: number; // 0..1.7 bar
  wheelSpinAng: number;
  rearSlipRatio: number;
  lateralSlip: number; // 0..1 for tire squeal
  tcActive: boolean;
  tcEnabled: boolean;
  absActive: boolean;
  chassisPitch: number; // rad (dive/squat)
  chassisRoll: number; // rad (body roll)
  suspTravel: [number, number, number, number]; // FL, FR, RL, RR
  engineTempC: number;
  fuelPercent: number;
  tripKm: number;
  odometerKm: number;
  bestSpeedKmh: number;
  damagePercent: number;
  isDrifting: boolean;
  driftAngleDeg: number;
  driftScore: number;
  driftCombo: number;
  driftBest: number;
  driftBankTimer: number;
  speedTestState: 'idle' | 'ready' | 'running' | 'done';
  speedTestTimer: number;
  speedTestDist: number;
  speedTest0to100: number | null;
  speedTest0to200: number | null;
  speedTestQuarterMile: number | null;
  timeTrialActive: boolean;
  timeTrialTime: number;
  timeTrialBest: number | null;
  timeTrialCheckpoint: number;
  timeTrialTotalCheckpoints: number;
  collisionIntensity: number; // 0..1 one-shot frame trigger
  wrongWay: boolean;
  prevThrottle: number;
  prevSpeedFwd: number;
  brakeTempC: number;
  tireTempC: number;
  tireWearPercent: number;
}

// Real ZF 8HP76 M Steptronic gear ratios for G82 BMW M4 CSL
const GEAR_RATIOS = [0, 4.714, 3.143, 2.106, 1.667, 1.285, 1.0, 0.839, 0.667];
const REVERSE_RATIO = -3.3;
const FINAL_DRIVE = 3.15;
const WHEEL_RADIUS = 0.345;
const IDLE_RPM = 820;
const MAX_RPM = 7200;

export function getWeatherGripMultiplier(weather: WeatherType): number {
  switch (weather) {
    case 'sunny':
      return 1.0;
    case 'sunset':
      return 0.99;
    case 'blue_hour':
      return 0.97;
    case 'dusty':
      return 0.91;
    case 'cloudy':
      return 0.96;
    case 'night':
      return 0.94;
    case 'fog':
      return 0.88;
    case 'light_rain':
      return 0.72;
    case 'heavy_rain':
      return 0.56;
  }
}

// S58 3.0L Twin-Turbo Inline-6 normalized torque curve (0..1)
function s58TorqueCurve(rpm: number): number {
  if (rpm < 1000) return 0.42;
  if (rpm < 2750) {
    return 0.42 + ((rpm - 1000) / 1750) * 0.58;
  }
  if (rpm <= 5500) return 1.0; // flat twin-turbo torque plateau
  if (rpm <= 6500) return 1.0 - ((rpm - 5500) / 1000) * 0.08;
  return Math.max(0.72, 0.92 - ((rpm - 6500) / 700) * 0.16);
}

export function createInitialPhysicsState(
  bestSpeedKmh = 0,
  driftBest = 0,
  timeTrialBest: number | null = null,
  odometerKm = 0
): VehiclePhysicsState {
  const startZ = -180;
  const startX = roadCenterX(startZ) + getLaneOffsetX(1);
  const startY = roadHeightY(startZ);
  return {
    x: startX,
    y: startY,
    z: startZ,
    heading: Math.atan(roadTangentDXDZ(startZ)),
    vx: 0,
    vz: 0,
    localSpeedFwd: 0,
    localSpeedLat: 0,
    speedKmh: 0,
    yawRate: 0,
    steerAngle: 0,
    steeringVisual: 0,
    rpm: IDLE_RPM,
    maxRpm: MAX_RPM,
    gear: 1,
    shiftTimer: 0,
    shiftPopTrigger: false,
    exhaustPopTrigger: false,
    boostBar: 0,
    wheelSpinAng: 0,
    rearSlipRatio: 0,
    lateralSlip: 0,
    tcActive: false,
    tcEnabled: true,
    absActive: false,
    chassisPitch: 0,
    chassisRoll: 0,
    suspTravel: [0, 0, 0, 0],
    engineTempC: 72,
    fuelPercent: 94,
    tripKm: 0,
    odometerKm,
    bestSpeedKmh,
    damagePercent: 0,
    isDrifting: false,
    driftAngleDeg: 0,
    driftScore: 0,
    driftCombo: 1,
    driftBest,
    driftBankTimer: 0,
    speedTestState: 'idle',
    speedTestTimer: 0,
    speedTestDist: 0,
    speedTest0to100: null,
    speedTest0to200: null,
    speedTestQuarterMile: null,
    timeTrialActive: false,
    timeTrialTime: 0,
    timeTrialBest,
    timeTrialCheckpoint: 0,
    timeTrialTotalCheckpoints: 8,
    collisionIntensity: 0,
    wrongWay: false,
    prevThrottle: 0,
    prevSpeedFwd: 0,
    brakeTempC: 65,
    tireTempC: 36,
    tireWearPercent: 0,
  };
}

export function resetVehicleOnRoad(state: VehiclePhysicsState): void {
  const z = wrapRoadZ(state.z);
  state.z = z;
  state.x = roadCenterX(z) + getLaneOffsetX(1);
  state.y = roadHeightY(z);
  state.heading = Math.atan(roadTangentDXDZ(z));
  state.vx = 0;
  state.vz = 0;
  state.localSpeedFwd = 0;
  state.localSpeedLat = 0;
  state.speedKmh = 0;
  state.yawRate = 0;
  state.gear = 1;
  state.rpm = IDLE_RPM;
  state.boostBar = 0;
  state.chassisPitch = 0;
  state.chassisRoll = 0;
  state.damagePercent = 0;
  state.fuelPercent = Math.max(state.fuelPercent, 60);
  state.driftScore = 0;
  state.driftCombo = 1;
  state.isDrifting = false;
  state.brakeTempC = 65;
  state.tireTempC = 36;
  state.tireWearPercent = 0;
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  input: InputState,
  config: CarConfig,
  specs: ComputedSpecs,
  drivingMode: DrivingMode,
  gearboxMode: GearboxMode,
  weather: WeatherType,
  gameMode: GameMode,
  dtRaw: number
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  state.shiftPopTrigger = false;
  state.exhaustPopTrigger = false;
  state.collisionIntensity = 0;
  state.tcActive = false;
  state.absActive = false;

  // Driving mode parameters
  const modeCfg = {
    comfort: { throttleExp: 1.35, steerSpeed: 4.5, tcThreshold: 0.14, shiftRpm: 5100, damper: 0.85, popChance: 0.12 },
    sport: { throttleExp: 1.0, steerSpeed: 5.5, tcThreshold: 0.28, shiftRpm: 6250, damper: 1.05, popChance: 0.45 },
    sport_plus: { throttleExp: 0.78, steerSpeed: 6.4, tcThreshold: 0.46, shiftRpm: 6850, damper: 1.25, popChance: 0.85 },
    track: { throttleExp: 0.65, steerSpeed: 7.2, tcThreshold: 0.78, shiftRpm: 7050, damper: 1.45, popChance: 1.0 },
  }[drivingMode];

  const throttleIn = Math.pow(Math.min(1, Math.max(0, input.throttle)), modeCfg.throttleExp);
  const brakeIn = Math.min(1, Math.max(0, input.brake));
  const steerInput = input.steerLeft - input.steerRight; // +1 left, -1 right

  // Transform world velocity into car local frame (forward = -Z rotated by heading)
  // Heading = 0 -> fwd = (0, -1), right = (1, 0)
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);
  const fwdX = -sinH;
  const fwdZ = -cosH;
  const rightX = cosH;
  const rightZ = -sinH;

  let vFwd = state.vx * fwdX + state.vz * fwdZ;
  let vLat = state.vx * rightX + state.vz * rightZ;
  state.localSpeedFwd = vFwd;
  state.localSpeedLat = vLat;
  const absSpeed = Math.hypot(vFwd, vLat);
  const speedKmh = absSpeed * 3.6;

  // Steering angle with realistic speed-sensitive rack
  const maxSteer = 0.52 / (1 + speedKmh * 0.0115); // sharper at low speed, stable at 250 km/h
  const targetSteer = steerInput * maxSteer;
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, dt * modeCfg.steerSpeed * 2.0);
  state.steeringVisual += (steerInput - state.steeringVisual) * Math.min(1, dt * 8.5);

  // Automatic / Manual gear shifting
  if (state.shiftTimer > 0) {
    state.shiftTimer = Math.max(0, state.shiftTimer - dt);
  }

  // Handle Reverse smoothly when pressing brake while nearly stopped
  let actualThrottle = throttleIn;
  let actualBrake = brakeIn;
  if (state.gear === -1) {
    actualThrottle = brakeIn;
    actualBrake = throttleIn;
    if (throttleIn > 0.2 && vFwd > -0.8) {
      state.gear = 1;
      state.shiftTimer = specs.shiftTimeS;
    }
  } else if (vFwd < 0.8 && brakeIn > 0.25 && throttleIn < 0.05 && gearboxMode === 'auto') {
    state.gear = -1;
    state.shiftTimer = specs.shiftTimeS;
  }

  if (input.shiftUpRequest && state.gear < 8 && state.shiftTimer <= 0) {
    state.gear = state.gear === -1 ? 0 : state.gear + 1;
    state.shiftTimer = specs.shiftTimeS;
    if (state.rpm > 4200) state.shiftPopTrigger = true;
  }
  if (input.shiftDownRequest && state.gear > -1 && state.shiftTimer <= 0) {
    state.gear -= 1;
    state.shiftTimer = specs.shiftTimeS;
    if (state.gear >= 1 && vFwd > 8) state.exhaustPopTrigger = true;
  }

  // Automatic gear shifts
  if (gearboxMode === 'auto' && state.gear >= 1 && state.shiftTimer <= 0) {
    const upshiftRpm = throttleIn > 0.72 ? modeCfg.shiftRpm : Math.min(modeCfg.shiftRpm, 2400 + throttleIn * 4100);
    if (state.rpm > upshiftRpm && state.gear < 8 && vFwd > 5) {
      state.gear += 1;
      state.shiftTimer = specs.shiftTimeS;
      if (throttleIn > 0.55 && modeCfg.popChance > 0.35) state.shiftPopTrigger = true;
    } else if (state.rpm < (throttleIn > 0.75 ? 4100 : 1650) && state.gear > 1) {
      const nextRatio = GEAR_RATIOS[state.gear - 1];
      const nextRpm = (Math.abs(vFwd) / WHEEL_RADIUS) * nextRatio * FINAL_DRIVE * (60 / (Math.PI * 2));
      if (nextRpm < MAX_RPM - 350) {
        state.gear -= 1;
        state.shiftTimer = specs.shiftTimeS * 0.9;
        if (modeCfg.popChance > 0.5 && vFwd > 14) state.exhaustPopTrigger = true;
      }
    }
  }

  // Lift-off exhaust crackle / pops in Sport+ / Track
  if (
    state.prevThrottle > 0.55 &&
    throttleIn < 0.1 &&
    state.rpm > 3400 &&
    Math.random() < modeCfg.popChance * 0.65
  ) {
    state.exhaustPopTrigger = true;
  }
  state.prevThrottle = throttleIn;

  // Gear ratio & RPM coupling
  const gearRatio =
    state.gear === -1 ? REVERSE_RATIO : state.gear === 0 ? 0 : GEAR_RATIOS[state.gear];
  const wheelOmega = vFwd / WHEEL_RADIUS;
  const coupledRpm = Math.abs(wheelOmega * gearRatio * FINAL_DRIVE) * (60 / (Math.PI * 2));
  const revMatchRpm =
    state.gear === 0 ? IDLE_RPM + actualThrottle * (MAX_RPM - IDLE_RPM) : Math.max(IDLE_RPM, coupledRpm);
  const targetRpm =
    actualThrottle > 0.2 && Math.abs(vFwd) < 4
      ? Math.max(revMatchRpm, IDLE_RPM + 1850 * actualThrottle)
      : Math.min(MAX_RPM, revMatchRpm);
  state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * (state.gear === 0 ? 10 : 14));
  state.rpm = Math.min(MAX_RPM + 120, Math.max(IDLE_RPM, state.rpm));

  // Twin-turbo boost simulation (S58 runs ~1.7 bar peak stock)
  const targetBoost =
    state.shiftTimer > 0
      ? 0.2
      : actualThrottle * (0.35 + (state.rpm / MAX_RPM) * 1.35) * (0.9 + config.performance.turboStage * 0.08);
  state.boostBar += (Math.max(0, targetBoost) - state.boostBar) * Math.min(1, dt * specs.turboSpoolRate);

  // Compute wheel driving force (RWD!)
  const shiftTorqueCut = state.shiftTimer > 0 ? 0.12 : 1.0;
  const turboFactor = 0.72 + Math.min(1, state.boostBar / 1.55) * 0.28;
  const damageFactor = 1.0 - (state.damagePercent / 100) * 0.22;
  const fuelFactor = state.fuelPercent > 0.5 ? 1.0 : 0.15;

  const engineTorque =
    specs.torqueNm *
    s58TorqueCurve(state.rpm) *
    actualThrottle *
    shiftTorqueCut *
    turboFactor *
    damageFactor *
    fuelFactor;

  const revLimiter = state.rpm > MAX_RPM - 80 ? 0.2 : 1.0;
  const driveForceRaw =
    state.gear === 0
      ? 0
      : (engineTorque * gearRatio * FINAL_DRIVE * 0.90) / WHEEL_RADIUS * revLimiter;

  // Engine braking when off-throttle in gear
  const engineBrakeForce =
    state.gear !== 0 && actualThrottle < 0.05 && Math.abs(vFwd) > 1.5
      ? -Math.sign(vFwd) * (120 + state.rpm * 0.24) * Math.abs(gearRatio) * 0.25
      : 0;

  // Weather + tire compound grip
  const weatherGrip = getWeatherGripMultiplier(weather);
  const tireGrip = specs.gripFactor * weatherGrip;
  const mass = specs.weightKg;
  const g = 9.81;
  const maxTractionForce = mass * g * 1.04 * tireGrip; // longitudinal limit

  // Rear-wheel drive slip & traction control
  let driveForce = driveForceRaw;
  const rearLoad = mass * g * 0.51 + Math.max(0, state.chassisPitch) * mass * 2.2;
  const rearMaxTraction = rearLoad * 1.08 * tireGrip * (input.handbrake ? 0.2 : 1.0);
  const slipDemand = Math.abs(driveForceRaw) / Math.max(1, rearMaxTraction);

  state.rearSlipRatio = Math.max(0, slipDemand - 0.85);

  if (state.tcEnabled && slipDemand > 0.92 + modeCfg.tcThreshold && actualThrottle > 0.3) {
    state.tcActive = true;
    const cap = rearMaxTraction * (0.98 + modeCfg.tcThreshold * 0.55);
    driveForce = Math.sign(driveForceRaw) * Math.min(Math.abs(driveForceRaw), cap);
  }

  // Braking force with ABS modulation
  let brakeForce = 0;
  if (actualBrake > 0.02 && Math.abs(vFwd) > 0.1) {
    const rawBrake = actualBrake * 19500 * specs.brakeFactor;
    if (rawBrake > maxTractionForce * 0.98 && speedKmh > 22) {
      state.absActive = true;
      brakeForce = -Math.sign(vFwd) * maxTractionForce * 0.98;
    } else {
      brakeForce = -Math.sign(vFwd) * rawBrake;
    }
  } else if (actualBrake > 0.02 && Math.abs(vFwd) <= 0.1) {
    vFwd = 0;
  }

  // Handbrake locks rear wheels (initiates drifts!)
  if (input.handbrake && Math.abs(vFwd) > 0.5) {
    brakeForce += -Math.sign(vFwd) * 9500;
  }

  // Aerodynamic drag & rolling resistance
  const aeroDrag = 0.5 * 1.225 * 0.34 * 2.32 * vFwd * Math.abs(vFwd);
  const rollingRes = -Math.sign(vFwd) * Math.min(Math.abs(vFwd) * 320, mass * g * 0.014);

  // Soft top-speed electronic/drag envelope matching tuned specs
  const maxSpeedMs = specs.topSpeedKmh / 3.6;
  const speedCapFactor =
    vFwd > maxSpeedMs * 0.96 ? Math.max(0, 1 - (vFwd - maxSpeedMs * 0.96) / 6) : 1;

  const netFwdForce = driveForce * speedCapFactor + engineBrakeForce + brakeForce - aeroDrag + rollingRes;
  const accelFwd = netFwdForce / mass;

  vFwd += accelFwd * dt;
  // Prevent brake reversing from tiny overshoot
  if (actualBrake > 0.05 && actualThrottle < 0.05 && Math.sign(vFwd) !== Math.sign(state.localSpeedFwd) && Math.abs(state.localSpeedFwd) < 1.2 && state.gear !== -1) {
    vFwd = 0;
  }

  // Lateral grip & RWD yaw / oversteer / drift physics
  const wheelbase = 2.86;
  const bicycleYawRate = (vFwd / wheelbase) * Math.tan(state.steerAngle);
  // Extra rear slip when applying hard throttle in Sport+/Track or handbrake
  const powerOversteerBoost =
    actualThrottle > 0.45 && Math.abs(state.steerAngle) > 0.04
      ? (1 + (slipDemand - 0.6) * 0.95) * (state.tcEnabled ? 0.52 + modeCfg.tcThreshold * 0.8 : 1.38)
      : 1.0;

  const rearLatGrip = input.handbrake ? 0.32 : Math.max(0.46, 1.0 - Math.max(0, slipDemand - 0.95) * 0.38);
  const targetYawRate = bicycleYawRate * Math.min(1.65, powerOversteerBoost) * (vFwd >= 0 ? 1 : 1);

  const yawDamp = Math.min(1, dt * (5.2 + specs.diffLockFactor * 2.5));
  state.yawRate += (targetYawRate - state.yawRate) * yawDamp;

  // Compute lateral velocity dissipation (Pacejka-like bite scaled by weather/tires)
  const effectiveLatGrip = tireGrip * rearLatGrip * (speedKmh > 10 ? 1.0 : 1.6);
  const targetLatDamp = Math.min(1, dt * 6.8 * effectiveLatGrip);
  // Centrifugal force creates realistic drift slip outward when cornering hard
  vLat += (state.yawRate * vFwd * (input.handbrake ? 0.28 : Math.max(0.02, 0.14 / tireGrip))) * dt;
  vLat -= vLat * targetLatDamp;

  // Clamp tiny idle drift
  if (Math.abs(vFwd) < 0.08 && Math.abs(vLat) < 0.08 && actualThrottle < 0.02) {
    vFwd = 0;
    vLat = 0;
    state.yawRate = 0;
  }

  // Update heading & world velocity
  state.heading += state.yawRate * dt;
  const newSin = Math.sin(state.heading);
  const newCos = Math.cos(state.heading);
  const nFwdX = -newSin;
  const nFwdZ = -newCos;
  const nRightX = newCos;
  const nRightZ = -newSin;

  state.vx = nFwdX * vFwd + nRightX * vLat;
  state.vz = nFwdZ * vFwd + nRightZ * vLat;

  // Integrate world position
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Seamless highway loop wrapping (adjusts X offset seamlessly since roadCenterX is periodic!)
  if (state.z < -HIGHWAY_LOOP_LENGTH) {
    state.z += HIGHWAY_LOOP_LENGTH;
  } else if (state.z > 0) {
    state.z -= HIGHWAY_LOOP_LENGTH;
  }

  // Smooth ground height following
  state.y = roadHeightY(state.z);

  // Highway barrier collision detection (center concrete median & outer guardrail)
  const rcX = roadCenterX(state.z);
  const relX = state.x - rcX;
  const minRight = MEDIAN_HALF_WIDTH + 1.02;
  const maxRight = OUTER_BARRIER_OFFSET - 1.15;
  const maxLeft = -(OUTER_BARRIER_OFFSET - 1.15);
  const minLeft = -(MEDIAN_HALF_WIDTH + 1.02);

  let hitBarrier = false;
  if (relX >= 0) {
    // On westbound carriageway (right side)
    if (relX < minRight) {
      state.x = rcX + minRight;
      hitBarrier = true;
    } else if (relX > maxRight) {
      state.x = rcX + maxRight;
      hitBarrier = true;
    }
  } else {
    // On eastbound oncoming carriageway (left side)
    if (relX > minLeft) {
      state.x = rcX + minLeft;
      hitBarrier = true;
    } else if (relX < maxLeft) {
      state.x = rcX + maxLeft;
      hitBarrier = true;
    }
  }

  if (hitBarrier) {
    const impactSpeed = Math.abs(state.vx) + Math.abs(state.vz) * 0.16;
    state.vx *= -0.25;
    state.vz *= 0.84;
    if (impactSpeed > 4.5) {
      const intensity = Math.min(1, impactSpeed / 32);
      state.collisionIntensity = Math.max(state.collisionIntensity, intensity);
      state.damagePercent = Math.min(100, state.damagePercent + intensity * 14);
    }
  }

  // Detect wrong-way driving
  const tangentX = roadTangentDXDZ(state.z);
  const roadFwdX = -tangentX;
  const roadFwdZ = -1;
  const dotHeading = nFwdX * roadFwdX + nFwdZ * roadFwdZ;
  const onRightSide = relX >= 0;
  state.wrongWay =
    speedKmh > 25 && ((onRightSide && dotHeading < -0.35) || (!onRightSide && dotHeading > 0.35));

  // Chassis weight transfer (pitch & roll) + suspension travel
  const accelLat = state.yawRate * vFwd;
  const targetPitch = THREE_CLAMP((vFwd - state.prevSpeedFwd) / dt * 0.0042 / specs.suspensionStiffness, -0.055, 0.055);
  const targetRoll = THREE_CLAMP(-accelLat * 0.0034 / specs.suspensionStiffness, -0.068, 0.068);
  state.prevSpeedFwd = vFwd;

  const dampSusp = Math.min(1, dt * 8.5 * modeCfg.damper);
  state.chassisPitch += (targetPitch - state.chassisPitch) * dampSusp;
  state.chassisRoll += (targetRoll - state.chassisRoll) * dampSusp;

  // Per-corner suspension offsets (FL, FR, RL, RR) + subtle asphalt micro-bump
  const bumpFreq = Math.sin(state.z * 0.9) * Math.min(0.014, speedKmh * 0.00008);
  state.suspTravel[0] = -state.chassisPitch * 0.32 + state.chassisRoll * 0.25 + bumpFreq;
  state.suspTravel[1] = -state.chassisPitch * 0.32 - state.chassisRoll * 0.25 - bumpFreq;
  state.suspTravel[2] = state.chassisPitch * 0.32 + state.chassisRoll * 0.25 - bumpFreq * 0.8;
  state.suspTravel[3] = state.chassisPitch * 0.32 - state.chassisRoll * 0.25 + bumpFreq * 0.8;

  // Wheel rotation
  state.wheelSpinAng += (vFwd / WHEEL_RADIUS) * dt * (1 + state.rearSlipRatio * 0.45);

  // Speed & distance stats
  state.speedKmh = Math.hypot(state.vx, state.vz) * 3.6;
  const distKm = (Math.hypot(state.vx, state.vz) * dt) / 1000;
  state.tripKm += distKm;
  state.odometerKm += distKm;
  if (state.speedKmh > state.bestSpeedKmh) state.bestSpeedKmh = state.speedKmh;

  // Fuel consumption & engine oil temperature
  const fuelBurn = (0.0012 + actualThrottle * 0.014 * (state.rpm / MAX_RPM) * specs.powerFactor) * dt;
  state.fuelPercent = Math.max(0, state.fuelPercent - fuelBurn);
  const targetTemp = 88 + actualThrottle * 24 + (state.rpm / MAX_RPM) * 10 - Math.min(8, speedKmh * 0.025);
  state.engineTempC += (targetTemp - state.engineTempC) * Math.min(1, dt * 0.14);

  // Brake disc temperature (heats under hard braking, cools with speed airflow)
  const brakeHeat = actualBrake * Math.min(1, speedKmh / 90) * 145 * dt;
  const brakeCool = (0.28 + speedKmh * 0.009) * (state.brakeTempC - 42) * dt;
  state.brakeTempC = Math.max(42, Math.min(860, state.brakeTempC + brakeHeat - brakeCool));

  // Tire temperature & gradual tread wear
  const slipWork = state.lateralSlip + state.rearSlipRatio * 0.8 + Math.abs(accelLat) * 0.012;
  const targetTireTemp = 38 + Math.min(78, slipWork * 68 + speedKmh * 0.12);
  state.tireTempC += (targetTireTemp - state.tireTempC) * Math.min(1, dt * 0.16);
  if (slipWork > 0.25 && speedKmh > 12) {
    state.tireWearPercent = Math.min(100, state.tireWearPercent + slipWork * 0.032 * dt);
  }

  // Lateral slip & drift scoring
  const driftAngle = vFwd > 2.5 ? Math.abs(Math.atan2(vLat, vFwd)) : 0;
  const driftAngleDeg = (driftAngle * 180) / Math.PI;
  state.driftAngleDeg = driftAngleDeg;
  state.lateralSlip = Math.min(1, Math.max(0, (driftAngleDeg - 4) / 28 + state.rearSlipRatio * 0.45));
  state.isDrifting = speedKmh > 32 && (driftAngleDeg > 9.5 || (input.handbrake && driftAngleDeg > 5));

  if (state.isDrifting) {
    state.driftBankTimer = 1.6;
    const pts = Math.round(driftAngleDeg * (speedKmh * 0.25) * dt * 2.2 * state.driftCombo);
    state.driftScore += pts;
    state.driftCombo = Math.min(8, state.driftCombo + dt * 0.55);
    if (state.driftScore > state.driftBest) state.driftBest = state.driftScore;
  } else if (state.driftBankTimer > 0) {
    state.driftBankTimer -= dt;
    if (state.driftBankTimer <= 0 && gameMode !== 'drift') {
      state.driftCombo = 1;
    } else if (state.driftBankTimer <= 0) {
      state.driftScore = 0;
      state.driftCombo = 1;
    }
  }

  // Speed Test Mode (0-100, 0-200, 1/4 mile = 402.3m)
  if (gameMode === 'speed_test') {
    if (state.speedTestState === 'ready' && actualThrottle > 0.1 && speedKmh > 1.5) {
      state.speedTestState = 'running';
      state.speedTestTimer = 0;
      state.speedTestDist = 0;
      state.speedTest0to100 = null;
      state.speedTest0to200 = null;
      state.speedTestQuarterMile = null;
    } else if (state.speedTestState === 'running') {
      state.speedTestTimer += dt;
      state.speedTestDist += Math.hypot(state.vx, state.vz) * dt;
      if (state.speedTest0to100 === null && state.speedKmh >= 100) {
        state.speedTest0to100 = Number(state.speedTestTimer.toFixed(2));
      }
      if (state.speedTest0to200 === null && state.speedKmh >= 200) {
        state.speedTest0to200 = Number(state.speedTestTimer.toFixed(2));
      }
      if (state.speedTestQuarterMile === null && state.speedTestDist >= 402.336) {
        state.speedTestQuarterMile = Number(state.speedTestTimer.toFixed(2));
        state.speedTestState = 'done';
      }
    }
  }

  // Time Trial checkpoint logic (8 checkpoints spread across the 4800m highway loop)
  if (gameMode === 'time_trial' && state.timeTrialActive) {
    state.timeTrialTime += dt;
    const cpSpacing = HIGHWAY_LOOP_LENGTH / state.timeTrialTotalCheckpoints;
    const currentDist = Math.abs(wrapRoadZ(state.z));
    const expectedDist = ((state.timeTrialCheckpoint + 1) * cpSpacing) % HIGHWAY_LOOP_LENGTH;
    if (Math.abs(currentDist - expectedDist) < 35 || (state.timeTrialCheckpoint === state.timeTrialTotalCheckpoints - 1 && currentDist < 220)) {
      state.timeTrialCheckpoint += 1;
      if (state.timeTrialCheckpoint >= state.timeTrialTotalCheckpoints) {
        if (state.timeTrialBest === null || state.timeTrialTime < state.timeTrialBest) {
          state.timeTrialBest = Number(state.timeTrialTime.toFixed(2));
        }
        state.timeTrialActive = false;
      }
    }
  }
}

function THREE_CLAMP(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function pollGamepad(prevButtons: boolean[]): {
  input: Partial<InputState>;
  controllerName: string | null;
  buttons: boolean[];
  justPressedCamera: boolean;
  justPressedHorn: boolean;
  justPressedHandbrake: boolean;
  justPressedShiftUp: boolean;
  justPressedShiftDown: boolean;
} {
  const empty = {
    input: {},
    controllerName: null,
    buttons: [],
    justPressedCamera: false,
    justPressedHorn: false,
    justPressedHandbrake: false,
    justPressedShiftUp: false,
    justPressedShiftDown: false,
  };
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return empty;
  const pads = navigator.getGamepads();
  const pad = pads.find((p) => p && p.connected);
  if (!pad) return empty;

  const dead = (v: number) => (Math.abs(v) < 0.08 ? 0 : (v - Math.sign(v) * 0.08) / 0.92);
  const steerAxis = dead(pad.axes[0] ?? 0);
  // Support triggers (Xbox/PS) or pedal axes (wheel)
  const rt = pad.buttons[7]?.value ?? 0;
  const lt = pad.buttons[6]?.value ?? 0;

  const btns = pad.buttons.map((b) => b.pressed);
  const just = (i: number) => Boolean(btns[i] && !prevButtons[i]);

  return {
    input: {
      steerLeft: steerAxis < 0 ? -steerAxis : 0,
      steerRight: steerAxis > 0 ? steerAxis : 0,
      throttle: rt,
      brake: lt,
      handbrake: Boolean(btns[0] || btns[1]),
      shiftUpRequest: just(5), // RB / R1
      shiftDownRequest: just(4), // LB / L1
    },
    controllerName: pad.id.slice(0, 32),
    buttons: btns,
    justPressedCamera: just(3), // Y / Triangle
    justPressedHorn: Boolean(btns[10]), // L3
    justPressedHandbrake: Boolean(btns[0]),
    justPressedShiftUp: just(5),
    justPressedShiftDown: just(4),
  };
}

export function getSpecs(config: CarConfig): ComputedSpecs {
  return computeCarSpecs(config);
}
