import type { Junction, Level } from "@/game/sim/level";
import { seconds } from "@/game/sim/units";

import { crossingErrors } from "../checks/crossings";

import { checkSource } from "./check";
import { buildJunction, type Branch } from "./junctions";
import { place } from "./placement";
import { layoutRoads, nodeOf, outwardAt, type RoadLayout } from "./paths";
import { buildRoad, type BuiltRoad } from "./roads";
import { buildRoundabout, ringOrder, ringOuterM } from "./roundabout";
import { STOP_LINE_M, type LevelSource, type NodeSource } from "./source";

const LEVEL_VERSION = 1;
const DRY_GRIP = 1000;

function layoutsAt(node: NodeSource, layouts: RoadLayout[]): RoadLayout[] {
  return layouts.filter(
    ({ source }) => source.from === node.id || source.to === node.id,
  );
}

function numberJunctions(
  source: LevelSource,
  layouts: RoadLayout[],
): (nodeId: string, roadId: string) => number {
  const ids = new Map<string, number>();
  let next = 0;
  const key = (nodeId: string, roadId?: string): string =>
    JSON.stringify([nodeId, roadId]);
  for (const node of source.nodes) {
    if (node.control !== "roundabout") {
      ids.set(key(node.id), next++);
      continue;
    }
    const around = ringOrder(
      layoutsAt(node, layouts).map((layout) => ({
        roadId: layout.source.id,
        outward: outwardAt(layout, node.id),
      })),
    );
    for (const branch of around) ids.set(key(node.id, branch.roadId), next++);
  }
  return (nodeId, roadId) => {
    const id = ids.get(key(nodeId, roadId)) ?? ids.get(key(nodeId));
    if (id === undefined) throw new Error(`unknown node ${nodeId}`);
    return id;
  };
}

function setback(node: NodeSource): number {
  return node.control === "roundabout" ? ringOuterM(node) : STOP_LINE_M;
}

function branchesAt(
  node: NodeSource,
  layouts: RoadLayout[],
  roads: BuiltRoad[],
): Branch[] {
  return layoutsAt(node, layouts).map((layout) => {
    const road = roads[layouts.indexOf(layout)];
    if (!road) throw new Error(`road ${layout.source.id} was not built`);
    const arrives = layout.source.to === node.id;
    return {
      roadId: layout.source.id,
      outward: outwardAt(layout, node.id),
      arrival: arrives ? road.forward : road.backward,
      departure: arrives ? road.backward : road.forward,
    };
  });
}

export function buildLevel(source: LevelSource): Level {
  checkSource(source);
  const layouts = layoutRoads(source);
  const junctionAt = numberJunctions(source, layouts);
  let segmentCount = 0;
  const roads = layouts.map((layout) => {
    const { from, to, id } = layout.source;
    const road = buildRoad(
      layout,
      segmentCount,
      { from: junctionAt(from, id), to: junctionAt(to, id) },
      {
        from: setback(nodeOf(source, from)),
        to: setback(nodeOf(source, to)),
      },
    );
    segmentCount += (road.forward ? 1 : 0) + (road.backward ? 1 : 0);
    return road;
  });
  const segments = roads.flatMap((road) =>
    [road.forward, road.backward].flatMap((way) => (way ? [way.segment] : [])),
  );
  const junctions: Junction[] = [];
  for (const node of source.nodes) {
    const branches = branchesAt(node, layouts, roads);
    if (node.control === "roundabout") {
      const ring = buildRoundabout(
        node,
        ringOrder(branches),
        junctions.length,
        segments.length,
      );
      segments.push(...ring.segments);
      junctions.push(...ring.junctions);
    } else junctions.push(buildJunction(junctions.length, node, branches));
  }
  const level: Level = {
    id: source.id,
    version: LEVEL_VERSION,
    parTicks: seconds(source.parSeconds),
    grip: source.grip ?? DRY_GRIP,
    segments,
    junctions,
    ...place(source, roads, segments, junctions),
  };
  const [fault] = crossingErrors(level);
  if (fault !== undefined) throw new Error(fault);
  return level;
}
