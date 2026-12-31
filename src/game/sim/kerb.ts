import { segmentOf, type Level } from "./level";
import type { Car } from "./run-state";
import {
  AUTO_STOP_DECEL,
  CAR_LENGTH,
  KERB_MAX_SPEED,
  LANE_CHANGE_TICKS,
} from "./tuning";

const FULL_GRIP = 1000;

function nearerLane(car: Car): number | null {
  const { place, laneChange } = car;
  if (place.kind !== "segment") return null;
  const across =
    laneChange !== null && laneChange.ticksLeft * 2 <= LANE_CHANGE_TICKS;
  return across ? laneChange.to : place.lane;
}

function onKerb(level: Level, car: Car): boolean {
  const { place } = car;
  return (
    place.kind === "segment" &&
    nearerLane(car) === segmentOf(level, place.id).lanes
  );
}

export function kerbSpeed(level: Level, car: Car, speed: number): number {
  if (!onKerb(level, car)) return speed;
  const easing = Math.floor((AUTO_STOP_DECEL * level.grip) / FULL_GRIP);
  return Math.min(speed, Math.max(KERB_MAX_SPEED, car.speed - easing));
}

export function standsWhereBarred(level: Level, car: Car): boolean {
  const { place } = car;
  if (car.speed !== 0 || place.kind !== "segment" || !onKerb(level, car))
    return false;
  return segmentOf(level, place.id).kerb.some(
    (kerb) =>
      kerb.noStopping &&
      kerb.from < place.pos &&
      place.pos - CAR_LENGTH < kerb.to,
  );
}

export function delivers(level: Level, car: Car): boolean {
  const { place } = car;
  const { goal } = level;
  return (
    car.speed === 0 &&
    car.laneChange === null &&
    place.kind === "segment" &&
    place.id === goal.segmentId &&
    place.lane === segmentOf(level, place.id).lanes &&
    goal.from <= place.pos &&
    place.pos <= goal.to
  );
}
