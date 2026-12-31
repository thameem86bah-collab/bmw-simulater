import React, { useState } from 'react';
import {
  Camera,
  CloudSun,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
  Wrench,
  Lightbulb,
  AlertTriangle,
  ShieldAlert,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Hand,
} from 'lucide-react';
import {
  CameraMode,
  DrivingMode,
  GameMode,
  GameSettings,
  TelemetryState,
  WEATHER_OPTIONS,
  WeatherType,
} from '../types';

interface DrivingHUDProps {
  telemetry: TelemetryState;
  settings: GameSettings;
  onSetDrivingMode: (m: DrivingMode) => void;
  onToggleGearbox: () => void;
  onCycleCamera: () => void;
  onSetWeather: (w: WeatherType, time?: number) => void;
  onSetTimeOfDay: (h: number) => void;
  onSetGameMode: (m: GameMode) => void;
  onResetCar: () => void;
  onTogglePause: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
  onReturnMenu: () => void;
  onToggleMute: () => void;
  onToggleLights: () => void;
  onToggleTC: () => void;
  onToggleControlGuide: () => void;
  onClearFines: () => void;
  onTouchInput: (input: { throttle?: number; brake?: number; steerLeft?: number; steerRight?: number; handbrake?: boolean }) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  close_chase: 'Close',
  cockpit: 'Cockpit',
  bonnet: 'Hood',
  wheel: 'Wheel',
  cinematic: 'Cine',
};

const DRIVING_MODES: { id: DrivingMode; short: string; label: string }[] = [
  { id: 'comfort', short: 'C', label: 'Comfort' },
  { id: 'sport', short: 'S', label: 'Sport' },
  { id: 'sport_plus', short: 'S+', label: 'Sport+' },
  { id: 'track', short: 'T', label: 'Track' },
];

const GAME_MODES: { id: GameMode; label: string }[] = [
  { id: 'free_roam', label: 'Roam' },
  { id: 'speed_test', label: 'Speed' },
  { id: 'time_trial', label: 'Trial' },
  { id: 'drift', label: 'Drift' },
];

function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const DrivingHUD: React.FC<DrivingHUDProps> = ({
  telemetry,
  settings,
  onSetDrivingMode,
  onToggleGearbox,
  onCycleCamera,
  onSetWeather,
  onSetTimeOfDay,
  onSetGameMode,
  onResetCar,
  onTogglePause,
  onOpenGarage,
  onOpenSettings,
  onReturnMenu,
  onToggleMute,
  onToggleLights,
  onToggleTC,
  onToggleControlGuide,
  onClearFines,
  onTouchInput,
}) => {
  const [weatherOpen, setWeatherOpen] = useState(false);

  const unitFactor = settings.units === 'mph' ? 0.621371 : 1;
  const speedVal = Math.round(telemetry.speedKmh * unitFactor);
  const unitLabel = settings.units === 'mph' ? 'mph' : 'km/h';
  const gearStr =
    telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : String(telemetry.gear);
  const rpmPct = Math.min(1, Math.max(0, telemetry.rpm / telemetry.maxRpm));
  const rpmSegments = 18;
  const overSpeed = settings.trafficRulesEnabled && telemetry.speedKmh > (telemetry.speedLimitKmh ?? 100) + 8;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Impact & Radar Flashes */}
      {telemetry.collisionFlash > 0.05 && (
        <div
          className="absolute inset-0 pointer-events-none border-4 border-red-500/70"
          style={{ opacity: telemetry.collisionFlash * 0.7 }}
        />
      )}
      {settings.motionEffects && telemetry.speedKmh > 175 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(0, 0, 0, ${Math.min(0.42, (telemetry.speedKmh - 175) / 240)})`,
          }}
        />
      )}
      {(telemetry.radarFlash ?? 0) > 0.05 && (
        <div
          className="absolute inset-0 pointer-events-none bg-white"
          style={{ opacity: Math.min(0.75, (telemetry.radarFlash ?? 0) * 0.72) }}
        />
      )}

      {/* Minimal single-line violation alert */}
      {telemetry.activeViolation && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3.5 py-2 bg-[#0b0e14]/95 border border-red-500/60 rounded-xl shadow-lg whitespace-nowrap">
          {telemetry.activeViolation.severity === 'fine' ? (
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span className="text-xs font-semibold text-white">
            {telemetry.activeViolation.title}
          </span>
          <span className="text-[11px] font-mono-num text-red-300 font-bold">
            {telemetry.activeViolation.recordedSpeedKmh}/{telemetry.activeViolation.speedLimitKmh}
          </span>
          {telemetry.activeViolation.severity === 'fine' && (
            <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-red-500/20 text-red-200 font-bold">
              {telemetry.activeViolation.fineAmountBD} BD
            </span>
          )}
        </div>
      )}

      {/* Wrong-way badge */}
      {telemetry.wrongWay && !telemetry.activeViolation && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-red-600/90 text-white font-display font-bold text-xs tracking-wider rounded-lg">
          WRONG WAY
        </div>
      )}

      {/* TOP LEFT: Compact speed limit + 1-tap mode switcher + short live mode counter */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 flex flex-col gap-1.5 pointer-events-auto">
        <div className="flex items-center gap-1.5">
          {settings.trafficRulesEnabled && (
            <div
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border-[3.5px] flex items-center justify-center shrink-0 ${
                overSpeed
                  ? 'bg-red-950/95 border-red-500 text-red-200'
                  : 'bg-white border-[#ce1126] text-slate-950'
              }`}
            >
              <span className="font-mono-num font-bold text-sm leading-none">
                {telemetry.speedLimitKmh ?? 100}
              </span>
            </div>
          )}

          {/* Compact 4-mode bar (works smoothly on phone & desktop) */}
          <div className="inline-flex items-center gap-0.5 p-0.5 bg-[#0b0e14]/88 border border-white/10 rounded-lg">
            {GAME_MODES.map((gm) => (
              <button
                key={gm.id}
                onClick={() => onSetGameMode(gm.id)}
                className={`px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                  telemetry.gameMode === gm.id
                    ? 'bg-[#1c69d4] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {gm.label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop-only quiet road line */}
        <div className="hidden md:flex items-center gap-2 px-2.5 py-1 bg-[#0b0e14]/78 border border-white/10 rounded-md text-[11px] text-slate-300 font-mono-num max-w-fit">
          <span className="truncate max-w-[190px] font-sans text-white/90">{telemetry.roadSectionName}</span>
          <span className="text-slate-600">·</span>
          <span>{formatHour(telemetry.timeOfDay)}</span>
        </div>

        {/* Minimal police / fines tag */}
        {(telemetry.policeNearby || (telemetry.totalFinesBD ?? 0) > 0) && (
          <div className="flex items-center gap-1.5">
            {telemetry.policeNearby && (
              <div className="px-2 py-0.5 bg-blue-950/90 border border-blue-400/50 rounded text-[10px] font-semibold text-blue-200">
                Police
              </div>
            )}
            {(telemetry.totalFinesBD ?? 0) > 0 && (
              <button
                onClick={onClearFines}
                className="px-2 py-0.5 bg-[#0b0e14]/90 border border-red-500/40 rounded text-[10px] font-mono-num text-red-300 cursor-pointer"
              >
                {telemetry.totalFinesBD} BD ×
              </button>
            )}
          </div>
        )}

        {/* Ultra-compact active mode readout */}
        {telemetry.gameMode === 'speed_test' && (
          <div className="flex items-center gap-2.5 px-2.5 py-1.5 bg-[#0b0e14]/88 border border-white/10 rounded-lg text-[11px] font-mono-num text-slate-200">
            <span className="text-[#38bdf8] font-semibold">
              0-100: {telemetry.speedTest0to100 !== null ? `${telemetry.speedTest0to100}s` : '—'}
            </span>
            <span className="text-slate-600">·</span>
            <span>
              0-200: {telemetry.speedTest0to200 !== null ? `${telemetry.speedTest0to200}s` : '—'}
            </span>
            <span className="hidden sm:inline text-slate-600">·</span>
            <span className="hidden sm:inline">
              ¼m: {telemetry.speedTestQuarterMile !== null ? `${telemetry.speedTestQuarterMile}s` : '—'}
            </span>
          </div>
        )}

        {telemetry.gameMode === 'time_trial' && (
          <div className="flex items-center gap-2.5 px-2.5 py-1.5 bg-[#0b0e14]/88 border border-white/10 rounded-lg text-[11px] font-mono-num text-white">
            <span className="text-[#38bdf8] font-semibold">{telemetry.timeTrialTime.toFixed(1)}s</span>
            <span className="text-slate-400">
              {telemetry.timeTrialCheckpoint}/{telemetry.timeTrialTotalCheckpoints}
            </span>
            {telemetry.timeTrialBest !== null && (
              <span className="text-slate-400">Best {telemetry.timeTrialBest.toFixed(1)}s</span>
            )}
          </div>
        )}

        {telemetry.gameMode === 'drift' && (
          <div className="flex items-center gap-2.5 px-2.5 py-1.5 bg-[#0b0e14]/88 border border-white/10 rounded-lg text-[11px] font-mono-num text-white">
            <span className="text-amber-400 font-bold">{telemetry.driftScore}</span>
            <span className="text-slate-300">x{telemetry.driftCombo.toFixed(1)}</span>
            <span className="text-slate-400">{Math.round(telemetry.driftAngleDeg)}°</span>
          </div>
        )}
      </div>

      {/* Live floating drift indicator in Free Roam */}
      {telemetry.gameMode === 'free_roam' && telemetry.isDrifting && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 px-3 py-1 bg-[#0b0e14]/85 border border-amber-400/40 rounded-lg text-amber-300 font-mono-num font-bold text-xs">
          {Math.round(telemetry.driftAngleDeg)}° · {telemetry.driftScore}
        </div>
      )}

      {/* TOP RIGHT: Minimal icon toolbar (text labels only on wide desktop) */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-1.5 pointer-events-auto">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setWeatherOpen((v) => !v)}
            title="Weather"
            className="flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-2 bg-[#0b0e14]/88 hover:bg-[#171e2b] border border-white/10 text-slate-200 text-xs rounded-lg cursor-pointer"
          >
            <CloudSun className="w-4 h-4 text-[#2e8be6]" />
            <span className="hidden lg:inline">Weather</span>
          </button>
          <button
            onClick={onCycleCamera}
            title="Camera (C)"
            className="flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-2 bg-[#0b0e14]/88 hover:bg-[#171e2b] border border-white/10 text-slate-200 text-xs rounded-lg cursor-pointer"
          >
            <Camera className="w-4 h-4 text-[#2e8be6]" />
            <span className="hidden lg:inline">{CAMERA_LABELS[telemetry.cameraMode]}</span>
          </button>
          <button
            onClick={onOpenGarage}
            title="Garage (M)"
            className="flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-2 bg-[#0b0e14]/88 hover:bg-[#171e2b] border border-white/10 text-slate-200 text-xs rounded-lg cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-[#2e8be6]" />
            <span className="hidden lg:inline">Garage</span>
          </button>
          <button
            onClick={onResetCar}
            title="Reset (R)"
            className="md:hidden p-2 bg-[#0b0e14]/88 border border-white/10 text-slate-200 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleMute}
            title="Mute"
            className="hidden sm:flex p-2 bg-[#0b0e14]/88 hover:bg-[#171e2b] border border-white/10 text-slate-200 rounded-lg cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onTogglePause}
            title="Pause"
            className="p-2 bg-[#0b0e14]/88 hover:bg-[#171e2b] border border-white/10 text-slate-200 rounded-lg cursor-pointer"
          >
            {telemetry.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>

        {weatherOpen && (
          <div className="w-56 p-3 bg-[#0b0e14]/96 border border-white/12 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between text-xs text-white font-medium">
              <span>Sky</span>
              <button
                onClick={() => setWeatherOpen(false)}
                className="text-slate-400 hover:text-white text-[11px] cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {WEATHER_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  onClick={() => onSetWeather(w.id, w.time)}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded border cursor-pointer text-left truncate ${
                    telemetry.weather === w.id
                      ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <div className="space-y-1 pt-1 border-t border-white/10">
              <div className="flex justify-between text-[10px] text-slate-300 font-mono-num">
                <span>Time</span>
                <span>{formatHour(telemetry.timeOfDay)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={23.95}
                step={0.05}
                value={telemetry.timeOfDay}
                onChange={(e) => onSetTimeOfDay(parseFloat(e.target.value))}
                className="sim-slider"
              />
            </div>
          </div>
        )}
      </div>

      {/* MOBILE COMPACT SPEEDOMETER (top-center, leaves entire road & touch controls open) */}
      <div className="md:hidden fixed bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center px-4 py-2 bg-[#0b0e14]/88 border border-white/12 rounded-2xl min-w-[118px]">
        <div className="flex items-end gap-0.5 h-2.5 w-full mb-1">
          {Array.from({ length: 12 }).map((_, i) => {
            const frac = (i + 1) / 12;
            const lit = rpmPct >= frac - 0.03;
            const col = !lit ? 'rgba(255,255,255,0.12)' : frac > 0.83 ? '#ef4444' : frac > 0.68 ? '#f59e0b' : '#2e8be6';
            return <div key={i} className="flex-1 h-full rounded-[1px]" style={{ backgroundColor: col }} />;
          })}
        </div>
        <div className="flex items-baseline gap-2 leading-none">
          <span className="font-mono-num font-bold text-3xl text-white">{speedVal}</span>
          <span
            className={`font-display font-bold text-xl ${
              telemetry.shiftFlash || rpmPct > 0.9 ? 'text-red-400' : 'text-[#2e8be6]'
            }`}
          >
            {gearStr}
          </span>
        </div>
        <div className="mt-0.5 text-[9px] font-mono-num text-slate-400 uppercase">{unitLabel}</div>
      </div>

      {/* MOBILE TOUCH CONTROLS (clean, large, thumb-friendly, zero overlap) */}
      <div className="md:hidden fixed bottom-4 left-3 right-3 flex items-end justify-between pointer-events-none">
        <div className="flex gap-2 pointer-events-auto">
          <button
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onTouchInput({ steerLeft: 1 });
            }}
            onPointerUp={() => onTouchInput({ steerLeft: 0 })}
            onPointerCancel={() => onTouchInput({ steerLeft: 0 })}
            className="w-16 h-16 bg-[#0b0e14]/82 active:bg-[#1c69d4]/90 border border-white/15 rounded-2xl text-white font-bold text-xl flex items-center justify-center touch-none"
          >
            ◀
          </button>
          <button
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onTouchInput({ steerRight: 1 });
            }}
            onPointerUp={() => onTouchInput({ steerRight: 0 })}
            onPointerCancel={() => onTouchInput({ steerRight: 0 })}
            className="w-16 h-16 bg-[#0b0e14]/82 active:bg-[#1c69d4]/90 border border-white/15 rounded-2xl text-white font-bold text-xl flex items-center justify-center touch-none"
          >
            ▶
          </button>
        </div>

        <div className="flex items-end gap-2 pointer-events-auto">
          <div className="flex flex-col items-center gap-1.5">
            <button
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onTouchInput({ handbrake: true });
              }}
              onPointerUp={() => onTouchInput({ handbrake: false })}
              onPointerCancel={() => onTouchInput({ handbrake: false })}
              aria-label="Handbrake"
              className="w-12 h-9 bg-[#0b0e14]/80 active:bg-amber-500/80 border border-white/15 rounded-xl text-amber-300 flex items-center justify-center touch-none"
            >
              <Hand className="w-4 h-4" />
            </button>
            <button
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onTouchInput({ brake: 1 });
              }}
              onPointerUp={() => onTouchInput({ brake: 0 })}
              onPointerCancel={() => onTouchInput({ brake: 0 })}
              className="w-14 h-16 bg-red-600/80 active:bg-red-500 border border-white/20 rounded-2xl text-white font-bold text-[11px] tracking-wide touch-none"
            >
              STOP
            </button>
          </div>
          <button
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onTouchInput({ throttle: 1 });
            }}
            onPointerUp={() => onTouchInput({ throttle: 0 })}
            onPointerCancel={() => onTouchInput({ throttle: 0 })}
            className="w-16 h-24 bg-[#1c69d4]/88 active:bg-[#2577e8] border border-white/20 rounded-2xl text-white font-bold text-xs tracking-wide touch-none"
          >
            GAS
          </button>
        </div>
      </div>

      {/* DESKTOP BOTTOM LEFT: Drive Mode + Compact Quick Toggles */}
      <div className="hidden md:flex absolute bottom-4 left-4 flex-col gap-2 pointer-events-auto">
        <div className="inline-flex items-center gap-0.5 p-1 bg-[#0b0e14]/88 border border-white/10 rounded-lg">
          {DRIVING_MODES.map((dm) => (
            <button
              key={dm.id}
              onClick={() => onSetDrivingMode(dm.id)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                telemetry.drivingMode === dm.id
                  ? dm.id === 'track'
                    ? 'bg-[#e31837] text-white'
                    : 'bg-[#1c69d4] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {dm.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleGearbox}
            className="px-2.5 py-1.5 bg-[#0b0e14]/88 hover:bg-[#171e2b] border border-white/10 text-[11px] font-mono-num text-slate-100 rounded-md cursor-pointer"
          >
            {telemetry.gearboxMode === 'auto' ? 'Auto' : 'Manual'}
          </button>
          <button
            onClick={onToggleTC}
            className={`px-2.5 py-1.5 border text-[11px] font-mono-num rounded-md cursor-pointer ${
              telemetry.tcEnabled
                ? telemetry.tcActive
                  ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                  : 'bg-[#0b0e14]/88 border-white/10 text-sky-300'
                : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
            }`}
          >
            DSC {telemetry.tcEnabled ? 'On' : 'Off'}
          </button>
          <button
            onClick={onToggleLights}
            title="Lights (L)"
            className={`p-1.5 border rounded-md cursor-pointer ${
              telemetry.lightsOn
                ? 'bg-[#0b0e14]/88 border-sky-400/40 text-sky-300'
                : 'bg-[#0b0e14]/88 border-white/10 text-slate-400'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onResetCar}
            title="Reset (R)"
            className="p-1.5 bg-[#0b0e14]/88 hover:bg-[#171e2b] border border-white/10 text-slate-300 rounded-md cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleControlGuide}
            className="flex items-center gap-1 px-2 py-1.5 bg-[#0b0e14]/88 border border-white/10 text-[11px] text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <span>Keys</span>
            {settings.showControlGuide ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>
        </div>

        {settings.showControlGuide && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 bg-[#0b0e14]/86 border border-white/10 rounded-lg text-[10px] font-mono-num text-slate-300 max-w-sm">
            <span>WASD Drive</span>
            <span>Space Handbrake</span>
            <span>Q/E Shift</span>
            <span>C Cam</span>
            <span>L Lights</span>
            <span>Z/X Turn</span>
            <span>R Reset</span>
            <span>M Garage</span>
          </div>
        )}
      </div>

      {/* DESKTOP BOTTOM RIGHT: Clean Minimal BMW Speed & Gear Cluster */}
      <div className="hidden md:block absolute bottom-4 right-4 w-[240px] p-3.5 bg-[#0b0e14]/90 border border-white/12 rounded-xl">
        <div className="flex h-0.5 w-full mb-2.5 rounded-full overflow-hidden" aria-hidden="true">
          <div className="flex-1 bg-[#0066b1]" />
          <div className="flex-1 bg-[#2e8be6]" />
          <div className="flex-1 bg-[#e31837]" />
        </div>

        <div className="flex items-end gap-0.5 h-5 mb-2">
          {Array.from({ length: rpmSegments }).map((_, i) => {
            const frac = (i + 1) / rpmSegments;
            const lit = rpmPct >= frac - 0.02;
            const barColor = !lit
              ? 'rgba(255,255,255,0.09)'
              : frac > 0.84
              ? '#ef4444'
              : frac > 0.72
              ? '#f59e0b'
              : '#2e8be6';
            return (
              <div
                key={i}
                className="flex-1 rounded-[1px]"
                style={{
                  height: `${35 + (i / rpmSegments) * 65}%`,
                  backgroundColor: barColor,
                }}
              />
            );
          })}
        </div>

        <div className="flex items-end justify-between">
          <div>
            <div className="font-display font-bold text-5xl leading-none text-white font-mono-num">
              {speedVal}
            </div>
            <div className="mt-1 text-[10px] font-mono-num text-slate-400 uppercase">
              {unitLabel} · {Math.round(telemetry.rpm)} rpm
            </div>
          </div>
          <div className="text-right">
            <div
              className={`font-display font-bold text-4xl leading-none ${
                telemetry.shiftFlash || rpmPct > 0.9 ? 'text-red-400' : 'text-[#2e8be6]'
              }`}
            >
              {gearStr}
            </div>
            <div className="mt-1 text-[10px] font-mono-num text-slate-400">
              {telemetry.boostBar.toFixed(1)} bar
            </div>
          </div>
        </div>

        <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
          <div className="flex items-center gap-1.5">
            <ArrowLeft
              className={`w-3 h-3 ${
                telemetry.leftIndicator || telemetry.hazardLights ? 'text-emerald-400 animate-pulse' : 'text-white/15'
              }`}
            />
            <Lightbulb
              className={`w-3 h-3 ${
                telemetry.highBeam ? 'text-blue-400' : telemetry.lightsOn ? 'text-emerald-400' : 'text-white/15'
              }`}
            />
            <AlertTriangle
              className={`w-3 h-3 ${
                telemetry.engineWarning ? 'text-amber-400 animate-pulse' : 'text-white/15'
              }`}
            />
            <ArrowRight
              className={`w-3 h-3 ${
                telemetry.rightIndicator || telemetry.hazardLights ? 'text-emerald-400 animate-pulse' : 'text-white/15'
              }`}
            />
          </div>
          <span className={telemetry.absActive ? 'text-amber-300' : ''}>ABS</span>
          <span>Fuel {Math.round(telemetry.fuelPercent)}%</span>
          {telemetry.damagePercent > 1 && (
            <span className="text-red-400">{Math.round(telemetry.damagePercent)}%</span>
          )}
        </div>
      </div>

      {/* MOBILE COMPACT DRIVE MODE BAR (top-left under modes) */}
      <div className="md:hidden fixed top-14 left-3 flex items-center gap-0.5 p-0.5 bg-[#0b0e14]/82 border border-white/10 rounded-lg pointer-events-auto">
        {DRIVING_MODES.map((dm) => (
          <button
            key={dm.id}
            onClick={() => onSetDrivingMode(dm.id)}
            className={`w-8 h-7 text-[11px] font-bold rounded-md cursor-pointer ${
              telemetry.drivingMode === dm.id
                ? dm.id === 'track'
                  ? 'bg-[#e31837] text-white'
                  : 'bg-[#1c69d4] text-white'
                : 'text-slate-300'
            }`}
          >
            {dm.short}
          </button>
        ))}
        <button
          onClick={onToggleGearbox}
          className="px-2 h-7 text-[11px] font-mono-num font-bold text-slate-200 rounded-md cursor-pointer"
        >
          {telemetry.gearboxMode === 'auto' ? 'A' : 'M'}
        </button>
      </div>

      {/* SIMPLE PAUSE MODAL */}
      {telemetry.paused && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#06080d]/78 pointer-events-auto p-4">
          <div className="w-full max-w-[260px] p-5 bg-[#0f131b] border border-white/12 rounded-2xl space-y-2">
            <h2 className="font-display font-bold text-xl text-white text-center pb-1">Paused</h2>
            <button
              onClick={onTogglePause}
              className="w-full flex items-center justify-center gap-2 py-3 bg-[#1c69d4] hover:bg-[#2577e8] text-white font-semibold text-sm rounded-xl cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={onOpenGarage}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-white/6 hover:bg-white/12 border border-white/10 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5 text-[#2e8be6]" />
                Garage
              </button>
              <button
                onClick={onOpenSettings}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-white/6 hover:bg-white/12 border border-white/10 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-300" />
                Settings
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={onResetCar}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-white/6 hover:bg-white/12 border border-white/10 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
                Reset
              </button>
              <button
                onClick={onReturnMenu}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-white/6 hover:bg-white/12 border border-white/10 text-slate-200 text-xs font-medium rounded-lg cursor-pointer"
              >
                <Gauge className="w-3.5 h-3.5 text-slate-300" />
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
