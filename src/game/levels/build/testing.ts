import type {
  Connector,
  Junction,
  Level,
  Segment,
  Turn,
} from "@/game/sim/level";

import type { LevelSource, NodeSource, RoadSource } from "./source";

export function segmentOf(level: Level, id: number): Segment {
  const segment = level.segments[id];
  if (!segment) throw new Error(`no segment ${id}`);
  return segment;
}

export function junctionAhead(level: Level, segmentId: number): Junction {
  const junction = level.junctions[segmentOf(level, segmentId).to];
  if (!junction) throw new Error(`segment ${segmentId} ends nowhere`);
  return junction;
}

export function connectorsFrom(
  level: Level,
  segmentId: number,
  lane?: number,
): Connector[] {
  return junctionAhead(level, segmentId).connectors.filter(
    (c) => c.from === segmentId && (lane === undefined || c.fromLane === lane),
  );
}

export function exitsFrom(
  level: Level,
  segmentId: number,
): { to: number; turn: Turn | null }[] {
  const exits = junctionAhead(level, segmentId).exits.find(
    (e) => e.from === segmentId,
  );
  return (exits?.to ?? []).map((to) => ({
    to,
    turn:
      connectorsFrom(level, segmentId).find((c) => c.to === to)?.turn ?? null,
  }));
}

export function exitsFromStart(
  level: Level,
): { to: number; turn: Turn | null }[] {
  return exitsFrom(level, level.start.segmentId);
}

export function isRingSegment(level: Level, id: number): boolean {
  const segment = segmentOf(level, id);
  return [segment.from, segment.to].every(
    (junction) => level.junctions[junction]?.roundabout === true,
  );
}

export function leaveRingConnectors(level: Level): Connector[] {
  return level.junctions
    .filter((junction) => junction.roundabout)
    .flatMap((junction) => junction.connectors)
    .filter((c) => isRingSegment(level, c.from) && !isRingSegment(level, c.to));
}

export function everyNumberIsInteger(value: unknown): boolean {
  if (typeof value === "number") return Number.isInteger(value);
  if (Array.isArray(value)) return value.every(everyNumberIsInteger);
  if (typeof value === "object" && value !== null)
    return Object.values(value).every(everyNumberIsInteger);
  return true;
}

export function shapeLengthM(shape: readonly [number, number][]): number {
  let total = 0;
  shape.forEach(([x, y], index) => {
    const previous = shape[index - 1];
    if (previous)
      total += Math.sqrt((x - previous[0]) ** 2 + (y - previous[1]) ** 2);
  });
  return total / 1000;
}

export function withRoad(
  source: LevelSource,
  id: string,
  change: Partial<RoadSource>,
): LevelSource {
  return {
    ...source,
    roads: source.roads.map((road) =>
      road.id === id ? { ...road, ...change } : road,
    ),
  };
}

export function fiveWay(): LevelSource {
  const end = (id: string, x: number, y: number): NodeSource => ({
    id,
    at: [x, y],
    control: "turnaround",
  });
  const road = (id: string, from: string, to: string): RoadSource => ({
    id,
    from,
    to,
    lanes: [1, 1],
    limitKmh: 40,
  });
  return {
    id: "five-way",
    parSeconds: 90,
    nodes: [
      {
        id: "c",
        at: [0, 0],
        control: "lights",
        lightSeconds: { green: 3, yellow: 3 },
      },
      end("e", 300, 0),
      end("w", -300, 0),
      end("nw", -212, 212),
      end("sw", -212, -212),
      end("s", 0, -300),
    ],
    roads: [
      {
        ...road("east", "e", "c"),
        kerbM: [{ direction: "forward", from: 0, to: 60 }],
      },
      road("west", "c", "w"),
      road("northwest", "c", "nw"),
      road("southwest", "c", "sw"),
      {
        ...road("south", "c", "s"),
        kerbM: [{ direction: "forward", from: 100, to: 250 }],
      },
    ],
    crossings: [],
    traffic: [],
    start: { road: "east", direction: "forward", atM: 20 },
    goal: { road: "south", direction: "forward", fromM: 150, toM: 200 },
    guide: ["east", "south"],
  };
}

type Dot = readonly [number, number];

function dotToLine(p: Dot, a: Dot, b: Dot): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const span = dx * dx + dy * dy;
  const along =
    span === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / span;
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

export function sampledGapMm(
  a: readonly Dot[],
  b: readonly Dot[],
  stepMm: number,
): number {
  let nearest = Infinity;
  a.forEach((end, index) => {
    const start = a[index - 1];
    if (!start) return;
    const steps = Math.ceil(
      Math.hypot(end[0] - start[0], end[1] - start[1]) / stepMm,
    );
    for (let step = 0; step <= steps; step++) {
      const t = steps === 0 ? 0 : step / steps;
      const dot: Dot = [
        start[0] + (end[0] - start[0]) * t,
        start[1] + (end[1] - start[1]) * t,
      ];
      b.forEach((to, at) => {
        const from = b[at - 1];
        if (from) nearest = Math.min(nearest, dotToLine(dot, from, to));
      });
    }
  });
  return nearest;
}
