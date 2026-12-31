import { ExhaustType, GameSettings, WeatherType } from '../types';

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private osc3: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private cabinFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;
  private initialized = false;
  private hornOscs: OscillatorNode[] = [];
  private hornGain: GainNode | null = null;
  private indicatorTimer = 0;
  private exhaustType: ExhaustType = 'sport';
  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = settings;
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.settings.muted ? 0 : this.settings.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      // Interior/exterior acoustic lowpass filter (muffles engine naturally inside cockpit)
      this.cabinFilter = this.ctx.createBiquadFilter();
      this.cabinFilter.type = 'lowpass';
      this.cabinFilter.frequency.value = 18000;
      this.engineGain.connect(this.cabinFilter);
      this.cabinFilter.connect(this.masterGain);

      this.effectsGain = this.ctx.createGain();
      this.effectsGain.gain.value = this.settings.effectsVolume;
      this.effectsGain.connect(this.masterGain);

      // Build white noise buffer for turbo spool, tire squeal, wind, exhaust pops, rain
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const out = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;

      const makeNoiseLoop = () => {
        const src = this.ctx!.createBufferSource();
        src.buffer = noiseBuffer;
        src.loop = true;
        return src;
      };

      // BMW S58 3.0L Inline-6 harmonic synthesis (3 firing pulses per revolution)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineFilter.Q.value = 2.6;

      this.exhaustFilter = this.ctx.createBiquadFilter();
      this.exhaustFilter.type = 'bandpass';
      this.exhaustFilter.frequency.value = 180;
      this.exhaustFilter.Q.value = 1.4;

      const waveShaper = this.ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 256 - 1;
        curve[i] = Math.tanh(x * 2.2);
      }
      waveShaper.curve = curve;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc3 = this.ctx.createOscillator();
      this.osc3.type = 'sawtooth';
      this.subOsc = this.ctx.createOscillator();
      this.subOsc.type = 'sine';

      const g1 = this.ctx.createGain();
      g1.gain.value = 0.24;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.20;
      const g3 = this.ctx.createGain();
      g3.gain.value = 0.14;
      const gSub = this.ctx.createGain();
      gSub.gain.value = 0.28;

      this.osc1.connect(g1).connect(this.engineFilter);
      this.osc2.connect(g2).connect(this.engineFilter);
      this.osc3.connect(g3).connect(this.exhaustFilter);
      this.subOsc.connect(gSub).connect(waveShaper);

      this.engineFilter.connect(waveShaper);
      this.exhaustFilter.connect(waveShaper);
      waveShaper.connect(this.engineGain);

      this.osc1.start();
      this.osc2.start();
      this.osc3.start();
      this.subOsc.start();

      // Twin-turbo spool whistle
      const turboSrc = makeNoiseLoop();
      this.turboFilter = this.ctx.createBiquadFilter();
      this.turboFilter.type = 'bandpass';
      this.turboFilter.frequency.value = 1800;
      this.turboFilter.Q.value = 10;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      turboSrc.connect(this.turboFilter).connect(this.turboGain).connect(this.engineGain);
      turboSrc.start();

      // Tire squeal
      const tireSrc = makeNoiseLoop();
      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1450;
      this.tireFilter.Q.value = 6.5;
      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;
      tireSrc.connect(this.tireFilter).connect(this.tireGain).connect(this.effectsGain);
      tireSrc.start();

      // Wind & road noise
      const windSrc = makeNoiseLoop();
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'lowpass';
      this.windFilter.frequency.value = 260;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter).connect(this.windGain).connect(this.effectsGain);
      windSrc.start();

      // Rain ambience
      const rainSrc = makeNoiseLoop();
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 2400;
      rainFilter.Q.value = 0.7;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.effectsGain);
      rainSrc.start();

      // Carbon-ceramic brake squeal layer (subtle high harmonic under hard hot braking)
      const brakeOsc = this.ctx.createOscillator();
      brakeOsc.type = 'sine';
      brakeOsc.frequency.value = 2650;
      this.brakeGain = this.ctx.createGain();
      this.brakeGain.gain.value = 0;
      brakeOsc.connect(this.brakeGain).connect(this.effectsGain);
      brakeOsc.start();

      this.initialized = true;
    } catch {
      // gracefully ignore audio failures
    }
  }

  public updateSettings(settings: GameSettings, exhaustType: ExhaustType): void {
    this.settings = settings;
    this.exhaustType = exhaustType;
    if (!this.ctx || !this.masterGain || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(
      settings.muted ? 0 : settings.masterVolume,
      now,
      0.04
    );
    this.effectsGain.gain.setTargetAtTime(settings.effectsVolume, now, 0.04);
  }

  public playColdStart(): void {
    this.unlock();
    if (!this.ctx || !this.engineGain || !this.osc1) return;
    const now = this.ctx.currentTime;
    this.osc1.frequency.setValueAtTime(28, now);
    this.osc1.frequency.exponentialRampToValueAtTime(118, now + 0.35);
    this.osc1.frequency.exponentialRampToValueAtTime(44, now + 1.1);
    this.playExhaustPop(0.85);
  }

  public playExhaustPop(intensity = 0.7): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.09 + Math.random() * 0.07;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.22));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.exhaustType === 'performance' ? 780 : this.exhaustType === 'sport' ? 540 : 320;
    const gain = this.ctx.createGain();
    const vol = this.exhaustType === 'performance' ? 0.55 : this.exhaustType === 'sport' ? 0.34 : 0.14;
    gain.gain.setValueAtTime(vol * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter).connect(gain).connect(this.effectsGain);
    src.start(now);
  }

  public playCrash(intensity = 0.6): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.26);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g).connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playDoorClick(): void {
    this.unlock();
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBlowOff(boostBar = 1.0): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted || boostBar < 0.35) return;
    const now = this.ctx.currentTime;
    const dur = 0.28;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const flutter = 0.65 + 0.35 * Math.sin(t * Math.PI * 10);
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 4.5) * flutter;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(1100, now + dur);
    bp.Q.value = 2.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.24, boostBar * 0.14), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(g).connect(this.effectsGain);
    src.start(now);
  }

  public playPassingTraffic(intensity = 0.6): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.38;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      data[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(620, now);
    filt.frequency.exponentialRampToValueAtTime(190, now + dur);
    filt.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt).connect(g).connect(this.effectsGain);
    src.start(now);
  }

  public playThunder(): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = 2.2;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.1);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp).connect(g).connect(this.effectsGain);
    src.start(now);
  }

  public playShutdown(): void {
    if (!this.ctx || !this.osc1 || this.settings.muted) return;
    const now = this.ctx.currentTime;
    this.osc1.frequency.setTargetAtTime(22, now, 0.14);
  }

  public setHorn(active: boolean): void {
    if (!this.ctx || !this.effectsGain || this.settings.muted) return;
    if (active && this.hornOscs.length === 0) {
      // Classic BMW dual-tone horn (F4 + A4)
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0.16;
      this.hornGain.connect(this.effectsGain);
      for (const f of [349, 440]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 1400;
        osc.connect(filt).connect(this.hornGain);
        osc.start();
        this.hornOscs.push(osc);
      }
    } else if (!active && this.hornOscs.length > 0) {
      this.hornOscs.forEach((o) => {
        try {
          o.stop();
          o.disconnect();
        } catch {
          // ignore
        }
      });
      this.hornOscs = [];
      this.hornGain?.disconnect();
      this.hornGain = null;
    }
  }

  public update(
    rpm: number,
    throttle: number,
    boostBar: number,
    speedKmh: number,
    lateralSlip: number,
    indicatorsActive: boolean,
    weather: WeatherType,
    isDriving: boolean,
    dt: number,
    isInterior = false,
    brakeIntensity = 0
  ): void {
    if (!this.initialized || !this.ctx || !this.engineGain || !this.osc1 || !this.osc2 || !this.osc3 || !this.subOsc) return;
    const now = this.ctx.currentTime;

    if (!isDriving) {
      // Quiet idle hum in garage/menu
      this.engineGain.gain.setTargetAtTime(0.03 * this.settings.engineVolume, now, 0.15);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.1);
      this.windGain?.gain.setTargetAtTime(0, now, 0.1);
      this.rainGain?.gain.setTargetAtTime(0, now, 0.1);
      this.brakeGain?.gain.setTargetAtTime(0, now, 0.1);
      this.osc1.frequency.setTargetAtTime(42, now, 0.1);
      this.osc2.frequency.setTargetAtTime(84, now, 0.1);
      return;
    }

    // Subtle interior cabin acoustic muffle when inside cockpit
    this.cabinFilter?.frequency.setTargetAtTime(isInterior ? 2100 : 18000, now, 0.1);

    // 6-cylinder firing frequency: (RPM / 60) * 3 pulses/rev
    const firingFreq = Math.max(36, (rpm / 60) * 3);
    const exhMult = this.exhaustType === 'performance' ? 1.25 : this.exhaustType === 'sport' ? 1.0 : 0.72;
    this.osc1.frequency.setTargetAtTime(firingFreq, now, 0.025);
    this.osc2.frequency.setTargetAtTime(firingFreq * 1.5, now, 0.025); // I6 harmonic fifth
    this.osc3.frequency.setTargetAtTime(firingFreq * 2.0, now, 0.025);
    this.subOsc.frequency.setTargetAtTime(firingFreq * 0.5, now, 0.025);

    const loadVol = (0.14 + throttle * 0.24 + (rpm / 7200) * 0.14) * this.settings.engineVolume * exhMult * (isInterior ? 0.78 : 1.0);
    this.engineGain.gain.setTargetAtTime(loadVol, now, 0.035);

    this.engineFilter?.frequency.setTargetAtTime(
      (this.exhaustType === 'performance' ? 480 : 320) + throttle * 650 + (rpm / 7200) * 980,
      now,
      0.04
    );
    this.exhaustFilter?.frequency.setTargetAtTime(160 + firingFreq * 1.4, now, 0.04);

    // Twin-turbo spool whistle
    this.turboGain?.gain.setTargetAtTime(Math.max(0, boostBar - 0.2) * 0.035, now, 0.06);
    this.turboFilter?.frequency.setTargetAtTime(1600 + boostBar * 1950, now, 0.06);

    // Tire squeal
    this.tireGain?.gain.setTargetAtTime(lateralSlip > 0.12 ? Math.min(0.22, (lateralSlip - 0.12) * 0.26) : 0, now, 0.05);
    this.tireFilter?.frequency.setTargetAtTime(1250 + speedKmh * 3.2, now, 0.08);

    // Carbon-ceramic brake squeal
    this.brakeGain?.gain.setTargetAtTime(brakeIntensity > 0.05 ? Math.min(0.032, brakeIntensity * 0.032) : 0, now, 0.08);

    // Wind & road noise
    const windLevel = Math.min(0.22, (speedKmh / 280) * 0.22) * (isInterior ? 0.55 : 1.0);
    this.windGain?.gain.setTargetAtTime(windLevel, now, 0.1);
    this.windFilter?.frequency.setTargetAtTime(220 + speedKmh * 4.5, now, 0.1);

    // Rain ambience
    const rainLevel = weather === 'heavy_rain' ? 0.18 : weather === 'light_rain' ? 0.08 : 0;
    this.rainGain?.gain.setTargetAtTime(rainLevel, now, 0.2);

    // Indicator subtle tick-tock
    if (indicatorsActive) {
      this.indicatorTimer += dt;
      if (this.indicatorTimer > 0.38) {
        this.indicatorTimer = 0;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        g.gain.setValueAtTime(0.05, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        osc.connect(g).connect(this.effectsGain!);
        osc.start(now);
        osc.stop(now + 0.04);
      }
    } else {
      this.indicatorTimer = 0.38;
    }
  }

  public dispose(): void {
    this.setHorn(false);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
