import { inLane } from "@/game/sim/collision";
import { laneExists } from "@/game/sim/lane-room";
import { laneBeside } from "@/game/sim/lane-wish";
import type { Level, Segment } from "@/game/sim/level";
import { onSolidLine, type Side } from "@/game/sim/rules";
import type { Place, RunState, Vehicle } from "@/game/sim/run-state";
import { BRAKE_MAX, CAR_LENGTH } from "@/game/sim/tuning";
import { metres, seconds } from "@/game/sim/units";

export type LaneWarning = { left: boolean; right: boolean };

export const LANES_CLEAR: LaneWarning = { left: false, right: false };
export const WARN_AHEAD_TICKS = seconds(0.75);
export const WARN_ROOM = metres(2);
export const CLEAR_AHEAD_TICKS = seconds(1.25);
export const CLEAR_ROOM = metres(4);

type Spot = { road: Segment; lane: number; pos: number };

export function brakingRoom(other: number, own: number): number {
  if (other <= own) return 0;
  return Math.ceil((other * other - own * own) / (2 * BRAKE_MAX));
}

function spotOf(level: Level, place: Place): Spot | null {
  if (place.kind === "segment") {
    const road = level.segments[place.id];
    return road ? { road, lane: place.lane, pos: place.pos } : null;
  }
  const link = level.junctions[place.junctionId]?.connectors[place.id];
  const road = level.segments[link?.to ?? -1];
  if (!link || !road) return null;
  return { road, lane: link.toLane, pos: place.pos - link.length };
}

function posIn(
  level: Level,
  road: Segment,
  lane: number,
  other: Vehicle,
): number | null {
  const { place } = other;
  if (place.kind === "segment") {
    if (place.id === road.id) return inLane(other, lane) ? place.pos : null;
    const from = level.segments[place.id];
    const link = level.junctions[from?.to ?? -1]?.connectors.find(
      (c) =>
        c.from === place.id &&
        c.fromLane === place.lane &&
        c.to === road.id &&
        c.toLane === lane,
    );
    return from && link ? place.pos - from.length - link.length : null;
  }
  const link = level.junctions[place.junctionId]?.connectors[place.id];
  if (!link || link.to !== road.id || link.toLane !== lane) return null;
  return place.pos - link.length;
}

function slowerAhead(
  pos: number,
  speed: number,
  tail: number,
  other: Vehicle,
  warned: boolean,
): boolean {
  const closing = speed - other.speed;
  if (closing <= 0) return false;
  const room = warned ? CLEAR_ROOM : WARN_ROOM;
  const ahead = warned ? CLEAR_AHEAD_TICKS : WARN_AHEAD_TICKS;
  return tail - pos < brakingRoom(speed, other.speed) + closing * ahead + room;
}

function tooClose(
  pos: number,
  speed: number,
  behind: number,
  other: Vehicle,
  warned: boolean,
): boolean {
  const gap = pos - CAR_LENGTH - behind;
  const room = warned ? CLEAR_ROOM : WARN_ROOM;
  if (gap < 0) {
    const tail = behind - CAR_LENGTH;
    if (tail < pos + (warned ? room : 0)) return true;
    return slowerAhead(pos, speed, tail, other, warned);
  }
  const closing = Math.max(0, other.speed - speed);
  const ahead = warned ? CLEAR_AHEAD_TICKS : WARN_AHEAD_TICKS;
  return gap < brakingRoom(other.speed, speed) + closing * ahead + room;
}

function warns(
  level: Level,
  state: RunState,
  side: Side,
  warned: boolean,
): boolean {
  const spot = spotOf(level, state.car.place);
  if (!spot) return false;
  const { road, pos } = spot;
  const to = laneBeside(spot.lane, side);
  const along = Math.max(0, pos);
  if (to < 0 || to >= road.lanes || !laneExists(road, to, along)) return false;
  if (onSolidLine(road, Math.max(spot.lane, to), along)) return false;
  return state.npcs.some((npc) => {
    const behind = posIn(level, road, to, npc);
    return (
      behind !== null && tooClose(pos, state.car.speed, behind, npc, warned)
    );
  });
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
