import type { Segment } from "./level";
import { laneExists } from "./lane-room";
import type { Side } from "./rules";
import type { Car } from "./run-state";
import { ACCEL, LANE_CHANGE_TICKS, LANE_WISH_TICKS } from "./tuning";

type Wish = Car["laneWish"];

const SPEEDING_UP = (ACCEL * LANE_CHANGE_TICKS * (LANE_CHANGE_TICKS + 1)) / 2;

export function laneBeside(lane: number, side: Side): number {
  return lane + (side === "left" ? -1 : 1);
}

export function fresh(car: Car, side: Side): Wish {
  return car.speed > 0 ? { side, ticksLeft: LANE_WISH_TICKS } : null;
}

export function wishAfterRefusal(
  road: Segment,
  car: Car,
  lane: number,
  pos: number,
  side: Side,
): Wish {
  const to = laneBeside(lane, side);
  const soon = pos + car.speed * LANE_WISH_TICKS;
  if (to === -1) return null;
  const opens =
    laneExists(road, to, pos) ||
    (to === road.lanes &&
      road.kerb.some((kerb) => kerb.from > pos && kerb.from <= soon));
  return opens ? fresh(car, side) : null;
}

export function waited(wish: NonNullable<Wish>): Wish {
  return wish.ticksLeft > 1 ? { ...wish, ticksLeft: wish.ticksLeft - 1 } : null;
}

export function solidInChange(
  road: Segment,
  boundary: number,
  pos: number,
  speed: number,
): boolean {
  const furthest = pos + speed * LANE_CHANGE_TICKS + SPEEDING_UP;
  return road.solid.some(
    (line) =>
      line.boundary === boundary && line.from <= furthest && pos <= line.to,
  );
}
