import { metres } from "@/game/sim/units";

import { MIN_SEGMENT_M, type LevelSource, type RoadSource } from "./source";

function unique(kind: string, ids: string[]): Set<string> {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`duplicate ${kind} ${id}`);
    seen.add(id);
  }
  return seen;
}

export function checkSource(source: LevelSource): void {
  const nodes = unique(
    "node",
    source.nodes.map((node) => node.id),
  );
  const roads = unique(
    "road",
    source.roads.map((road) => road.id),
  );
  const knownRoad = (id: string): void => {
    if (!roads.has(id)) throw new Error(`unknown road ${id}`);
  };
  for (const road of source.roads) {
    for (const id of [road.from, road.to])
      if (!nodes.has(id)) throw new Error(`unknown node ${id}`);
    const counted = road.lanes.every(
      (count) => Number.isInteger(count) && count >= 0,
    );
    if (!counted || road.lanes[0] + road.lanes[1] === 0)
      throw new Error(
        `road ${road.id}: its lane counts must be whole, not negative and not both 0`,
      );
    if (!(road.limitKmh > 0))
      throw new Error(`road ${road.id}: its limit must be above 0 km/h`);
    if ((road.centreSolidM ?? []).some(([from, to]) => from > to))
      throw new Error(`road ${road.id}: a solid centre range is reversed`);
    if ((road.kerbM ?? []).some((kerb) => kerb.from > kerb.to))
      throw new Error(`road ${road.id}: a kerb range is reversed`);
  }
  for (const node of source.nodes) {
    if (node.control === "priority" && !node.priorityRoad)
      throw new Error(
        `node ${node.id}: a priority node needs its priority road`,
      );
    for (const id of node.priorityRoad ?? []) {
      knownRoad(id);
      const touches = source.roads.some(
        (road) =>
          road.id === id && (road.from === node.id || road.to === node.id),
      );
      if (!touches)
        throw new Error(
          `node ${node.id}: priority road ${id} does not touch it`,
        );
    }
  }
  for (const crossing of source.crossings) {
    knownRoad(crossing.road);
    const { periodS, offsetS, waitS, crossS } = crossing;
    const timed =
      periodS > 0 &&
      offsetS >= 0 &&
      waitS >= 0 &&
      crossS >= 0 &&
      waitS + crossS <= periodS;
    if (!timed)
      throw new Error(`road ${crossing.road}: a crossing has bad times`);
  }
  source.traffic.forEach((spawn) => knownRoad(spawn.road));
  knownRoad(source.start.road);
  knownRoad(source.goal.road);
  source.guide.forEach(knownRoad);
  if (source.goal.fromM > source.goal.toM)
    throw new Error("the goal range is reversed");
}

export function checkRoadFit(road: RoadSource, length: number): void {
  if (length < metres(MIN_SEGMENT_M))
    throw new Error(
      `road ${road.id} is shorter than ${MIN_SEGMENT_M} m between its junctions`,
    );
  const off = (atM: number): boolean => metres(atM) < 0 || metres(atM) > length;
  if ((road.kerbM ?? []).some((kerb) => off(kerb.from) || off(kerb.to)))
    throw new Error(`road ${road.id}: a kerb is off the road`);
  if ((road.centreSolidM ?? []).some(([from]) => off(from)))
    throw new Error(
      `road ${road.id}: a solid centre range starts off the road`,
    );
  const end = road.laneEnd;
  if (!end) return;
  const lanes = road.lanes[end.direction === "forward" ? 0 : 1];
  const onLane =
    Number.isInteger(end.lane) && end.lane >= 0 && end.lane < lanes;
  if (!onLane || off(end.atM))
    throw new Error(`road ${road.id}: its lane end is off the road`);
}
