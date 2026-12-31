import { frontOn, type Body } from "./collision";
import { connectorAhead, defaultExit } from "./exits";
import type { Level } from "./level";
import type { Place } from "./run-state";
import { stopDistance } from "./speed";
import { ACCEL, CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { brakeDistance } from "./units";

const FREE = CAR_LENGTH + FOLLOW_GAP;

function toSegment(
  level: Level,
  body: Body,
  id: number,
  lane: number,
): number | null {
  const { place } = body;
  if (place.kind === "connector") {
    const connector = level.junctions[place.junctionId]?.connectors[place.id];
    const leads = connector?.to === id && connector.toLane === lane;
    return connector && leads ? connector.length - place.pos : null;
  }
  const road = level.segments[place.id];
  if (!road || place.id === id) return null;
  const exit = body.exit ?? defaultExit(level, place.id);
  for (const from of [place.lane, body.laneChange?.to]) {
    if (from === undefined) continue;
    const connector = connectorAhead(level, place.id, from, exit)?.connector;
    if (connector?.to === id && connector.toLane === lane)
      return road.length - place.pos + connector.length;
  }
  return null;
}

function comesFrom(level: Level, spot: Place, body: Body): number | null {
  if (spot.kind !== "segment") return null;
  const { place } = body;
  if (place.kind === "segment" && place.id === spot.id) {
    const inLane =
      place.lane === spot.lane || body.laneChange?.to === spot.lane;
    return inLane && place.pos <= spot.pos ? spot.pos - place.pos : null;
  }
  const before = toSegment(level, body, spot.id, spot.lane);
  return before === null ? null : before + spot.pos;
}

function clearance(level: Level, body: Body, mkmh: number): number {
  const toStop = stopDistance(body.speed, level.grip);
  if (mkmh < body.speed) return toStop + FREE;
  return Math.max(toStop, brakeDistance(body.speed, ACCEL)) + FREE;
}

export function spotFree(
  level: Level,
  spot: Place,
  mkmh: number,
  bodies: readonly Body[],
): boolean {
  return bodies.every((body) => {
    const front = frontOn(level, spot, body);
    if (front !== null && Math.abs(front - spot.pos) < FREE) return false;
    const away = comesFrom(level, spot, body);
    return away === null || away >= clearance(level, body, mkmh);
  });
}
