import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DrivingHUD } from './components/DrivingHUD';
import { GaragePanel } from './components/GaragePanel';
import { MainMenu } from './components/MainMenu';
import { SettingsModal } from './components/SettingsModal';
import { SimulatorEngine } from './engine/simulator';
import {
  AppScreen,
  CarConfig,
  DrivingMode,
  GameMode,
  GameSettings,
  GarageTab,
  TelemetryState,
  WeatherType,
  computeCarSpecs,
  loadCarConfig,
  loadSettings,
  saveCarConfig,
  saveSettings,
} from './types';

const INITIAL_TELEMETRY: TelemetryState = {
  speedKmh: 0,
  rpm: 820,
  maxRpm: 7200,
  gear: 1,
  gearboxMode: 'auto',
  drivingMode: 'sport_plus',
  throttle: 0,
  brake: 0,
  steering: 0,
  boostBar: 0,
  tcActive: false,
  tcEnabled: true,
  absActive: false,
  handbrake: false,
  lightsOn: true,
  highBeam: false,
  leftIndicator: false,
  rightIndicator: false,
  hazardLights: false,
  engineTempC: 72,
  fuelPercent: 94,
  tripKm: 0,
  odometerKm: 0,
  bestSpeedKmh: 0,
  damagePercent: 0,
  isDrifting: false,
  driftAngleDeg: 0,
  driftScore: 0,
  driftCombo: 1,
  driftBest: 0,
  speedTestState: 'idle',
  speedTest0to100: null,
  speedTest0to200: null,
  speedTestQuarterMile: null,
  timeTrialActive: false,
  timeTrialTime: 0,
  timeTrialBest: null,
  timeTrialCheckpoint: 0,
  timeTrialTotalCheckpoints: 8,
  timeOfDay: 17.65,
  weather: 'sunset',
  cameraMode: 'chase',
  gameMode: 'free_roam',
  roadSectionName: 'Seef District · Sheikh Isa Bin Salman Hwy',
  controllerName: null,
  fps: 60,
  paused: false,
  wrongWay: false,
  collisionFlash: 0,
  shiftFlash: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SimulatorEngine | null>(null);

  const [carConfig, setCarConfig] = useState<CarConfig>(() => loadCarConfig());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [screen, setScreen] = useState<AppScreen>('menu');
  const [garageTab, setGarageTab] = useState<GarageTab>('paint');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'camera'>('general');
  const [paused, setPaused] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryState>(INITIAL_TELEMETRY);

  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;

  const specs = useMemo(() => computeCarSpecs(carConfig), [carConfig]);

  // Mount Three.js WebGL simulator exactly once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const initialConfig = loadCarConfig();
    const initialSettings = loadSettings();

    try {
      const engine = new SimulatorEngine(el, initialConfig, initialSettings, {
        onTelemetry: (t) => setTelemetry(t),
        onTogglePause: () => {
          if (screenRef.current !== 'driving') return;
          const next = !pausedRef.current;
          pausedRef.current = next;
          setPaused(next);
          engineRef.current?.setPaused(next);
        },
        onOpenGarage: () => {
          if (screenRef.current === 'garage') {
            setScreen('driving');
            setPaused(false);
            engineRef.current?.setPaused(false);
            engineRef.current?.setScreen('driving');
          } else {
            setScreen('garage');
            setPaused(false);
            engineRef.current?.setPaused(false);
            engineRef.current?.setScreen('garage');
          }
        },
        onContextLost: (lost) => setContextLost(lost),
      });

      engineRef.current = engine;
      setInitError(null);
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      console.error('Simulator initialization failed:', err);
      setInitError(err instanceof Error ? err.message : String(err));
      return undefined;
    }
  }, []);

  const handleUpdateCarConfig = useCallback((next: CarConfig) => {
    setCarConfig(next);
    saveCarConfig(next);
    engineRef.current?.setCarConfig(next);
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.setSettings(next);
  }, []);

  const handleStartDriving = useCallback((mode?: GameMode) => {
    setSettingsOpen(false);
    setPaused(false);
    if (mode) engineRef.current?.setGameMode(mode);
    setScreen('driving');
    engineRef.current?.setPaused(false);
    engineRef.current?.setScreen('driving');
  }, []);

  const handleOpenGarage = useCallback((tab: GarageTab = 'paint') => {
    setSettingsOpen(false);
    setPaused(false);
    setGarageTab(tab);
    setScreen('garage');
    engineRef.current?.setPaused(false);
    engineRef.current?.setScreen('garage');
  }, []);

  const handleReturnMenu = useCallback(() => {
    setSettingsOpen(false);
    setPaused(false);
    setScreen('menu');
    engineRef.current?.setPaused(false);
    engineRef.current?.setScreen('menu');
  }, []);

  const handleOpenSettings = useCallback((tab: 'general' | 'camera' = 'general') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const handleTogglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      engineRef.current?.setPaused(next);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveSettings(next);
      engineRef.current?.setSettings(next);
      return next;
    });
  }, []);

  const handleToggleControlGuide = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, showControlGuide: !prev.showControlGuide };
      saveSettings(next);
      engineRef.current?.setSettings(next);
      return next;
    });
  }, []);

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#080a0f]"
      style={{ width: '100vw', height: '100vh' }}
    >
      {/* Isolated WebGL Canvas Mount — never re-created on React state updates */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Init Error Fallback */}
      {initError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080a0f]/95 text-center p-6">
          <div className="max-w-md space-y-3 border border-white/10 rounded-xl p-6 bg-[#10141d]">
            <h2 className="font-display font-bold text-xl text-white">3D Engine Initialization Error</h2>
            <p className="text-xs font-mono-num text-red-300 break-words">{initError}</p>
            <p className="text-xs text-slate-400">
              Ensure WebGL is enabled in your browser and reload the page.
            </p>
          </div>
        </div>
      )}

      {/* Context Lost Safe Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080a0f]/95 text-center p-6">
          <div className="max-w-sm space-y-3">
            <h2 className="font-display font-bold text-xl text-white">Graphics Context Paused</h2>
            <p className="text-sm text-slate-400">
              WebGL context was interrupted by the browser. Reload the page if rendering does not resume automatically.
            </p>
          </div>
        </div>
      )}

      {/* Active Overlay by Screen */}
      {screen === 'menu' && (
        <MainMenu
          specs={specs}
          bestSpeedKmh={telemetry.bestSpeedKmh}
          onStartDriving={handleStartDriving}
          onOpenGarage={handleOpenGarage}
          onOpenSettings={handleOpenSettings}
        />
      )}

      {screen === 'driving' && (
        <DrivingHUD
          telemetry={{ ...telemetry, paused }}
          settings={settings}
          onSetDrivingMode={(m: DrivingMode) => engineRef.current?.setDrivingMode(m)}
          onToggleGearbox={() => engineRef.current?.toggleGearbox()}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onSetWeather={(w: WeatherType, t?: number) => engineRef.current?.setWeather(w, t)}
          onSetTimeOfDay={(h: number) => engineRef.current?.setTimeOfDay(h)}
          onSetGameMode={(m: GameMode) => engineRef.current?.setGameMode(m)}
          onResetCar={() => engineRef.current?.resetCar()}
          onTogglePause={handleTogglePause}
          onOpenGarage={() => handleOpenGarage('paint')}
          onOpenSettings={() => handleOpenSettings('general')}
          onReturnMenu={handleReturnMenu}
          onToggleMute={handleToggleMute}
          onToggleLights={() => engineRef.current?.toggleLights()}
          onToggleTC={() => engineRef.current?.toggleTC()}
          onToggleControlGuide={handleToggleControlGuide}
          onClearFines={() => engineRef.current?.clearFines()}
          onTouchInput={(inp) => engineRef.current?.setTouchInput(inp)}
        />
      )}

      {screen === 'garage' && (
        <GaragePanel
          config={carConfig}
          specs={specs}
          activeTab={garageTab}
          onChangeTab={setGarageTab}
          onUpdateConfig={handleUpdateCarConfig}
          onSaveConfig={() => saveCarConfig(carConfig)}
          onDriveNow={handleStartDriving}
          onBackToMenu={handleReturnMenu}
          onPreviewRev={() => engineRef.current?.previewRev()}
          damagePercent={telemetry.damagePercent}
          onRepairCar={() => engineRef.current?.repairCar()}
          onCameraPreset={(yaw, pitch, dist) =>
            engineRef.current?.setGarageCameraPreset(yaw, pitch, dist)
          }
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          initialTab={settingsTab}
          controllerName={telemetry.controllerName}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
