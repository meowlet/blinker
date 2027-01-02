import type { Junction, Segment } from "@/game/sim/level";
import { kmh } from "@/game/sim/units";

import { LANE_WIDTH_MM } from "../layout";
import { arcPoints } from "./arc";
import { at, cross, dot, lengthOf, toMm, type Vec } from "./geometry";
import {
  connect,
  finish,
  lanesOf,
  waysById,
  type Branch,
  type Draft,
} from "./junctions";
import type { Carriageway } from "./roads";
import {
  RING_HALF_GAP_M,
  RING_LANES,
  RING_RADIUS_M,
  RING_SAFE_KMH,
  type NodeSource,
} from "./source";

const RING_WIDTH_M = (RING_LANES * LANE_WIDTH_MM) / 1000;
const FULL_TURN = 2 * Math.PI;

export function ringOuterM(node: NodeSource): number {
  return (node.radiusM ?? RING_RADIUS_M) + RING_WIDTH_M;
}

export function ringOrder<T extends { outward: Vec }>(branches: T[]): T[] {
  const first = branches[0];
  if (!first) return [];
  const turned = (branch: T): number => {
    const angle = Math.atan2(
      cross(first.outward, branch.outward),
      dot(first.outward, branch.outward),
    );
    return angle < 0 ? angle + FULL_TURN : angle;
  };
  return branches.toSorted((a, b) => turned(a) - turned(b));
}

function ringSegments(
  node: NodeSource,
  branches: Branch[],
  firstJunctionId: number,
  firstSegmentId: number,
): Carriageway[] {
  const radius = node.radiusM ?? RING_RADIUS_M;
  const centre = { x: node.at[0], y: node.at[1] };
  const gap = RING_HALF_GAP_M / (radius + RING_WIDTH_M / 2);
  const angles = branches.map((b) => Math.atan2(b.outward.y, b.outward.x));
  const limit = Math.min(
    kmh(RING_SAFE_KMH),
    ...waysById(branches.flatMap((b) => [b.arrival, b.departure])).map(
      (way) => at(way.segment.limits, 0).mkmh,
    ),
  );
  return branches.map((_, index) => {
    const next = (index + 1) % branches.length;
    let span = at(angles, next) - at(angles, index);
    while (span <= 0) span += FULL_TURN;
    if (span <= 2 * gap)
      throw new Error(
        `node ${node.id}: two roads meet the ring too close together`,
      );
    const line = arcPoints(
      centre,
      radius,
      at(angles, index) + gap,
      span - 2 * gap,
    );
    const shape = line.map(toMm);
    const length = lengthOf(shape);
    const segment: Segment = {
      id: firstSegmentId + index,
      length,
      lanes: RING_LANES,
      from: firstJunctionId + index,
      to: firstJunctionId + next,
      oppositeId: null,
      median: false,
      noEntry: false,
      ring: true,
      limits: [{ from: 0, mkmh: limit }],
      solid: [],
      laneEnds: [],
      curves: [{ from: 0, to: length, safeMkmh: kmh(RING_SAFE_KMH) }],
      kerb: [],
      shape,
    };
    return { segment, line, roadId: null, arrows: null };
  });
}

function slow(draft: Draft): Draft {
  return {
    ...draft,
    connector: { ...draft.connector, safeMkmh: kmh(RING_SAFE_KMH) },
  };
}

export function buildRoundabout(
  node: NodeSource,
  branches: Branch[],
  firstJunctionId: number,
  firstSegmentId: number,
): { segments: Segment[]; junctions: Junction[] } {
  const arcs = ringSegments(node, branches, firstJunctionId, firstSegmentId);
  const junctions = branches.map((branch, index): Junction => {
    const [previous, next] = [at(arcs, index - 1), at(arcs, index)];
    const approach = branch.arrival;
    const arriving = approach
      ? lanesOf(approach).filter((lane) =>
          approach.segment.laneEnds.every((end) => end.lane !== lane),
        )
      : [];
    const entries = approach
      ? arriving.map((lane, nth) =>
          slow(
            connect(approach, lane, next, {
              turn: "straight",
              toLane: Math.max(0, RING_LANES - (arriving.length - nth)),
            }),
          ),
        )
      : [];
    const staying = lanesOf(previous).map((lane) =>
      slow(connect(previous, lane, next, { turn: "straight", toLane: lane })),
    );
    const out = branch.departure;
    const leavingFrom = !out
      ? []
      : out.segment.lanes >= RING_LANES
        ? lanesOf(previous).toReversed()
        : [RING_LANES - 1];
    const leaving = out
      ? leavingFrom.map((lane) =>
          slow(
            connect(previous, lane, out, {
              turn: "right",
              toLane: out.segment.lanes - (RING_LANES - lane),
            }),
          ),
        )
      : [];
    const crossesOuter = (self: Draft, other: Draft): boolean =>
      leaving.includes(self) &&
      staying.includes(other) &&
      other.connector.fromLane > self.connector.fromLane;
    const ringExits = [next, ...(branch.departure ? [branch.departure] : [])];
    return {
      id: firstJunctionId + index,
      roundabout: true,
      connectors: finish(
        [...entries, ...staying, ...leaving],
        (self, other, conflicting) =>
          (entries.includes(self) && staying.includes(other)) ||
          (conflicting && crossesOuter(self, other)),
      ),
      exits: [
        ...(approach
          ? [{ from: approach.segment.id, to: [next.segment.id], straight: 0 }]
          : []),
        {
          from: previous.segment.id,
          to: ringExits.map((way) => way.segment.id),
          straight: 0,
        },
      ],
      lights: null,
    };
  });
  return { segments: arcs.map((arc) => arc.segment), junctions };
}
