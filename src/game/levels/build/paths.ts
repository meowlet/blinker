import { arcThenStraight } from "./arc";
import { at, sub, unit, type Vec } from "./geometry";
import type { LevelSource, NodeSource, RoadSource } from "./source";

export type RoadLayout = {
  source: RoadSource;
  path: Vec[];
  arcM: [number, number] | null;
};
export function nodeOf(source: LevelSource, id: string): NodeSource {
  const node = source.nodes.find((candidate) => candidate.id === id);
  if (!node) throw new Error(`unknown node ${id}`);
  return node;
}

function toVec(node: NodeSource): Vec {
  return { x: node.at[0], y: node.at[1] };
}

function layoutArc(source: LevelSource, road: RoadSource): RoadLayout {
  const others = source.roads.filter(
    (other) =>
      other.id !== road.id &&
      (other.from === road.from || other.to === road.from),
  );
  const lead = others[0];
  if (!road.arc || others.length !== 1 || !lead || lead.arc)
    throw new Error(
      `road ${road.id}: an arc must start where exactly one straight road ends`,
    );
  const start = toVec(nodeOf(source, road.from));
  const before = nodeOf(source, lead.from === road.from ? lead.to : lead.from);
  const heading = unit(sub(start, toVec(before)));
  const end = toVec(nodeOf(source, road.to));
  return {
    source: road,
    ...arcThenStraight(road, road.arc, start, heading, end),
  };
}

export function layoutRoads(source: LevelSource): RoadLayout[] {
  return source.roads.map((road) => {
    if (road.from === road.to)
      throw new Error(`road ${road.id} starts and ends at the same node`);
    if (road.arc) return layoutArc(source, road);
    const path = [
      toVec(nodeOf(source, road.from)),
      toVec(nodeOf(source, road.to)),
    ];
    return { source: road, path, arcM: null };
  });
}

export function outwardAt(layout: RoadLayout, nodeId: string): Vec {
  const { path, source } = layout;
  return source.from === nodeId
    ? unit(sub(at(path, 1), at(path, 0)))
    : unit(sub(at(path, -2), at(path, -1)));
}
