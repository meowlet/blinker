import type { Graphics } from "pixi.js";

import type { Level, Segment, Turn } from "@/game/sim/level";

import { laneOffsetM, offsetRight, pointAt } from "./geometry";
import { COLOR } from "./palette";
import { laneEndM, lengthM, posToM, toWorld } from "./road-shapes";

type Outline = readonly (readonly [number, number])[];

const STEM: Outline = [
  [-3.2, -0.28],
  [0.2, -0.28],
  [0.2, 0.28],
  [-3.2, 0.28],
];
const AHEAD: Outline[] = [
  [
    [0.2, -0.28],
    [1.4, -0.28],
    [1.4, 0.28],
    [0.2, 0.28],
  ],
  [
    [1.4, -0.9],
    [3, 0],
    [1.4, 0.9],
  ],
];
const SIDE: Outline[] = [
  [
    [-0.25, 0],
    [0.25, 0],
    [0.25, 1],
    [-0.25, 1],
  ],
  [
    [-0.8, 0.9],
    [0.8, 0.9],
    [0, 2.05],
  ],
];
const BACK: Outline[] = [
  [
    [-0.1, 0],
    [0.2, 0],
    [0.2, 1.15],
    [-0.1, 1.15],
  ],
  [
    [-1.2, 0.85],
    [0.2, 0.85],
    [0.2, 1.15],
    [-1.2, 1.15],
  ],
  [
    [-1.2, 0.4],
    [-1.2, 1.6],
    [-2.2, 1],
  ],
];
const MERGE_TURN = -0.4;
const MERGE: Outline[] = [STEM, ...AHEAD].map((outline) =>
  outline.map(([ahead, right]) => [
    ahead * Math.cos(MERGE_TURN) - right * Math.sin(MERGE_TURN),
    ahead * Math.sin(MERGE_TURN) + right * Math.cos(MERGE_TURN),
  ]),
);

function mirrored(outline: Outline, side: 1 | -1): Outline {
  return outline.map(([ahead, right]) => [ahead, right * side]);
}

function outlinesOf(turns: ReadonlySet<Turn>): Outline[] {
  const outlines = [STEM];
  if (turns.has("straight")) outlines.push(...AHEAD);
  if (turns.has("right")) outlines.push(...SIDE.map((o) => mirrored(o, 1)));
  if (turns.has("left")) outlines.push(...SIDE.map((o) => mirrored(o, -1)));
  else if (turns.has("uturn"))
    outlines.push(...BACK.map((o) => mirrored(o, -1)));
  return outlines;
}

function stamp(
  target: Graphics,
  segment: Segment,
  lane: number,
  atM: number,
  outlines: readonly Outline[],
): void {
  const pose = pointAt(segment.shape, atM);
  const origin = offsetRight(pose, laneOffsetM(segment, lane));
  const ahead = { x: Math.cos(pose.heading), y: Math.sin(pose.heading) };
  for (const outline of outlines) {
    const flat: number[] = [];
    for (const [along, across] of outline) {
      const forward = along * AHEAD_SCALE;
      const right = across * ACROSS_SCALE;
      const point = toWorld({
        x: origin.x + ahead.x * forward + ahead.y * right,
        y: origin.y + ahead.y * forward - ahead.x * right,
      });
      flat.push(point.x, point.y);
    }
    target.poly(flat).fill(COLOR.line);
  }
}

const AHEAD_SCALE = 1.7;
const ACROSS_SCALE = 0.85;
const BEFORE_STOP_LINE_M = [12, 42];
const BEFORE_LANE_END_M = [10, 32, 54];

export function drawLaneArrows(level: Level, target: Graphics): void {
  for (const segment of level.segments) {
    if (segment.ring) continue;
    const end = lengthM(segment);
    for (const { lane, at } of segment.laneEnds)
      for (const before of BEFORE_LANE_END_M)
        if (posToM(segment, at) - before > 0)
          stamp(target, segment, lane, posToM(segment, at) - before, MERGE);
    if (segment.lanes < 2) continue;
    const junction = level.junctions[segment.to];
    if (!junction) continue;
    for (let lane = 0; lane < segment.lanes; lane++) {
      if (laneEndM(segment, lane) < end) continue;
      const turns = new Set(
        junction.connectors
          .filter(
            (c) => c.from === segment.id && c.fromLane === lane && c.legal,
          )
          .map((c) => c.turn),
      );
      if (turns.size === 0) continue;
      for (const before of BEFORE_STOP_LINE_M)
        if (end - before > 0)
          stamp(target, segment, lane, end - before, outlinesOf(turns));
    }
  }
}
