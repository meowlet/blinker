import { connectorUnder, inLane, related, type Body } from "./collision";
import { connectorAhead, defaultExit } from "./exits";
import type { Connector, Junction, Level } from "./level";
import { lightAt } from "./lights";
import {
  CAR_LENGTH,
  FOLLOW_GAP,
  SIGNAL_AHEAD_M,
  YIELD_GAP_TICKS,
} from "./tuning";
import { brakeDistance, metres } from "./units";

export type Others = readonly (Body | undefined)[];

const JUNCTIONS_BACK = 3;

function leadsIn(
  level: Level,
  junction: Junction,
  yieldTo: readonly number[],
  segmentId: number,
  lane: number,
  otherLane: number,
  budget: number,
  further: number,
): boolean {
  const ahead = level.junctions[level.segments[segmentId]?.to ?? -1];
  if (!ahead) return false;
  for (const connector of ahead.connectors) {
    if (connector.from !== segmentId) continue;
    if (connector.fromLane !== lane && connector.fromLane !== otherLane)
      continue;
    if (ahead.id === junction.id) {
      if (connector.legal && yieldTo.includes(connector.id)) return true;
      continue;
    }
    const onward = level.segments[connector.to];
    if (!onward || further === 0) continue;
    const rest = budget - connector.length - onward.length;
    const { to, toLane } = connector;
    if (
      rest >= 0 &&
      leadsIn(level, junction, yieldTo, to, toLane, toLane, rest, further - 1)
    )
      return true;
  }
  return false;
}

function arrives(
  level: Level,
  junction: Junction,
  yieldTo: readonly number[],
  other: Body,
  gapTicks: number,
): boolean {
  const { place, speed } = other;
  if (speed <= 0) return false;
  const reach = speed * gapTicks;
  const back = JUNCTIONS_BACK;
  if (place.kind === "segment") {
    const road = level.segments[place.id];
    if (!road) return false;
    const rest = reach - (road.length - place.pos);
    const { id, lane } = place;
    const to = other.laneChange?.to ?? lane;
    return (
      rest >= 0 && leadsIn(level, junction, yieldTo, id, lane, to, rest, back)
    );
  }
  const connector = level.junctions[place.junctionId]?.connectors[place.id];
  const road = level.segments[connector?.to ?? -1];
  if (!connector || !road) return false;
  const rest = reach - (connector.length - place.pos) - road.length;
  const { to, toLane } = connector;
  return (
    rest >= 0 &&
    leadsIn(level, junction, yieldTo, to, toLane, toLane, rest, back)
  );
}

export function signalsAway(
  level: Level,
  junction: Junction,
  across: readonly number[],
  other: Body,
  seenForTicks = 0,
): boolean {
  const { place, exit } = other;
  if (place.kind !== "segment" || exit === undefined) return false;
  const road = level.segments[place.id];
  if (!road || road.to !== junction.id) return false;
  const left = road.length - place.pos + other.speed * seenForTicks;
  if (left > metres(SIGNAL_AHEAD_M)) return false;
  const ahead = connectorAhead(level, place.id, place.lane, exit);
  return ahead !== null && !across.includes(ahead.connector.id);
}

export function mustYield(
  level: Level,
  junction: Junction,
  connector: Connector,
  others: Others,
  self = -1,
  gapTicks = YIELD_GAP_TICKS,
): boolean {
  const { yieldTo } = connector;
  if (yieldTo.length === 0) return false;
  return others.some((other, n) => {
    if (!other || n === self) return false;
    const { place } = other;
    const onOne =
      place.kind === "connector" &&
      place.junctionId === junction.id &&
      yieldTo.includes(place.id);
    return onOne || arrives(level, junction, yieldTo, other, gapTicks);
  });
}

export function standsFirst(
  level: Level,
  junction: Junction,
  { yieldTo }: Connector,
  others: Others,
  self: number,
  tick: number,
): boolean {
  if (yieldTo.length === 0 || junction.lights === null) return false;
  return others.some((other, n) => {
    if (!other || n === self) return false;
    const { place } = other;
    if (place.kind !== "segment") return false;
    const road = level.segments[place.id];
    if (!road || road.to !== junction.id) return false;
    if (road.length - place.pos > CAR_LENGTH + FOLLOW_GAP) return false;
    if (lightAt(junction, place.id, tick) === "red") return false;
    const exit = other.exit ?? defaultExit(level, place.id);
    const ahead = connectorAhead(level, place.id, place.lane, exit);
    if (!ahead || !yieldTo.includes(ahead.connector.id)) return false;
    return !others.some(
      (front, m) =>
        front !== undefined &&
        m !== n &&
        front.place.kind === "segment" &&
        front.place.id === place.id &&
        front.place.lane === place.lane &&
        front.place.pos > place.pos,
    );
  });
}

export function boxTaken(
  level: Level,
  junction: Junction,
  connector: Connector,
  others: Others,
  self: number,
): boolean {
  return others.some((other, n) => {
    if (!other || n === self) return false;
    const under = connectorUnder(level, junction, other);
    return under !== undefined && related(connector, under);
  });
}

export function crossedByCommitted(
  level: Level,
  junction: Junction,
  connector: Connector,
  others: Others,
  self: number,
  brake: number,
): boolean {
  return others.some((other, n) => {
    if (!other || n === self || other.speed <= 0) return false;
    const { place } = other;
    if (place.kind !== "segment") return false;
    const road = level.segments[place.id];
    if (!road || road.to !== junction.id) return false;
    if (brakeDistance(other.speed, brake) <= road.length - place.pos)
      return false;
    return junction.connectors.some(
      (across) =>
        across.from === place.id &&
        connector.conflicts.includes(across.id) &&
        inLane(other, across.fromLane),
    );
  });
}
