import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  GRAPHICS_PRESET_CONFIGS,
  GameSettings,
  GraphicsPreset,
  TRAFFIC_DENSITY_PRESETS,
} from '../types';

interface SettingsModalProps {
  settings: GameSettings;
  initialTab: 'general' | 'camera';
  controllerName: string | null;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  initialTab,
  controllerName,
  onUpdateSettings,
  onClose,
}) => {
  const [tab, setTab] = useState<'general' | 'camera'>(initialTab);

  const patch = (p: Partial<GameSettings>) => onUpdateSettings({ ...settings, ...p });
  const patchCam = (p: Partial<GameSettings['camera']>) =>
    onUpdateSettings({ ...settings, camera: { ...settings.camera, ...p } });
  const patchGfx = (p: Partial<GameSettings['graphics']>) =>
    onUpdateSettings({ ...settings, graphics: { ...settings.graphics, ...p } });

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080d]/82 p-4">
      <div className="w-full max-w-lg bg-[#0f131c] border border-white/12 rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('general')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'general' ? 'bg-[#1c69d4] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Settings
            </button>
            <button
              onClick={() => setTab('camera')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'camera' ? 'bg-[#1c69d4] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Camera Settings
            </button>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 text-xs max-h-[70vh] overflow-y-auto custom-scrollbar">
          {tab === 'general' ? (
            <>
              <div className="space-y-3">
                <div className="text-slate-200 font-semibold">Audio</div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Master Volume</span>
                    <span className="font-mono-num">{Math.round(settings.masterVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.masterVolume}
                    onChange={(e) => patch({ masterVolume: parseFloat(e.target.value) })}
                    className="sim-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Engine Volume</span>
                    <span className="font-mono-num">{Math.round(settings.engineVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.engineVolume}
                    onChange={(e) => patch({ engineVolume: parseFloat(e.target.value) })}
                    className="sim-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Effects & Tires</span>
                    <span className="font-mono-num">{Math.round(settings.effectsVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.effectsVolume}
                    onChange={(e) => patch({ effectsVolume: parseFloat(e.target.value) })}
                    className="sim-slider"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-white/10">
                <div className="text-slate-200 font-semibold">World & Graphics</div>
                <div className="space-y-2">
                  <div className="flex justify-between text-slate-400">
                    <span>Traffic Density</span>
                    <span className="font-mono-num">
                      ~{Math.round(settings.trafficDensity * 90)} vehicles
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {TRAFFIC_DENSITY_PRESETS.map((preset) => {
                      const active = Math.abs(settings.trafficDensity - preset.density) < 0.06;
                      return (
                        <button
                          key={preset.id}
                          onClick={() => patch({ trafficDensity: preset.density })}
                          className={`px-2 py-1.5 rounded-md border text-center cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold text-[11px]">{preset.label}</div>
                          <div className="text-[9px] opacity-80 font-mono-num">{preset.range}</div>
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={settings.trafficDensity}
                    onChange={(e) => patch({ trafficDensity: parseFloat(e.target.value) })}
                    className="sim-slider"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => patch({ dayNightCycle: !settings.dayNightCycle })}
                    className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                      settings.dayNightCycle
                        ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Day/Night Cycle: {settings.dayNightCycle ? 'On' : 'Off'}
                  </button>
                  <button
                    onClick={() => patch({ bloomEnabled: !settings.bloomEnabled })}
                    className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                      settings.bloomEnabled
                        ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Bloom: {settings.bloomEnabled ? 'On' : 'Off'}
                  </button>
                  <button
                    onClick={() => patch({ motionEffects: !settings.motionEffects })}
                    className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                      settings.motionEffects
                        ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Speed FOV Blur: {settings.motionEffects ? 'On' : 'Off'}
                  </button>
                  <button
                    onClick={() => patch({ trafficRulesEnabled: !settings.trafficRulesEnabled })}
                    className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                      settings.trafficRulesEnabled
                        ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Traffic Rules: {settings.trafficRulesEnabled ? 'On' : 'Off'}
                  </button>
                  <button
                    onClick={() => patch({ showTrafficPaths: !settings.showTrafficPaths })}
                    className={`px-3 py-1.5 rounded-md border cursor-pointer ${
                      settings.showTrafficPaths
                        ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Traffic Paths: {settings.showTrafficPaths ? 'On' : 'Off'}
                  </button>
                  <button
                    onClick={() => patch({ units: settings.units === 'kmh' ? 'mph' : 'kmh' })}
                    className="px-3 py-1.5 rounded-md border bg-white/5 border-white/10 text-slate-200 cursor-pointer"
                  >
                    Units: {settings.units === 'kmh' ? 'km/h' : 'mph'}
                  </button>
                </div>

                {/* Graphics Quality Presets */}
                <div className="space-y-2 pt-3 border-t border-white/10">
                  <div className="flex justify-between text-slate-300">
                    <span>Graphics Quality</span>
                    <span className="uppercase font-mono-num text-[#38bdf8]">
                      {settings.graphics.preset}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[]).map((preset) => (
                      <button
                        key={preset}
                        onClick={() =>
                          patch({ graphics: { ...GRAPHICS_PRESET_CONFIGS[preset] } })
                        }
                        className={`py-1.5 text-[11px] font-semibold uppercase rounded-md border cursor-pointer ${
                          settings.graphics.preset === preset
                            ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                    <button
                      onClick={() => {
                        const order: ('off' | 'low' | 'medium' | 'high')[] = ['off', 'low', 'medium', 'high'];
                        const next = order[(order.indexOf(settings.graphics.shadowQuality) + 1) % order.length];
                        patchGfx({ shadowQuality: next });
                      }}
                      className="px-2 py-1.5 rounded border bg-white/5 border-white/10 text-slate-300 cursor-pointer capitalize"
                    >
                      Shadows: {settings.graphics.shadowQuality}
                    </button>
                    <button
                      onClick={() => {
                        const order: ('low' | 'medium' | 'high')[] = ['low', 'medium', 'high'];
                        const next = order[(order.indexOf(settings.graphics.reflectionQuality) + 1) % order.length];
                        patchGfx({ reflectionQuality: next });
                      }}
                      className="px-2 py-1.5 rounded border bg-white/5 border-white/10 text-slate-300 cursor-pointer capitalize"
                    >
                      Refl: {settings.graphics.reflectionQuality}
                    </button>
                    <button
                      onClick={() => {
                        const order: ('low' | 'medium' | 'high')[] = ['low', 'medium', 'high'];
                        const next = order[(order.indexOf(settings.graphics.vfxQuality) + 1) % order.length];
                        patchGfx({ vfxQuality: next });
                      }}
                      className="px-2 py-1.5 rounded border bg-white/5 border-white/10 text-slate-300 cursor-pointer capitalize"
                    >
                      VFX: {settings.graphics.vfxQuality}
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Draw Distance</span>
                      <span className="font-mono-num">{settings.graphics.drawDistance} m</span>
                    </div>
                    <input
                      type="range"
                      min={1200}
                      max={4400}
                      step={200}
                      value={settings.graphics.drawDistance}
                      onChange={(e) => patchGfx({ drawDistance: Number(e.target.value) })}
                      className="sim-slider"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-white/10">
                <div className="text-slate-200 font-semibold">Controller / Steering Wheel</div>
                <div className="text-slate-400">
                  {controllerName
                    ? `Connected: ${controllerName}`
                    : 'No controller detected. Connect an Xbox, PlayStation, or USB steering wheel and press any button.'}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Field of View (FOV)</span>
                  <span className="font-mono-num">{settings.camera.fov}°</span>
                </div>
                <input
                  type="range"
                  min={48}
                  max={82}
                  step={1}
                  value={settings.camera.fov}
                  onChange={(e) => patchCam({ fov: Number(e.target.value) })}
                  className="sim-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Speed & Road Camera Shake</span>
                  <span className="font-mono-num">{Math.round(settings.camera.shake * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.camera.shake}
                  onChange={(e) => patchCam({ shake: parseFloat(e.target.value) })}
                  className="sim-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Camera Height Offset</span>
                  <span className="font-mono-num">{settings.camera.heightOffset.toFixed(2)} m</span>
                </div>
                <input
                  type="range"
                  min={-0.3}
                  max={0.45}
                  step={0.05}
                  value={settings.camera.heightOffset}
                  onChange={(e) => patchCam({ heightOffset: parseFloat(e.target.value) })}
                  className="sim-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Third-Person Chase Distance</span>
                  <span className="font-mono-num">{settings.camera.chaseDistance.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min={4.5}
                  max={7.8}
                  step={0.1}
                  value={settings.camera.chaseDistance}
                  onChange={(e) => patchCam({ chaseDistance: parseFloat(e.target.value) })}
                  className="sim-slider"
                />
              </div>

              <p className="text-[11px] text-slate-400 pt-2 border-t border-white/10">
                Press <span className="text-white font-mono-num">C</span> while driving to switch between Chase, Close Chase, Cockpit, Bonnet, Wheel, and Cinematic cameras.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
