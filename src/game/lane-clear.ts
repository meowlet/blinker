import { laneExists } from "@/game/sim/lane-room";
import { laneBeside } from "@/game/sim/lane-wish";
import type { Level } from "@/game/sim/level";
import { onSolidLine, type Side } from "@/game/sim/rules";
import type { RunState, Vehicle } from "@/game/sim/run-state";
import { BRAKE_MAX, CAR_LENGTH } from "@/game/sim/tuning";
import { metres, seconds } from "@/game/sim/units";

export type LaneWarning = { left: boolean; right: boolean };

export const LANES_CLEAR: LaneWarning = { left: false, right: false };
export const WARN_AHEAD_TICKS = seconds(0.75);
export const WARN_ROOM = metres(2);
export const CLEAR_AHEAD_TICKS = seconds(1.25);
export const CLEAR_ROOM = metres(4);

export function brakingRoom(closing: number): number {
  return closing <= 0 ? 0 : Math.ceil((closing * closing) / (2 * BRAKE_MAX));
}

function tooClose(car: Vehicle, other: Vehicle, warned: boolean): boolean {
  const gap = car.place.pos - CAR_LENGTH - other.place.pos;
  const room = warned ? CLEAR_ROOM : WARN_ROOM;
  if (gap < 0)
    return other.place.pos - CAR_LENGTH < car.place.pos + (warned ? room : 0);
  const closing = Math.max(0, other.speed - car.speed);
  const ahead = warned ? CLEAR_AHEAD_TICKS : WARN_AHEAD_TICKS;
  return gap < brakingRoom(closing) + closing * ahead + room;
}

function warns(
  level: Level,
  state: RunState,
  side: Side,
  warned: boolean,
): boolean {
  const { place } = state.car;
  if (place.kind !== "segment") return false;
  const road = level.segments[place.id];
  const to = laneBeside(place.lane, side);
  if (!road || to < 0 || to >= road.lanes) return false;
  if (!laneExists(road, to, place.pos)) return false;
  if (onSolidLine(road, Math.max(place.lane, to), place.pos)) return false;
  return state.npcs.some(
    (npc) =>
      npc.place.kind === "segment" &&
      npc.place.id === place.id &&
      npc.place.lane === to &&
      tooClose(state.car, npc, warned),
  );
}

export function laneWarning(
  level: Level,
  state: RunState,
  previous: LaneWarning,
): LaneWarning {
  const left = warns(level, state, "left", previous.left);
  const right = warns(level, state, "right", previous.right);
  return left === previous.left && right === previous.right
    ? previous
    : { left, right };
}
