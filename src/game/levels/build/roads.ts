import type { Range, Segment, Turn } from "@/game/sim/level";
import { kmh, metres } from "@/game/sim/units";

import { LANE_WIDTH_MM, MEDIAN_WIDTH_MM } from "../layout";
import {
  add,
  at,
  lengthOf,
  pathLength,
  rightOf,
  scale,
  slicePath,
  sub,
  toMm,
  unit,
  type Point,
  type Vec,
} from "./geometry";
import { checkRoadFit } from "./check";
import type { RoadLayout } from "./paths";
import {
  SOLID_BEFORE_JUNCTION_M,
  type Direction,
  type RoadSource,
} from "./source";

export type Carriageway = {
  segment: Segment;
  line: Vec[];
  roadId: string | null;
  arrows: Turn[][] | null;
};
export type BuiltRoad = {
  source: RoadSource;
  forward: Carriageway | null;
  backward: Carriageway | null;
};
export type End = { point: Vec; heading: Vec };

function clamp(value: number, length: number): number {
  return Math.min(Math.max(value, 0), length);
}

export function ownRange(length: number, fromM: number, toM: number): Range {
  return { from: clamp(metres(fromM), length), to: clamp(metres(toM), length) };
}

export function roadRange(
  direction: Direction,
  length: number,
  fromM: number,
  toM: number,
): Range {
  const range = ownRange(length, fromM, toM);
  if (direction === "forward") return range;
  return { from: length - range.to, to: length - range.from };
}

function notEmpty(range: Range): boolean {
  return range.to > range.from;
}

function solidLines(
  road: RoadSource,
  direction: Direction,
  lanes: number,
  length: number,
): Segment["solid"] {
  const centre = (road.centreSolidM ?? []).map(([fromM, toM]) => ({
    ...roadRange(direction, length, fromM, toM),
    boundary: 0,
  }));
  const before = road.lineSolidBeforeJunctionM ?? SOLID_BEFORE_JUNCTION_M;
  const dividers = Array.from(
    { length: Math.max(0, lanes - 1) },
    (_, index) => ({
      from: clamp(length - metres(before), length),
      to: length,
      boundary: index + 1,
    }),
  );
  return [...centre, ...dividers].filter(notEmpty);
}

type Frame = {
  id: number;
  oppositeId: number | null;
  from: number;
  to: number;
  length: number;
  shape: Point[];
  arcM: [number, number] | null;
};

function segmentFor(
  road: RoadSource,
  direction: Direction,
  frame: Frame,
): Segment {
  const { length } = frame;
  const lanes = road.lanes[direction === "forward" ? 0 : 1];
  const laneEnd = road.laneEnd?.direction === direction ? road.laneEnd : null;
  const curve =
    frame.arcM && road.arc
      ? [
          {
            ...roadRange(direction, length, frame.arcM[0], frame.arcM[1]),
            safeMkmh: kmh(road.arc.safeKmh),
          },
        ]
      : [];
  return {
    id: frame.id,
    length,
    lanes,
    from: frame.from,
    to: frame.to,
    oppositeId: frame.oppositeId,
    median: road.median ?? false,
    noEntry: road.noEntryFrom === (direction === "forward" ? "from" : "to"),
    ring: false,
    limits: [
      { from: 0, mkmh: kmh(road.limitKmh) },
      ...(road.limitZonesM ?? [])
        .filter((zone) => zone.direction === direction)
        .map((zone) => ({ from: metres(zone.fromM), mkmh: kmh(zone.kmh) })),
    ],
    solid: solidLines(road, direction, lanes, length),
    laneEnds: laneEnd ? [{ lane: laneEnd.lane, at: metres(laneEnd.atM) }] : [],
    curves: curve.filter(notEmpty),
    kerb: (road.kerbM ?? [])
      .filter((kerb) => kerb.direction === direction)
      .map((kerb) => ({
        ...ownRange(length, kerb.from, kerb.to),
        noStopping: kerb.noStopping ?? false,
      }))
      .filter(notEmpty),
    shape: frame.shape,
  };
}

export function buildRoad(
  layout: RoadLayout,
  firstId: number,
  junctions: { from: number; to: number },
  setbacks: { from: number; to: number },
): BuiltRoad {
  const road = layout.source;
  const total = pathLength(layout.path);
  if (total - setbacks.from - setbacks.to <= 0)
    throw new Error(`road ${road.id} is shorter than its junctions`);
  const line = slicePath(layout.path, setbacks.from, total - setbacks.to);
  const shape = line.map(toMm);
  const length = lengthOf(shape);
  checkRoadFit(road, length);
  const arcM: [number, number] | null = layout.arcM && [
    layout.arcM[0] - setbacks.from,
    layout.arcM[1] - setbacks.from,
  ];
  const forwardId = road.lanes[0] > 0 ? firstId : null;
  const backwardId =
    road.lanes[1] > 0 ? firstId + (forwardId === null ? 0 : 1) : null;
  const way = (
    direction: Direction,
    frame: Frame,
    travel: Vec[],
  ): Carriageway => ({
    segment: segmentFor(road, direction, frame),
    line: travel,
    roadId: road.id,
    arrows: road.laneArrows?.[direction] ?? null,
  });
  return {
    source: road,
    forward:
      forwardId === null
        ? null
        : way(
            "forward",
            {
              id: forwardId,
              oppositeId: backwardId,
              ...junctions,
              length,
              shape,
              arcM,
            },
            line,
          ),
    backward:
      backwardId === null
        ? null
        : way(
            "backward",
            {
              id: backwardId,
              oppositeId: forwardId,
              from: junctions.to,
              to: junctions.from,
              length,
              shape: line.toReversed().map(toMm),
              arcM,
            },
            line.toReversed(),
          ),
  };
}

export function arrival(way: Carriageway): End {
  const point = at(way.line, -1);
  return { point, heading: unit(sub(point, at(way.line, -2))) };
}

export function departure(way: Carriageway): End {
  const point = at(way.line, 0);
  return { point, heading: unit(sub(at(way.line, 1), point)) };
}

export function lanePoint(way: Carriageway, end: End, lane: number): Vec {
  const median = way.segment.median ? MEDIAN_WIDTH_MM / 2 : 0;
  const offsetM = (median + (lane + 0.5) * LANE_WIDTH_MM) / 1000;
  return add(end.point, scale(rightOf(end.heading), offsetM));
}
