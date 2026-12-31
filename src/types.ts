export type PaintFinish = 'metallic' | 'matte' | 'frozen' | 'gloss';

export type WheelDesign = '827m_star' | '1000m_y' | 'track_multi';
export type TireCompound = 'street' | 'sport' | 'cup2r' | 'slick';
export type ExhaustType = 'stock' | 'sport' | 'performance';
export type SpoilerStyle = 'ducktail' | 'csl_lip' | 'gt_wing' | 'none';
export type SplitterStyle = 'standard' | 'csl_carbon' | 'track_race';
export type DiffuserStyle = 'standard' | 'carbon_fin' | 'gt_race';
export type MirrorStyle = 'body' | 'carbon' | 'm_aero';

export type DrivingMode = 'comfort' | 'sport' | 'sport_plus' | 'track';
export type GearboxMode = 'auto' | 'manual';
export type CameraMode = 'chase' | 'close_chase' | 'cockpit' | 'bonnet' | 'wheel' | 'cinematic';
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type WeatherType =
  | 'sunny'
  | 'dusty'
  | 'cloudy'
  | 'sunset'
  | 'blue_hour'
  | 'night'
  | 'light_rain'
  | 'heavy_rain'
  | 'fog';
export type TrafficDensityPreset = 'low' | 'medium' | 'high' | 'extreme';
export type GameMode = 'free_roam' | 'speed_test' | 'time_trial' | 'drift';
export type AppScreen = 'menu' | 'driving' | 'garage' | 'settings';
export type GarageTab = 'paint' | 'wheels' | 'body' | 'performance' | 'exhaust';

export interface PerformanceUpgrades {
  engineStage: number; // 0: Stock, 1: Stage 1, 2: Stage 2, 3: CSL Race
  turboStage: number; // 0..3
  exhaustType: ExhaustType;
  suspensionStage: number; // 0..3
  brakesStage: number; // 0..3
  tireCompound: TireCompound;
  diffStage: number; // 0..3
  transmissionStage: number; // 0..3
}

export interface CarConfig {
  paintColor: string;
  paintName: string;
  paintFinish: PaintFinish;
  wheelDesign: WheelDesign;
  wheelSize: number; // 19, 20, 21
  wheelColor: string;
  caliperColor: string;
  tireSidewall: 'standard' | 'white_letter' | 'red_stripe';
  frontSplitter: SplitterStyle;
  rearDiffuser: DiffuserStyle;
  sideSkirts: 'standard' | 'carbon_aero';
  rearSpoiler: SpoilerStyle;
  mirrorCaps: MirrorStyle;
  carbonHood: boolean;
  carbonRoof: boolean;
  redAccents: boolean;
  drlColor?: 'white' | 'yellow';
  windowTint: number; // 0..0.9
  plateText: string;
  performance: PerformanceUpgrades;
}

export interface ComputedSpecs {
  horsepowerPS: number;
  torqueNm: number;
  weightKg: number;
  zeroToHundredS: number;
  topSpeedKmh: number;
  brakingScore: number; // 0..100
  gripScore: number; // 0..100
  responseScore: number; // 0..100
  powerFactor: number;
  turboSpoolRate: number;
  brakeFactor: number;
  gripFactor: number;
  suspensionStiffness: number;
  diffLockFactor: number;
  shiftTimeS: number;
}

export interface CameraSettings {
  fov: number;
  shake: number; // 0..1
  heightOffset: number; // -0.3..0.4
  chaseDistance: number; // 4.5..7.5
}

export interface GraphicsSettings {
  preset: GraphicsPreset;
  shadowQuality: 'off' | 'low' | 'medium' | 'high';
  reflectionQuality: 'low' | 'medium' | 'high';
  drawDistance: number; // 1200..4200
  vfxQuality: 'low' | 'medium' | 'high';
  motionBlur: boolean;
  ambientOcclusion: boolean;
}

export interface TrafficViolation {
  id: number;
  title: string;
  severity: 'warning' | 'fine';
  speedLimitKmh: number;
  recordedSpeedKmh: number;
  fineAmountBD: number; // clearly labeled simulated penalty
  location: string;
  timestamp: number;
}

export interface GameSettings {
  masterVolume: number; // 0..1
  engineVolume: number; // 0..1
  effectsVolume: number; // 0..1
  muted: boolean;
  dayNightCycle: boolean;
  cycleSpeed: number; // 0.2..5
  trafficDensity: number; // 0..1
  bloomEnabled: boolean;
  motionEffects: boolean;
  showControlGuide: boolean;
  units: 'kmh' | 'mph';
  camera: CameraSettings;
  graphics: GraphicsSettings;
  trafficRulesEnabled: boolean;
  showTrafficPaths?: boolean;
}

export interface TelemetryState {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number; // -1 = R, 0 = N, 1..8
  gearboxMode: GearboxMode;
  drivingMode: DrivingMode;
  throttle: number;
  brake: number;
  steering: number;
  boostBar: number;
  tcActive: boolean;
  tcEnabled: boolean;
  absActive: boolean;
  handbrake: boolean;
  lightsOn: boolean;
  highBeam: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  hazardLights: boolean;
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
  speedTestState: 'idle' | 'ready' | 'running' | 'done';
  speedTest0to100: number | null;
  speedTest0to200: number | null;
  speedTestQuarterMile: number | null;
  timeTrialActive: boolean;
  timeTrialTime: number;
  timeTrialBest: number | null;
  timeTrialCheckpoint: number;
  timeTrialTotalCheckpoints: number;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  cameraMode: CameraMode;
  gameMode: GameMode;
  roadSectionName: string;
  controllerName: string | null;
  fps: number;
  paused: boolean;
  wrongWay: boolean;
  collisionFlash: number;
  shiftFlash: boolean;
  speedLimitKmh?: number;
  activeViolation?: TrafficViolation | null;
  totalFinesBD?: number;
  violationCount?: number;
  radarFlash?: number;
  brakeTempC?: number;
  tireTempC?: number;
  tireWearPercent?: number;
  seatbeltWarning?: boolean;
  engineWarning?: boolean;
  policeNearby?: boolean;
}

export interface PaintPreset {
  name: string;
  color: string;
  finish: PaintFinish;
}

export const PAINT_PRESETS: PaintPreset[] = [
  { name: 'Alpine White', color: '#e9ecef', finish: 'gloss' },
  { name: 'Black Sapphire', color: '#14171d', finish: 'metallic' },
  { name: 'Brooklyn Grey', color: '#7a8694', finish: 'metallic' },
  { name: 'Isle of Man Green', color: '#0f4c3a', finish: 'metallic' },
  { name: 'Toronto Red', color: '#a81e24', finish: 'metallic' },
  { name: 'Frozen Grey', color: '#5d636b', finish: 'frozen' },
  { name: 'Marina Bay Blue', color: '#184b9e', finish: 'metallic' },
  { name: 'Frozen Black', color: '#1d2026', finish: 'matte' },
];

export const WHEEL_COLOR_PRESETS = [
  { name: 'Satin Black', color: '#1b1d22' },
  { name: 'Bronze Gold', color: '#9c7c48' },
  { name: 'Gunmetal', color: '#4c525b' },
  { name: 'Machined Silver', color: '#c4cad2' },
  { name: 'Frozen White', color: '#dde2e7' },
];

export const CALIPER_COLOR_PRESETS = [
  { name: 'M Red', color: '#d11f2a' },
  { name: 'Ceramic Gold', color: '#c9972c' },
  { name: 'M Blue', color: '#1c69d4' },
  { name: 'Acid Yellow', color: '#c9d421' },
  { name: 'Gloss Black', color: '#1c1f24' },
];

export const DEFAULT_CAR_CONFIG: CarConfig = {
  paintColor: '#4e545c',
  paintName: 'Frozen Grey',
  paintFinish: 'frozen',
  wheelDesign: '827m_star',
  wheelSize: 20,
  wheelColor: '#121417',
  caliperColor: '#d11f2a',
  tireSidewall: 'standard',
  frontSplitter: 'csl_carbon',
  rearDiffuser: 'carbon_fin',
  sideSkirts: 'carbon_aero',
  rearSpoiler: 'ducktail',
  mirrorCaps: 'carbon',
  carbonHood: true,
  carbonRoof: true,
  redAccents: true,
  drlColor: 'white',
  windowTint: 0.44,
  plateText: '642891',
  performance: {
    engineStage: 0,
    turboStage: 0,
    exhaustType: 'sport',
    suspensionStage: 0,
    brakesStage: 0,
    tireCompound: 'cup2r',
    diffStage: 0,
    transmissionStage: 0,
  },
};

export const TRAFFIC_DENSITY_PRESETS: {
  id: TrafficDensityPreset;
  label: string;
  density: number;
  range: string;
}[] = [
  { id: 'low', label: 'Low', density: 0.2, range: '15–20 cars' },
  { id: 'medium', label: 'Medium', density: 0.4, range: '30–40 cars' },
  { id: 'high', label: 'High', density: 0.62, range: '50–60 cars' },
  { id: 'extreme', label: 'Extreme', density: 1.0, range: '80–90 cars' },
];

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  engineVolume: 0.85,
  effectsVolume: 0.7,
  muted: false,
  dayNightCycle: false,
  cycleSpeed: 1,
  trafficDensity: 0.62,
  bloomEnabled: true,
  motionEffects: true,
  showControlGuide: true,
  units: 'kmh',
  camera: {
    fov: 62,
    shake: 0.55,
    heightOffset: 0,
    chaseDistance: 5.7,
  },
  graphics: {
    preset: 'high',
    shadowQuality: 'high',
    reflectionQuality: 'high',
    drawDistance: 3600,
    vfxQuality: 'high',
    motionBlur: true,
    ambientOcclusion: true,
  },
  trafficRulesEnabled: true,
  showTrafficPaths: false,
};

export const GRAPHICS_PRESET_CONFIGS: Record<GraphicsPreset, GraphicsSettings> = {
  low: {
    preset: 'low',
    shadowQuality: 'off',
    reflectionQuality: 'low',
    drawDistance: 1600,
    vfxQuality: 'low',
    motionBlur: false,
    ambientOcclusion: false,
  },
  medium: {
    preset: 'medium',
    shadowQuality: 'low',
    reflectionQuality: 'medium',
    drawDistance: 2400,
    vfxQuality: 'medium',
    motionBlur: false,
    ambientOcclusion: false,
  },
  high: {
    preset: 'high',
    shadowQuality: 'medium',
    reflectionQuality: 'high',
    drawDistance: 3400,
    vfxQuality: 'high',
    motionBlur: true,
    ambientOcclusion: true,
  },
  ultra: {
    preset: 'ultra',
    shadowQuality: 'high',
    reflectionQuality: 'high',
    drawDistance: 4400,
    vfxQuality: 'high',
    motionBlur: true,
    ambientOcclusion: true,
  },
};

export const WEATHER_OPTIONS: { id: WeatherType; label: string; time?: number }[] = [
  { id: 'sunny', label: 'Sunny', time: 13.5 },
  { id: 'dusty', label: 'Dusty Haze', time: 14.5 },
  { id: 'sunset', label: 'Bahrain Sunset', time: 17.65 },
  { id: 'blue_hour', label: 'Blue Hour', time: 18.6 },
  { id: 'cloudy', label: 'Cloudy', time: 15.0 },
  { id: 'night', label: 'Night Manama', time: 22.0 },
  { id: 'light_rain', label: 'Light Rain', time: 16.5 },
  { id: 'heavy_rain', label: 'Heavy Rain', time: 18.2 },
  { id: 'fog', label: 'Night Fog', time: 23.0 },
];

export function computeCarSpecs(config: CarConfig): ComputedSpecs {
  const p = config.performance;
  const exhaustBonus =
    p.exhaustType === 'performance' ? 22 : p.exhaustType === 'sport' ? 8 : 0;
  const exhaustTorque =
    p.exhaustType === 'performance' ? 24 : p.exhaustType === 'sport' ? 10 : 0;
  const exhaustWeight =
    p.exhaustType === 'performance' ? -14 : p.exhaustType === 'sport' ? -5 : 0;

  const hpBonus = [0, 58, 122, 195][p.engineStage] ?? 0;
  const tqBonus = [0, 70, 145, 220][p.engineStage] ?? 0;
  const turboTq = [0, 18, 36, 55][p.turboStage] ?? 0;

  const horsepowerPS = 550 + hpBonus + exhaustBonus;
  const torqueNm = 650 + tqBonus + turboTq + exhaustTorque;
  const weightKg = 1625 + exhaustWeight - p.brakesStage * 5 - (config.carbonHood ? 10 : 0) - (config.carbonRoof ? 8 : 0);

  const tireGripMap: Record<TireCompound, number> = {
    street: 0.92,
    sport: 1.0,
    cup2r: 1.12,
    slick: 1.24,
  };
  const tireGrip = tireGripMap[p.tireCompound];
  const powerFactor = horsepowerPS / 550;
  const aeroDragBonus = config.rearSpoiler === 'gt_wing' ? 0.04 : 0;
  const downforceBonus = config.rearSpoiler === 'gt_wing' ? 0.09 : config.rearSpoiler === 'ducktail' ? 0.03 : 0;

  const zeroToHundredS = Math.max(
    2.45,
    Number((3.7 * Math.pow(550 / horsepowerPS, 0.42) * Math.pow(1.06 / tireGrip, 0.35)).toFixed(2))
  );
  const topSpeedKmh = Math.round(
    (307 + (horsepowerPS - 550) * 0.22 - aeroDragBonus * 140)
  );
  const brakingScore = Math.min(99, Math.round(74 + p.brakesStage * 7 + (tireGrip - 0.92) * 32));
  const gripScore = Math.min(99, Math.round(72 + (tireGrip - 0.92) * 65 + p.suspensionStage * 4 + downforceBonus * 35));
  const responseScore = Math.min(99, Math.round(74 + p.turboStage * 6 + p.transmissionStage * 5 + p.diffStage * 4));

  return {
    horsepowerPS,
    torqueNm,
    weightKg,
    zeroToHundredS,
    topSpeedKmh,
    brakingScore,
    gripScore,
    responseScore,
    powerFactor,
    turboSpoolRate: 2.2 + p.turboStage * 0.9,
    brakeFactor: 1.0 + p.brakesStage * 0.14,
    gripFactor: tireGrip + downforceBonus + p.suspensionStage * 0.03,
    suspensionStiffness: 1.0 + p.suspensionStage * 0.22,
    diffLockFactor: 0.45 + p.diffStage * 0.14,
    shiftTimeS: Math.max(0.06, 0.16 - p.transmissionStage * 0.03),
  };
}

export const STORAGE_KEY_CAR = 'bmw_m4_csl_bahrain_car_v1';
export const STORAGE_KEY_SETTINGS = 'bmw_m4_csl_bahrain_settings_v1';
export const STORAGE_KEY_RECORDS = 'bmw_m4_csl_bahrain_records_v1';

export interface SavedRecords {
  bestSpeedKmh: number;
  bestDrift: number;
  bestTimeTrial: number | null;
  best0to100: number | null;
  odometerKm: number;
}

export function loadCarConfig(): CarConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CAR);
    if (!raw) return DEFAULT_CAR_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CAR_CONFIG,
      ...parsed,
      performance: {
        ...DEFAULT_CAR_CONFIG.performance,
        ...(parsed.performance || {}),
      },
    };
  } catch {
    return DEFAULT_CAR_CONFIG;
  }
}

export function saveCarConfig(config: CarConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY_CAR, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      camera: {
        ...DEFAULT_SETTINGS.camera,
        ...(parsed.camera || {}),
      },
      graphics: {
        ...DEFAULT_SETTINGS.graphics,
        ...(parsed.graphics || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadRecords(): SavedRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RECORDS);
    if (!raw) {
      return { bestSpeedKmh: 0, bestDrift: 0, bestTimeTrial: null, best0to100: null, odometerKm: 0 };
    }
    return {
      bestSpeedKmh: 0,
      bestDrift: 0,
      bestTimeTrial: null,
      best0to100: null,
      odometerKm: 0,
      ...JSON.parse(raw),
    };
  } catch {
    return { bestSpeedKmh: 0, bestDrift: 0, bestTimeTrial: null, best0to100: null, odometerKm: 0 };
  }
}

export function saveRecords(records: SavedRecords): void {
  try {
    localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}
