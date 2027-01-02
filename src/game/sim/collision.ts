import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Connector,
  type Junction,
  type Level,
} from "./level";
import type { Car, Place, Vehicle } from "./run-state";
import { CAR_CLEARANCE_MM, CAR_LENGTH } from "./tuning";
import { POS_PER_METRE } from "./units";

export type Body = Pick<Vehicle, "place" | "speed"> & {
  via?: number | null;
  laneChange?: Car["laneChange"];
  exit?: number | null;
};

type Point = readonly [number, number];

const BODY_POINTS = 4;
const INSET = (CAR_CLEARANCE_MM * POS_PER_METRE) / 2000;

export function inLane(body: Body, lane: number): boolean {
  const { place } = body;
  if (place.kind !== "segment") return false;
  return place.lane === lane || body.laneChange?.to === lane;
}

export function connectorUnder(
  level: Level,
  junction: Junction,
  body: Body,
): Connector | undefined {
  const { place, via } = body;
  if (place.kind === "connector")
    return place.junctionId === junction.id
      ? junction.connectors[place.id]
      : undefined;
  if (via === null || via === undefined || place.pos >= CAR_LENGTH)
    return undefined;
  if (level.segments[place.id]?.from !== junction.id) return undefined;
  const connector = junction.connectors[via];
  return connector?.to === place.id ? connector : undefined;
}

function frontFromSegment(
  level: Level,
  at: Extract<Place, { kind: "segment" }>,
  other: Body,
): number | null {
  const { place } = other;
  const road = segmentOf(level, at.id);
  const ahead = level.junctions[road.to];
  const leaves = (connector: Connector | undefined): connector is Connector =>
    connector?.from === at.id && connector.fromLane === at.lane;
  if (place.kind === "connector") {
    if (place.junctionId !== road.to || place.pos >= CAR_LENGTH) return null;
    return leaves(ahead?.connectors[place.id]) ? road.length + place.pos : null;
  }
  if (place.id === at.id) return inLane(other, at.lane) ? place.pos : null;
  const through = ahead && connectorUnder(level, ahead, other);
  if (leaves(through) && through.length + place.pos < CAR_LENGTH)
    return road.length + through.length + place.pos;
  if (place.id !== road.oppositeId) return null;
  const facing =
    at.lane === -1 ? inLane(other, 0) : at.lane === 0 && inLane(other, -1);
  return facing ? road.length - place.pos + CAR_LENGTH : null;
}

export function frontOn(level: Level, at: Place, other: Body): number | null {
  if (at.kind === "segment") return frontFromSegment(level, at, other);
  const { place } = other;
  if (place.kind === "connector") {
    const same = place.junctionId === at.junctionId && place.id === at.id;
    return same ? place.pos : null;
  }
  const connector = connectorOf(junctionOf(level, at.junctionId), at.id);
  const leaving =
    place.id === connector.to &&
    place.pos < CAR_LENGTH &&
    other.via === connector.id &&
    inLane(other, connector.toLane);
  return leaving ? connector.length + place.pos : null;
}

function reaches(level: Level, body: Body, other: Body): boolean {
  const { place, laneChange } = body;
  const front = frontOn(level, place, other);
  if (front !== null && Math.abs(front - place.pos) < CAR_LENGTH) return true;
  if (place.kind !== "segment" || !laneChange) return false;
  const beside = frontOn(level, { ...place, lane: laneChange.to }, other);
  return beside !== null && Math.abs(beside - place.pos) < CAR_LENGTH;
}

function span(from: Point, to: Point): number {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  return Math.floor(Math.sqrt(dx * dx + dy * dy));
}

function pointAt({ shape, length }: Connector, pos: number): Point {
  let total = 0;
  let from = shape[0] ?? [0, 0];
  for (const to of shape) {
    total += span(from, to);
    from = to;
  }
  const along = Math.max(0, Math.min(pos, length));
  let rest = length > 0 ? Math.floor((along * total) / length) : 0;
  from = shape[0] ?? [0, 0];
  for (const to of shape) {
    const part = span(from, to);
    if (rest <= part && part > 0)
      return [
        from[0] + Math.trunc(((to[0] - from[0]) * rest) / part),
        from[1] + Math.trunc(((to[1] - from[1]) * rest) / part),
      ];
    rest -= part;
    from = to;
  }
  return from;
}

function frontAlong(connector: Connector, { place }: Body): number {
  return place.kind === "connector" ? place.pos : connector.length + place.pos;
}

function bodyPoints(connector: Connector, front: number): Point[] {
  const step = (CAR_LENGTH - 2 * INSET) / (BODY_POINTS - 1);
  const points: Point[] = [];
  for (let n = 0; n < BODY_POINTS; n++) {
    const pos = front - INSET - n * step;
    if (pos >= 0 && pos <= connector.length)
      points.push(pointAt(connector, pos));
  }
  return points;
}

function junctionUnder(
  level: Level,
  { place, via }: Body,
): Junction | undefined {
  if (place.kind === "connector") return level.junctions[place.junctionId];
  if (via === null || via === undefined) return undefined;
  return level.junctions[level.segments[place.id]?.from ?? -1];
}

export function related(one: Connector, two: Connector): boolean {
  if (one.id === two.id) return false;
  if (one.from === two.from && one.fromLane === two.fromLane) return true;
  return one.conflicts.includes(two.id) || two.conflicts.includes(one.id);
}

function crosses(level: Level, body: Body, other: Body): boolean {
  const junction = junctionUnder(level, body);
  if (!junction) return false;
  const one = connectorUnder(level, junction, body);
  const two = connectorUnder(level, junction, other);
  if (!one || !two || !related(one, two)) return false;
  const mine = frontAlong(one, body);
  const theirs = frontAlong(two, other);
  const forked = one.from === two.from && one.fromLane === two.fromLane;
  if (forked && Math.min(mine, theirs) < CAR_LENGTH)
    return Math.abs(mine - theirs) < CAR_LENGTH;
  const points = bodyPoints(two, theirs);
  return bodyPoints(one, mine).some(([x, y]) =>
    points.some(([u, v]) => {
      const dx = x - u;
      const dy = y - v;
      return dx * dx + dy * dy < CAR_CLEARANCE_MM * CAR_CLEARANCE_MM;
    }),
  );
}

export function overlapping(level: Level, body: Body, other: Body): boolean {
  return (
    reaches(level, body, other) ||
    reaches(level, other, body) ||
    crosses(level, body, other)
  );
}

export function hitsTraffic(
  level: Level,
  car: Body,
  npcs: readonly Body[],
): boolean {
  return npcs.some((npc) => overlapping(level, car, npc));
}
