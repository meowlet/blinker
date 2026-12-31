import { segmentOf, type Level } from "./level";
import type { Car } from "./run-state";
import {
  AUTO_STOP_DECEL,
  CAR_LENGTH,
  KERB_MAX_SPEED,
  LANE_CHANGE_TICKS,
} from "./tuning";

const FULL_GRIP = 1000;

export function kerbSpeed(level: Level, car: Car, speed: number): number {
  const { place, laneChange } = car;
  if (place.kind !== "segment") return speed;
  const across =
    laneChange !== null && laneChange.ticksLeft * 2 <= LANE_CHANGE_TICKS;
  const lane = across ? laneChange.to : place.lane;
  if (lane !== segmentOf(level, place.id).lanes) return speed;
  const easing = Math.floor((AUTO_STOP_DECEL * level.grip) / FULL_GRIP);
  return Math.min(speed, Math.max(KERB_MAX_SPEED, car.speed - easing));
}

export function standsWhereBarred(level: Level, car: Car): boolean {
  const { place, laneChange } = car;
  if (car.speed !== 0 || place.kind !== "segment") return false;
  const road = segmentOf(level, place.id);
  if (place.lane !== road.lanes && laneChange?.to !== road.lanes) return false;
  return road.kerb.some(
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
