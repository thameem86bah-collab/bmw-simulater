import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Save,
  Volume2,
  ArrowLeft,
  Wrench,
} from 'lucide-react';
import {
  CALIPER_COLOR_PRESETS,
  CarConfig,
  ComputedSpecs,
  DEFAULT_CAR_CONFIG,
  DiffuserStyle,
  ExhaustType,
  GarageTab,
  MirrorStyle,
  PAINT_PRESETS,
  PaintFinish,
  SpoilerStyle,
  SplitterStyle,
  TireCompound,
  WHEEL_COLOR_PRESETS,
  WheelDesign,
} from '../types';

interface GaragePanelProps {
  config: CarConfig;
  specs: ComputedSpecs;
  activeTab: GarageTab;
  onChangeTab: (tab: GarageTab) => void;
  onUpdateConfig: (next: CarConfig) => void;
  onSaveConfig: () => void;
  onDriveNow: () => void;
  onBackToMenu: () => void;
  onPreviewRev: () => void;
  damagePercent?: number;
  onRepairCar?: () => void;
  onCameraPreset: (yaw: number, pitch: number, dist: number) => void;
}

const TABS: { id: GarageTab; label: string }[] = [
  { id: 'paint', label: 'Paint' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'body', label: 'Body' },
  { id: 'performance', label: 'Performance' },
  { id: 'exhaust', label: 'Exhaust' },
];

export const GaragePanel: React.FC<GaragePanelProps> = ({
  config,
  specs,
  activeTab,
  onChangeTab,
  onUpdateConfig,
  onSaveConfig,
  onDriveNow,
  onBackToMenu,
  onPreviewRev,
  damagePercent = 0,
  onRepairCar,
  onCameraPreset,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const patch = (partial: Partial<CarConfig>) => onUpdateConfig({ ...config, ...partial });
  const patchPerf = (partial: Partial<CarConfig['performance']>) =>
    onUpdateConfig({ ...config, performance: { ...config.performance, ...partial } });

  const handleSave = () => {
    onSaveConfig();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4 lg:p-6">
      {/* Top Minimal Bar */}
      <div className="flex items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            onClick={onBackToMenu}
            className="flex items-center gap-1.5 px-2.5 py-2 bg-[#0b0e14]/90 hover:bg-[#171e2b] border border-white/10 text-slate-200 text-xs font-medium rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Menu</span>
          </button>
          <div className="px-3 py-1.5 bg-[#0b0e14]/90 border border-white/10 rounded-lg">
            <div className="font-display font-bold text-xs sm:text-sm text-white leading-tight">
              M4 CSL
            </div>
            <div className="text-[10px] font-mono-num text-slate-400">
              {specs.horsepowerPS} PS · {specs.zeroToHundredS}s
            </div>
          </div>
        </div>

        {/* Right Top: Camera angles + Save + Drive */}
        <div className="flex items-center justify-end gap-1.5">
          <div className="hidden lg:flex items-center gap-1 p-1 bg-[#0b0e14]/90 border border-white/10 rounded-lg">
            {[
              { label: 'Front', yaw: 2.48, pitch: 0.2, dist: 5.7 },
              { label: 'Side', yaw: Math.PI / 2, pitch: 0.14, dist: 6.0 },
              { label: 'Rear', yaw: 0.62, pitch: 0.22, dist: 5.7 },
              { label: 'Wheels', yaw: 1.85, pitch: 0.08, dist: 3.9 },
            ].map((p) => (
              <button
                key={p.label}
                onClick={() => onCameraPreset(p.yaw, p.pitch, p.dist)}
                className="px-2.5 py-1 text-[11px] text-slate-300 hover:text-white hover:bg-white/10 rounded-md cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleSave}
            title="Save"
            className="flex items-center gap-1.5 p-2 sm:px-3 bg-[#0b0e14]/90 hover:bg-[#171e2b] border border-white/10 text-slate-100 text-xs font-medium rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#2e8be6]" />
            <span className="hidden sm:inline">{savedNotice ? 'Saved' : 'Save'}</span>
          </button>
          {onRepairCar && (
            <button
              onClick={onRepairCar}
              title="Repair"
              className={`flex items-center gap-1.5 p-2 sm:px-3 border text-xs font-medium rounded-lg cursor-pointer ${
                damagePercent > 1
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/50 text-amber-200'
                  : 'bg-[#0b0e14]/90 hover:bg-[#171e2b] border-white/10 text-slate-300'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{damagePercent > 1 ? `${Math.round(damagePercent)}%` : 'Repair'}</span>
            </button>
          )}
          <button
            onClick={() => onUpdateConfig(DEFAULT_CAR_CONFIG)}
            title="Reset Stock"
            className="p-2 bg-[#0b0e14]/90 hover:bg-[#171e2b] border border-white/10 text-slate-300 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onDriveNow}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1c69d4] hover:bg-[#2577e8] text-white font-display font-bold text-xs tracking-wide rounded-lg cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Drive</span>
          </button>
        </div>
      </div>

      {/* Bottom Collapsible Customisation Dock (keeps center 3D car 100% unobstructed!) */}
      <div className="mx-auto w-full max-w-[940px] pointer-events-auto flex flex-col items-center">
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1.5 px-3.5 py-1 bg-[#0b0e14]/95 border border-b-0 border-white/12 text-[11px] font-medium text-slate-300 hover:text-white rounded-t-lg cursor-pointer"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? 'Show Customisation' : 'Hide Controls'}</span>
        </button>

        {!collapsed && (
          <div className="w-full bg-[#0b0e14]/95 border border-white/12 rounded-xl overflow-hidden">
            {/* Tab Bar */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
              <div className="flex items-center gap-1 overflow-x-auto">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => onChangeTab(t.id)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === t.id
                        ? 'bg-[#1c69d4] text-white'
                        : 'text-slate-300 hover:text-white hover:bg-white/6'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="hidden sm:inline text-[11px] text-slate-400">
                Drag to rotate · Scroll to zoom
              </span>
            </div>

            {/* Tab Content */}
            <div className="p-4 max-h-[210px] overflow-y-auto custom-scrollbar">
              {activeTab === 'paint' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="md:col-span-2">
                    <div className="text-xs font-medium text-slate-300 mb-2">Factory & Individual Paints</div>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                      {PAINT_PRESETS.map((p) => (
                        <button
                          key={p.name}
                          onClick={() =>
                            patch({ paintColor: p.color, paintName: p.name, paintFinish: p.finish })
                          }
                          title={`${p.name} (${p.finish})`}
                          className={`group flex flex-col items-center gap-1 cursor-pointer`}
                        >
                          <span
                            className={`w-9 h-9 rounded-lg border-2 transition-transform ${
                              config.paintColor.toLowerCase() === p.color.toLowerCase()
                                ? 'border-[#2e8be6] scale-105'
                                : 'border-white/20 hover:border-white/50'
                            }`}
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="text-[10px] text-slate-400 truncate w-full text-center">
                            {p.name.split(' ')[0]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs font-medium text-slate-300 mb-1.5">Custom RGB Picker</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={config.paintColor}
                          onChange={(e) =>
                            patch({ paintColor: e.target.value, paintName: 'Custom Colour' })
                          }
                          className="w-10 h-8 rounded bg-transparent border border-white/20 cursor-pointer"
                        />
                        <span className="text-xs font-mono-num text-slate-300 uppercase">
                          {config.paintColor}
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-300 mb-1.5">Paint Finish</div>
                      <div className="grid grid-cols-4 gap-1">
                        {(['metallic', 'gloss', 'frozen', 'matte'] as PaintFinish[]).map((fin) => (
                          <button
                            key={fin}
                            onClick={() => patch({ paintFinish: fin })}
                            className={`py-1 text-[11px] font-medium capitalize rounded border cursor-pointer ${
                              config.paintFinish === fin
                                ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                                : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                            }`}
                          >
                            {fin}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'wheels' && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <div className="text-xs font-medium text-slate-300 mb-1.5">Wheel Design</div>
                    <div className="flex flex-col gap-1.5">
                      {(
                        [
                          { id: '827m_star', label: '827M Star-Spoke' },
                          { id: '1000m_y', label: '1000M Forged Y' },
                          { id: 'track_multi', label: 'Track Multi-Spoke' },
                        ] as { id: WheelDesign; label: string }[]
                      ).map((w) => (
                        <button
                          key={w.id}
                          onClick={() => patch({ wheelDesign: w.id })}
                          className={`px-2.5 py-1.5 text-xs text-left rounded border cursor-pointer ${
                            config.wheelDesign === w.id
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-300 mb-1.5">Size · Tire Sidewall</div>
                    <div className="grid grid-cols-3 gap-1 mb-3">
                      {[19, 20, 21].map((sz) => (
                        <button
                          key={sz}
                          onClick={() => patch({ wheelSize: sz })}
                          className={`py-1.5 text-xs font-mono-num rounded border cursor-pointer ${
                            config.wheelSize === sz
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {sz}&quot;
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'standard', label: 'Clean' },
                          { id: 'red_stripe', label: 'Red Ring' },
                          { id: 'white_letter', label: 'White' },
                        ] as const
                      ).map((ts) => (
                        <button
                          key={ts.id}
                          onClick={() => patch({ tireSidewall: ts.id })}
                          className={`py-1.5 text-[11px] rounded border cursor-pointer ${
                            config.tireSidewall === ts.id
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {ts.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-300 mb-1.5">Wheel Finish</div>
                    <div className="flex flex-wrap gap-2">
                      {WHEEL_COLOR_PRESETS.map((wc) => (
                        <button
                          key={wc.name}
                          title={wc.name}
                          onClick={() => patch({ wheelColor: wc.color })}
                          className={`w-8 h-8 rounded-lg border-2 cursor-pointer ${
                            config.wheelColor === wc.color ? 'border-[#2e8be6]' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: wc.color }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-300 mb-1.5">Brake Calipers</div>
                    <div className="flex flex-wrap gap-2">
                      {CALIPER_COLOR_PRESETS.map((cc) => (
                        <button
                          key={cc.name}
                          title={cc.name}
                          onClick={() => patch({ caliperColor: cc.color })}
                          className={`w-8 h-8 rounded-lg border-2 cursor-pointer ${
                            config.caliperColor === cc.color ? 'border-[#2e8be6]' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: cc.color }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'body' && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                  <div className="space-y-2">
                    <div className="font-medium text-slate-300">Front Splitter</div>
                    <div className="grid grid-cols-1 gap-1">
                      {(
                        [
                          { id: 'standard', label: 'Standard' },
                          { id: 'csl_carbon', label: 'CSL Carbon' },
                          { id: 'track_race', label: 'Track + Canards' },
                        ] as { id: SplitterStyle; label: string }[]
                      ).map((o) => (
                        <button
                          key={o.id}
                          onClick={() => patch({ frontSplitter: o.id })}
                          className={`px-2.5 py-1.5 text-left rounded border cursor-pointer ${
                            config.frontSplitter === o.id
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-medium text-slate-300">Rear Spoiler · Diffuser</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'ducktail', label: 'Ducktail' },
                          { id: 'csl_lip', label: 'Carbon Lip' },
                          { id: 'gt_wing', label: 'GT Wing' },
                          { id: 'none', label: 'None' },
                        ] as { id: SpoilerStyle; label: string }[]
                      ).map((o) => (
                        <button
                          key={o.id}
                          onClick={() => patch({ rearSpoiler: o.id })}
                          className={`py-1.5 rounded border cursor-pointer text-[11px] ${
                            config.rearSpoiler === o.id
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'standard', label: 'Std' },
                          { id: 'carbon_fin', label: 'Carbon' },
                          { id: 'gt_race', label: 'Race' },
                        ] as { id: DiffuserStyle; label: string }[]
                      ).map((o) => (
                        <button
                          key={o.id}
                          onClick={() => patch({ rearDiffuser: o.id })}
                          className={`py-1 rounded border cursor-pointer text-[11px] ${
                            config.rearDiffuser === o.id
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-medium text-slate-300">Carbon Parts · Mirrors</div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => patch({ carbonHood: !config.carbonHood })}
                        className={`px-2.5 py-1.5 rounded border cursor-pointer text-[11px] ${
                          config.carbonHood
                            ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        Carbon Bonnet
                      </button>
                      <button
                        onClick={() => patch({ carbonRoof: !config.carbonRoof })}
                        className={`px-2.5 py-1.5 rounded border cursor-pointer text-[11px] ${
                          config.carbonRoof
                            ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        Carbon Roof
                      </button>
                      <button
                        onClick={() =>
                          patch({
                            sideSkirts:
                              config.sideSkirts === 'carbon_aero' ? 'standard' : 'carbon_aero',
                          })
                        }
                        className={`px-2.5 py-1.5 rounded border cursor-pointer text-[11px] ${
                          config.sideSkirts === 'carbon_aero'
                            ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        Aero Skirts
                      </button>
                      <button
                        onClick={() => patch({ redAccents: !config.redAccents })}
                        className={`px-2.5 py-1.5 rounded border cursor-pointer text-[11px] ${
                          config.redAccents
                            ? 'bg-[#e31837] border-[#e31837] text-white'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        CSL Red Trim
                      </button>
                      <button
                        onClick={() =>
                          patch({
                            drlColor: config.drlColor === 'yellow' ? 'white' : 'yellow',
                          })
                        }
                        className={`px-2.5 py-1.5 rounded border cursor-pointer text-[11px] ${
                          config.drlColor === 'yellow'
                            ? 'bg-amber-500/80 border-amber-400 text-slate-950 font-semibold'
                            : 'bg-white/10 border-white/25 text-white'
                        }`}
                      >
                        DRL: {config.drlColor === 'yellow' ? 'Yellow' : 'White'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1 pt-0.5">
                      {(
                        [
                          { id: 'body', label: 'Paint' },
                          { id: 'carbon', label: 'Carbon' },
                          { id: 'm_aero', label: 'M Aero' },
                        ] as { id: MirrorStyle; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          onClick={() => patch({ mirrorCaps: m.id })}
                          className={`py-1 rounded border cursor-pointer text-[11px] ${
                            config.mirrorCaps === m.id
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Window Tint</span>
                        <span className="font-mono-num">{Math.round(config.windowTint * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={0.85}
                        step={0.05}
                        value={config.windowTint}
                        onChange={(e) => patch({ windowTint: parseFloat(e.target.value) })}
                        className="sim-slider"
                      />
                    </div>
                    <div>
                      <div className="text-slate-300 mb-1">Bahrain Plate Number</div>
                      <input
                        type="text"
                        maxLength={8}
                        value={config.plateText}
                        onChange={(e) => patch({ plateText: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white/8 border border-white/15 rounded-md font-mono-num text-white text-xs focus:outline-none focus:border-[#2e8be6]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'performance' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                  <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(
                      [
                        { label: 'Engine Power', key: 'engineStage', stages: ['Stock', 'Stage 1', 'Stage 2', 'Race'] },
                        { label: 'Turbo Response', key: 'turboStage', stages: ['Stock', 'High-Flow', 'Hybrid', 'Twin-Race'] },
                        { label: 'Suspension', key: 'suspensionStage', stages: ['CSL', 'Sport', 'Coilover', 'GT3'] },
                        { label: 'Brakes', key: 'brakesStage', stages: ['Steel', 'M Comp', 'Ceramic', 'Race CCB'] },
                        { label: 'Differential', key: 'diffStage', stages: ['Active M', 'CSL Lock', 'Motorsport', 'Spool'] },
                        { label: 'Transmission', key: 'transmissionStage', stages: ['ZF 8-Spd', 'Quick', 'CSL Flash', 'Race Cut'] },
                      ] as const
                    ).map((item) => {
                      const val = config.performance[item.key];
                      return (
                        <div key={item.key} className="space-y-1">
                          <div className="flex justify-between text-slate-300">
                            <span>{item.label}</span>
                            <span className="text-[#38bdf8] font-medium">{item.stages[val]}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={3}
                            step={1}
                            value={val}
                            onChange={(e) => patchPerf({ [item.key]: Number(e.target.value) })}
                            className="sim-slider"
                          />
                        </div>
                      );
                    })}

                    <div className="col-span-2 sm:col-span-3 flex items-center gap-2 pt-1">
                      <span className="text-slate-300 shrink-0">Tire Compound:</span>
                      {(
                        [
                          { id: 'street', label: 'Street' },
                          { id: 'sport', label: 'Pilot Sport' },
                          { id: 'cup2r', label: 'Cup 2 R' },
                          { id: 'slick', label: 'Track Slick' },
                        ] as { id: TireCompound; label: string }[]
                      ).map((tc) => (
                        <button
                          key={tc.id}
                          onClick={() => patchPerf({ tireCompound: tc.id })}
                          className={`px-2.5 py-1 rounded border cursor-pointer text-[11px] ${
                            config.performance.tireCompound === tc.id
                              ? 'bg-[#1c69d4] border-[#1c69d4] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {tc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Spec Impact Readout */}
                  <div className="space-y-2 border-t md:border-t-0 md:border-l border-white/10 pt-3 md:pt-0 md:pl-4 font-mono-num">
                    <div className="flex justify-between text-white font-semibold">
                      <span>Power</span>
                      <span>{specs.horsepowerPS} PS</span>
                    </div>
                    <div className="flex justify-between text-slate-200">
                      <span>Torque</span>
                      <span>{specs.torqueNm} Nm</span>
                    </div>
                    <div className="flex justify-between text-slate-200">
                      <span>0–100 km/h</span>
                      <span className="text-[#38bdf8]">{specs.zeroToHundredS} s</span>
                    </div>
                    <div className="flex justify-between text-slate-200">
                      <span>Top Speed</span>
                      <span>{specs.topSpeedKmh} km/h</span>
                    </div>
                    {[
                      { label: 'Braking', val: specs.brakingScore },
                      { label: 'Grip', val: specs.gripScore },
                      { label: 'Response', val: specs.responseScore },
                    ].map((bar) => (
                      <div key={bar.label} className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>{bar.label}</span>
                          <span>{bar.val}</span>
                        </div>
                        <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#1c69d4]"
                            style={{ width: `${bar.val}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'exhaust' && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 w-full">
                    {(
                      [
                        { id: 'stock', title: 'Stock CSL Exhaust', desc: 'Refined deep titanium tone with mild burbles.' },
                        { id: 'sport', title: 'M Sport Exhaust', desc: 'Sharper bark, louder upshift pops in Sport+.' },
                        { id: 'performance', title: 'Performance Valvetronic', desc: 'Raw straight-pipe rasp, +22 PS, aggressive overrun pops.' },
                      ] as { id: ExhaustType; title: string; desc: string }[]
                    ).map((ex) => (
                      <button
                        key={ex.id}
                        onClick={() => patchPerf({ exhaustType: ex.id })}
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          config.performance.exhaustType === ex.id
                            ? 'bg-[#1c69d4]/20 border-[#2e8be6] text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="font-semibold text-xs">{ex.title}</div>
                        <div className="text-[11px] text-slate-400 mt-1">{ex.desc}</div>
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={onPreviewRev}
                    className="flex items-center gap-2 px-5 py-3 bg-[#e31837] hover:bg-[#f02544] text-white font-display font-semibold text-xs tracking-wide rounded-lg shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Rev Engine</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
