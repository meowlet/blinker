import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Connector,
  type Level,
} from "./level";
import type { Car, Place, Vehicle } from "./run-state";
import { CAR_CLEARANCE_MM, CAR_LENGTH } from "./tuning";

export type Body = Vehicle & { laneChange?: Car["laneChange"] };

type Point = readonly [number, number];

const BODY_POINTS = 4;

export function inLane(body: Body, lane: number): boolean {
  const { place } = body;
  if (place.kind !== "segment") return false;
  return place.lane === lane || body.laneChange?.to === lane;
}

export function frontOn(level: Level, at: Place, other: Body): number | null {
  const { place } = other;
  if (at.kind === "connector") {
    if (place.kind === "connector") {
      const same = place.junctionId === at.junctionId && place.id === at.id;
      return same ? place.pos : null;
    }
    const connector = connectorOf(junctionOf(level, at.junctionId), at.id);
    const leaving =
      place.id === connector.to &&
      place.pos < CAR_LENGTH &&
      inLane(other, connector.toLane);
    return leaving ? connector.length + place.pos : null;
  }
  const road = segmentOf(level, at.id);
  if (place.kind === "connector") {
    if (place.junctionId !== road.to || place.pos >= CAR_LENGTH) return null;
    const connector = connectorOf(junctionOf(level, road.to), place.id);
    const entering = connector.from === at.id && connector.fromLane === at.lane;
    return entering ? road.length + place.pos : null;
  }
  if (place.id === at.id) return inLane(other, at.lane) ? place.pos : null;
  if (place.id !== road.oppositeId) return null;
  const facing =
    at.lane === -1 ? inLane(other, 0) : at.lane === 0 && inLane(other, -1);
  return facing ? road.length - place.pos + CAR_LENGTH : null;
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

function bodyPoints(connector: Connector, front: number): Point[] {
  return Array.from({ length: BODY_POINTS }, (_, n) =>
    pointAt(connector, front - (n * CAR_LENGTH) / (BODY_POINTS - 1)),
  );
}

function crosses(level: Level, body: Body, other: Body): boolean {
  const a = body.place;
  const b = other.place;
  if (a.kind !== "connector" || b.kind !== "connector") return false;
  if (a.junctionId !== b.junctionId || a.id === b.id) return false;
  const junction = junctionOf(level, a.junctionId);
  const one = connectorOf(junction, a.id);
  const two = connectorOf(junction, b.id);
  const fork = one.from === two.from && one.fromLane === two.fromLane;
  if (
    !fork &&
    !one.conflicts.includes(two.id) &&
    !two.conflicts.includes(one.id)
  )
    return false;
  const theirs = bodyPoints(two, b.pos);
  return bodyPoints(one, a.pos).some(([x, y]) =>
    theirs.some(([u, v]) => {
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
