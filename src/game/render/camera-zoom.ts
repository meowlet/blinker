import { controlSpeed } from "@/game/sim/speed";
import { MAX_SPEED } from "@/game/sim/tuning";
import {
  MKMH_PER_KMH,
  POS_PER_METRE,
  TICKS_PER_SECOND,
} from "@/game/sim/units";

import { WORLD_PER_M } from "./palette";

export const REST_AHEAD_M = 52;
export const REACTION_S = 2;
export const MARGIN_M = 3;
export const MIN_PIXELS_PER_METRE = 3;
export const MAX_PIXELS_PER_METRE = 14;
export const CAR_FROM_BOTTOM_SLOW = 0.25;
export const CAR_FROM_BOTTOM_FAST = 0.18;
export const WIDEN_TIME_MS = 200;
export const TIGHTEN_TIME_MS = 900;
export const TURN_LEAD_MAX = 0.06;
export const TURN_LEAD_FULL_AT = 0.6;

const MAX_KMH = MAX_SPEED / MKMH_PER_KMH;

export type Frame = { pixelsPerMetre: number; carFromBottom: number };

function brakedStopM(speed: number, grip: number): number {
  let car = { speed, brakeTicks: 0 };
  let travelled = 0;
  while (car.speed > 0) {
    car = controlSpeed(car, ["brake"], grip);
    travelled += car.speed;
  }
  return travelled / POS_PER_METRE;
}

export function stoppingDistancesM(grip: number): number[] {
  return Array.from({ length: MAX_KMH + 1 }, (_, kmh) =>
    brakedStopM(kmh * MKMH_PER_KMH, grip),
  );
}

function clampSpeed(speed: number): number {
  return Math.min(MAX_SPEED, Math.max(0, speed));
}

export function stoppingDistanceM(
  stops: readonly number[],
  speed: number,
): number {
  const kmh = clampSpeed(speed) / MKMH_PER_KMH;
  const below = Math.floor(kmh);
  const low = stops[below] ?? 0;
  const high = stops[below + 1] ?? low;
  return low + (high - low) * (kmh - below);
}

export function lookAheadM(stops: readonly number[], speed: number): number {
  const metresPerSecond =
    (clampSpeed(speed) * TICKS_PER_SECOND) / POS_PER_METRE;
  return (
    stoppingDistanceM(stops, speed) + metresPerSecond * REACTION_S + MARGIN_M
  );
}

export function frameFor(
  stops: readonly number[],
  height: number,
  speed: number,
): Frame {
  const share = clampSpeed(speed) / MAX_SPEED;
  const carFromBottom =
    CAR_FROM_BOTTOM_SLOW +
    (CAR_FROM_BOTTOM_FAST - CAR_FROM_BOTTOM_SLOW) * share;
  const widest = Math.min(
    (height * (1 - CAR_FROM_BOTTOM_SLOW)) / REST_AHEAD_M,
    (height * (1 - carFromBottom)) / lookAheadM(stops, speed),
  );
  const pixelsPerMetre = Math.min(
    MAX_PIXELS_PER_METRE,
    Math.max(MIN_PIXELS_PER_METRE, widest),
  );
  return { pixelsPerMetre, carFromBottom };
}

export function visibleAheadM(frame: Frame, height: number): number {
  return (height * (1 - frame.carFromBottom)) / frame.pixelsPerMetre;
}

export function easeViewSpeed(
  current: number,
  target: number,
  deltaMs: number,
): number {
  const time = target > current ? WIDEN_TIME_MS : TIGHTEN_TIME_MS;
  return current + (target - current) * (1 - Math.exp(-deltaMs / time));
}

export function turnLead(headingError: number): number {
  return TURN_LEAD_MAX * Math.tanh(headingError / TURN_LEAD_FULL_AT);
}

export function screenScale(
  worldSize: number,
  pixelsPerMetre: number,
  minPixels: number,
  maxPixels: number,
): number {
  const pixels = (worldSize * pixelsPerMetre) / WORLD_PER_M;
  return Math.min(maxPixels, Math.max(minPixels, pixels)) / pixels;
}
