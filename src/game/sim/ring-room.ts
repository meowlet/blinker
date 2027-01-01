import { inLane, type Body } from "./collision";
import { connectorAhead, defaultExit } from "./exits";
import type { Others } from "./gates";
import {
  segmentOf,
  type Connector,
  type Junction,
  type Level,
  type Segment,
} from "./level";
import { stopDistance } from "./speed";
import { CAR_LENGTH, FOLLOW_GAP } from "./tuning";

const SLOT = CAR_LENGTH + FOLLOW_GAP;
const MAX_ARCS = 16;
const JOINER_SPARE = 2;

function bound(level: Level, other: Body, to: number, toLane: number): boolean {
  const { place, speed } = other;
  if (place.kind === "connector") {
    const onto = level.junctions[place.junctionId]?.connectors[place.id];
    return onto?.to === to && onto.toLane === toLane;
  }
  if (place.id === to) return inLane(other, toLane);
  const left = segmentOf(level, place.id).length - place.pos;
  if (speed <= 0 || stopDistance(speed, level.grip) + speed <= left)
    return false;
  const exit = other.exit ?? defaultExit(level, place.id);
  const onto = connectorAhead(level, place.id, place.lane, exit)?.connector;
  return onto?.to === to && onto.toLane === toLane;
}

function slotsOf(arc: Segment): number {
  return Math.max(1, Math.floor(arc.length / SLOT));
}

function arcAfter(level: Level, arc: Segment): Segment | undefined {
  const onward = level.junctions[arc.to]?.connectors.find(
    (connector) =>
      connector.from === arc.id && level.segments[connector.to]?.ring === true,
  );
  return onward && level.segments[onward.to];
}

function taken(
  level: Level,
  others: Others,
  self: number,
  to: number,
  toLane: number,
): number {
  let count = 0;
  others.forEach((other, n) => {
    if (other && n !== self && bound(level, other, to, toLane)) count += 1;
  });
  return count;
}

function spareOn(
  level: Level,
  others: Others,
  self: number,
  arc: Segment,
  lane: number,
): number {
  let spare = 0;
  let next: Segment | undefined = arc;
  for (let n = 0; next && n < MAX_ARCS && (n === 0 || next !== arc); n++) {
    spare += slotsOf(next) - taken(level, others, self, next.id, lane);
    next = arcAfter(level, next);
  }
  return spare;
}

function waitsAtLine(
  level: Level,
  others: Others,
  arc: Segment,
  lane: number,
): boolean {
  return others.some((other, n) => {
    if (!other || n === 0 || other.speed > 0) return false;
    const { place } = other;
    if (place.kind !== "segment") return false;
    const road = segmentOf(level, place.id);
    if (!road.ring || road.to !== arc.from || place.pos < road.length)
      return false;
    const exit = other.exit ?? defaultExit(level, place.id);
    const onto = connectorAhead(level, place.id, place.lane, exit)?.connector;
    return onto?.to === arc.id && onto.toLane === lane;
  });
}

export function ringFull(
  level: Level,
  { from, to, toLane }: Connector,
  others: Others,
  self: number,
): boolean {
  const arc = level.segments[to];
  if (!arc?.ring) return false;
  const full = taken(level, others, self, to, toLane) >= slotsOf(arc);
  if (level.segments[from]?.ring === true)
    return full && spareOn(level, others, -1, arc, toLane) > 0;
  if (full || waitsAtLine(level, others, arc, toLane)) return true;
  return spareOn(level, others, self, arc, toLane) < JOINER_SPARE;
}

export function letsOut(
  level: Level,
  junction: Junction,
  connector: Connector,
  others: Others,
  self: number,
): boolean {
  if (!junction.roundabout) return false;
  return others.some((other, n) => {
    if (!other || n === 0 || n === self || other.speed > 0) return false;
    const { place } = other;
    if (place.kind !== "segment" || place.id !== connector.from) return false;
    if (place.pos < segmentOf(level, place.id).length) return false;
    const exit = other.exit ?? defaultExit(level, place.id);
    const ahead = connectorAhead(level, place.id, place.lane, exit);
    return ahead !== null && ahead.connector.yieldTo.includes(connector.id);
  });
}
