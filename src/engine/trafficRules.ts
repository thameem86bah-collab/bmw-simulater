import { TrafficViolation } from '../types';
import { getRoadSectionName, roadCenterX, wrapRoadZ } from './physics';

export const SPEED_CAMERA_ZS = [-620, -1480, -2420, -3380, -4120];
export const RED_LIGHT_ZS = [-920, -1980, -2850];

export function getSpeedLimitKmh(z: number): number {
  const wz = Math.abs(wrapRoadZ(z));
  if (wz < 850) return 100; // Seef District
  if (wz < 2650) return 80; // Bahrain Bay / Financial Harbour / Diplomatic Area
  if (wz < 3650) return 60; // Juffair / Al Fateh / School zone corridor
  return 120; // Saar & Budaiya Highway West
}

export interface TrafficEnforcementInput {
  dt: number;
  elapsed: number;
  enabled: boolean;
  x: number;
  z: number;
  prevZ: number;
  speedKmh: number;
  wrongWay: boolean;
  steering: number;
  indicatorActive: boolean;
  nearestTrafficDist: number;
  policeNearby: boolean;
}

export interface TrafficEnforcementState {
  activeViolation: TrafficViolation | null;
  radarFlash: number;
  totalFinesBD: number;
  violationCount: number;
  speedLimitKmh: number;
}

export interface TrafficEnforcementHandle {
  update: (input: TrafficEnforcementInput) => TrafficEnforcementState;
  clear: () => void;
}

function crossedZ(prevZ: number, curZ: number, targetZ: number): boolean {
  // Handle looping smoothly (only match short frame delta)
  if (Math.abs(curZ - prevZ) > 120) return false;
  return (prevZ > targetZ && curZ <= targetZ) || (prevZ < targetZ && curZ >= targetZ);
}

export function createTrafficEnforcement(): TrafficEnforcementHandle {
  let nextId = 1;
  let activeViolation: TrafficViolation | null = null;
  let activeTimer = 0;
  let radarFlash = 0;
  let totalFinesBD = 0;
  let violationCount = 0;

  // Cooldown timers per violation category (seconds)
  const cooldowns = new Map<string, number>();
  let wrongWayAccum = 0;
  let lastRelLane = 1;
  let tailgateAccum = 0;

  const issue = (
    key: string,
    title: string,
    severity: 'warning' | 'fine',
    speedLimitKmh: number,
    recordedSpeedKmh: number,
    fineAmountBD: number,
    z: number,
    cooldownS: number
  ) => {
    if ((cooldowns.get(key) ?? 0) > 0) return;
    cooldowns.set(key, cooldownS);
    if (severity === 'fine') {
      totalFinesBD += fineAmountBD;
    }
    violationCount += 1;
    activeViolation = {
      id: nextId++,
      title,
      severity,
      speedLimitKmh,
      recordedSpeedKmh: Math.round(recordedSpeedKmh),
      fineAmountBD: severity === 'fine' ? fineAmountBD : 0,
      location: getRoadSectionName(z),
      timestamp: Date.now(),
    };
    activeTimer = 4.6;
  };

  const update = (inp: TrafficEnforcementInput): TrafficEnforcementState => {
    const speedLimitKmh = getSpeedLimitKmh(inp.z);

    // Decay timers
    radarFlash = Math.max(0, radarFlash - inp.dt * 2.8);
    if (activeTimer > 0) {
      activeTimer -= inp.dt;
      if (activeTimer <= 0) {
        activeViolation = null;
      }
    }
    for (const [k, v] of cooldowns.entries()) {
      if (v > 0) cooldowns.set(k, v - inp.dt);
    }

    if (!inp.enabled) {
      return { activeViolation: null, radarFlash, totalFinesBD, violationCount, speedLimitKmh };
    }

    // 1. Speed cameras along highway gantries
    for (const camZ of SPEED_CAMERA_ZS) {
      if (crossedZ(inp.prevZ, inp.z, camZ)) {
        const over = inp.speedKmh - speedLimitKmh;
        if (over > 8) {
          radarFlash = 1.0;
          const isExtreme = over > 45;
          const fine = isExtreme ? 50 : over > 25 ? 30 : 15;
          issue(
            'radar',
            isExtreme ? 'Speed Camera · Excessive Speeding' : 'Speed Camera · Speeding',
            'fine',
            speedLimitKmh,
            inp.speedKmh,
            fine,
            inp.z,
            6.5
          );
        }
      }
    }

    // 2. Red-light enforcement at Bahrain signalized junctions (synced: Red 0..8s of 20.5s cycle)
    const sigCycle = inp.elapsed % 20.5;
    const isRedLight = sigCycle < 8;
    if (isRedLight && inp.speedKmh > 16) {
      for (const jz of RED_LIGHT_ZS) {
        if (crossedZ(inp.prevZ, inp.z, jz)) {
          radarFlash = 0.85;
          issue(
            'red_light',
            'Red-Light Violation',
            'fine',
            speedLimitKmh,
            inp.speedKmh,
            40,
            inp.z,
            8
          );
        }
      }
    }

    // 3. Police patrol speeding enforcement
    if (inp.policeNearby && inp.speedKmh > speedLimitKmh + 18) {
      issue(
        'police_speed',
        'Traffic Police · Speeding Stop Notice',
        'fine',
        speedLimitKmh,
        inp.speedKmh,
        35,
        inp.z,
        12
      );
    }

    // 4. Wrong-way driving warning/fine
    if (inp.wrongWay && inp.speedKmh > 25) {
      wrongWayAccum += inp.dt;
      if (wrongWayAccum > 1.2) {
        wrongWayAccum = 0;
        issue(
          'wrong_way',
          'Wrong-Way Driving',
          inp.policeNearby ? 'fine' : 'warning',
          speedLimitKmh,
          inp.speedKmh,
          inp.policeNearby ? 45 : 0,
          inp.z,
          8
        );
      }
    } else {
      wrongWayAccum = 0;
    }

    // 5. Abrupt lane change without turn indicator
    const relX = inp.x - roadCenterX(inp.z);
    if (relX > 1.5 && relX < 18 && inp.speedKmh > 40) {
      const curLane = Math.max(0, Math.min(3, Math.floor((relX - 1.6) / 3.9)));
      if (curLane !== lastRelLane) {
        if (!inp.indicatorActive && Math.abs(inp.steering) > 0.08) {
          issue(
            'no_ind',
            'Lane Change Without Indicator',
            'warning',
            speedLimitKmh,
            inp.speedKmh,
            0,
            inp.z,
            10
          );
        }
        lastRelLane = curLane;
      }
    }

    // 6. Unsafe following distance (tailgating)
    if (inp.nearestTrafficDist < 7.2 && inp.speedKmh > 55) {
      tailgateAccum += inp.dt;
      if (tailgateAccum > 1.4) {
        tailgateAccum = 0;
        issue(
          'tailgate',
          'Unsafe Following Distance',
          'warning',
          speedLimitKmh,
          inp.speedKmh,
          0,
          inp.z,
          12
        );
      }
    } else {
      tailgateAccum = 0;
    }

    return {
      activeViolation,
      radarFlash,
      totalFinesBD,
      violationCount,
      speedLimitKmh,
    };
  };

  const clear = () => {
    activeViolation = null;
    activeTimer = 0;
    radarFlash = 0;
    totalFinesBD = 0;
    violationCount = 0;
    cooldowns.clear();
    wrongWayAccum = 0;
    tailgateAccum = 0;
  };

  return { update, clear };
}
