import React from 'react';
import { Play, Wrench, Settings } from 'lucide-react';
import { ComputedSpecs, GameMode, GarageTab } from '../types';

interface MainMenuProps {
  specs: ComputedSpecs;
  bestSpeedKmh: number;
  onStartDriving: (mode?: GameMode) => void;
  onOpenGarage: (tab: GarageTab) => void;
  onOpenSettings: (tab: 'general' | 'camera') => void;
}

const QUICK_MODES: { id: GameMode; label: string }[] = [
  { id: 'free_roam', label: 'Roam' },
  { id: 'speed_test', label: 'Speed' },
  { id: 'time_trial', label: 'Trial' },
  { id: 'drift', label: 'Drift' },
];

export const MainMenu: React.FC<MainMenuProps> = ({
  specs,
  bestSpeedKmh,
  onStartDriving,
  onOpenGarage,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8 lg:p-12">
      {/* Subtle scrim so title stays readable while the 3D BMW dominates */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(8,10,15,0.78) 0%, rgba(8,10,15,0.34) 42%, rgba(8,10,15,0.05) 75%, rgba(8,10,15,0.22) 100%)',
        }}
      />

      {/* Minimal top wordmark */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-0.5 h-5" aria-hidden="true">
            <span className="w-1.5 h-full bg-[#0066b1] -skew-x-12 block" />
            <span className="w-1.5 h-full bg-[#2e8be6] -skew-x-12 block" />
            <span className="w-1.5 h-full bg-[#e31837] -skew-x-12 block" />
          </div>
          <span className="font-display font-bold tracking-wider text-xs sm:text-sm text-white uppercase">
            M4 CSL · Bahrain
          </span>
        </div>

        {bestSpeedKmh > 0 && (
          <div className="text-xs text-slate-300 font-mono-num">
            Best {Math.round(bestSpeedKmh)} km/h
          </div>
        )}
      </div>

      {/* Compact, instant-play action block */}
      <div className="relative z-10 w-full max-w-xs sm:max-w-sm pointer-events-auto my-auto md:my-0 md:mb-6">
        <h1 className="font-display font-bold text-4xl sm:text-5xl text-white leading-none tracking-tight">
          BMW M4 CSL
        </h1>
        <div className="mt-2 flex items-center gap-2 text-xs font-mono-num text-slate-300">
          <span>{specs.horsepowerPS} PS</span>
          <span className="text-slate-600">·</span>
          <span>{specs.zeroToHundredS}s</span>
          <span className="text-slate-600">·</span>
          <span>{specs.topSpeedKmh} km/h</span>
        </div>

        {/* Big primary PLAY trigger */}
        <button
          onClick={() => onStartDriving('free_roam')}
          className="mt-6 w-full flex items-center justify-center gap-2.5 px-6 py-4 bg-[#1c69d4] hover:bg-[#2577e8] active:scale-[0.99] text-white font-display font-bold text-base tracking-wide rounded-xl transition cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>PLAY</span>
        </button>

        {/* One-tap mode launcher */}
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          {QUICK_MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => onStartDriving(m.id)}
              className="py-2.5 bg-[#0f141e]/88 hover:bg-[#1c2433] active:bg-[#1c69d4] border border-white/12 text-slate-100 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Secondary icon + single-word actions */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            onClick={() => onOpenGarage('paint')}
            className="flex items-center justify-center gap-2 py-2.5 bg-[#0f141e]/85 hover:bg-[#19202c] border border-white/10 text-slate-200 text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 text-[#2e8be6]" />
            <span>Garage</span>
          </button>
          <button
            onClick={() => onOpenSettings('general')}
            className="flex items-center justify-center gap-2 py-2.5 bg-[#0f141e]/85 hover:bg-[#19202c] border border-white/10 text-slate-200 text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-[#2e8be6]" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Desktop-only quiet hint */}
      <div className="relative z-10 hidden sm:flex items-center justify-between text-[11px] text-slate-400">
        <span>WASD Drive · Space Brake · C Cam · M Garage</span>
        <span className="font-mono-num">RWD · 8-Speed</span>
      </div>
    </div>
  );
};
