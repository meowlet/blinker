import type { Turn } from "@/game/sim/level";

import { LANE_WIDTH_M } from "./geometry";

export type ArrowPoint = readonly [ahead: number, right: number];
export type ArrowShape = {
  strokes: ArrowPoint[][];
  heads: ArrowPoint[][];
};

export const ARROW_CLEARANCE_M = 0.6;
export const ARROW_HALF_WIDTH_M = LANE_WIDTH_M / 2 - ARROW_CLEARANCE_M;
export const ARROW_HALF_LENGTH_M = 3;
export const ARROW_STROKE_M = 0.46;

const REACH = ARROW_HALF_WIDTH_M;
const HEAD_LENGTH = 1.9;
const HEAD_HALF = 0.75;
const BEND_STEPS = 6;
const MERGE_HALF_LENGTH_M = 2.6;
const MERGE_TURN = -0.22;

function bend(
  from: ArrowPoint,
  radius: number,
  side: 1 | -1,
  sweep: number,
): ArrowPoint[] {
  const points: ArrowPoint[] = [];
  for (let step = 0; step <= BEND_STEPS; step++) {
    const turn = (step / BEND_STEPS) * sweep;
    points.push([
      from[0] + Math.sin(turn) * radius,
      from[1] + side * (1 - Math.cos(turn)) * radius,
    ]);
  }
  return points;
}

function ahead(stem: number, half: number): ArrowShape {
  const base = half - HEAD_LENGTH;
  return {
    strokes: [
      [
        [-half, stem],
        [base + 0.1, stem],
      ],
    ],
    heads: [
      [
        [base, stem - HEAD_HALF],
        [half, stem],
        [base, stem + HEAD_HALF],
      ],
    ],
  };
}

function branch(stem: number, from: number, side: 1 | -1): ArrowShape {
  const radius = stem === 0 ? 0.45 : 0.6;
  const base = stem + side * radius;
  const at = from + radius;
  const half = 0.85;
  return {
    strokes: [
      [
        ...bend([from, stem], radius, side, Math.PI / 2),
        [at, base + side * 0.1],
      ],
    ],
    heads: [
      [
        [at - half, base],
        [at, side * REACH],
        [at + half, base],
      ],
    ],
  };
}

function back(stem: number, from: number): ArrowShape {
  const leg = -(REACH - 0.5);
  const radius = (stem - leg) / 2;
  const down = from - 0.5;
  return {
    strokes: [[...bend([from, stem], radius, -1, Math.PI), [down - 0.1, leg]]],
    heads: [
      [
        [down, leg - 0.5],
        [down - 1.7, leg],
        [down, leg + 0.5],
      ],
    ],
  };
}

function joined(parts: readonly ArrowShape[]): ArrowShape {
  return {
    strokes: parts.flatMap((part) => part.strokes),
    heads: parts.flatMap((part) => part.heads),
  };
}

export function arrowFor(turns: ReadonlySet<Turn>): ArrowShape {
  const straight = turns.has("straight");
  const right = turns.has("right");
  const left = turns.has("left");
  const uturn = !left && turns.has("uturn");
  const lean = straight ? 0.4 : 0.75;
  const stem = right === (left || uturn) ? 0 : right ? -lean : lean;
  const tail: ArrowPoint = [-ARROW_HALF_LENGTH_M, stem];
  const from = straight ? -0.9 : 1.3;
  const parts: ArrowShape[] = straight
    ? [ahead(stem, ARROW_HALF_LENGTH_M)]
    : [{ strokes: [[tail, [from, stem]]], heads: [] }];
  if (right) parts.push(branch(stem, from, 1));
  if (left) parts.push(branch(stem, from, -1));
  if (uturn) parts.push(back(stem, straight ? -0.4 : 1.2));
  return joined(parts);
}

function turned(shape: ArrowShape, angle: number): ArrowShape {
  const turn = ([along, across]: ArrowPoint): ArrowPoint => [
    along * Math.cos(angle) - across * Math.sin(angle),
    along * Math.sin(angle) + across * Math.cos(angle),
  ];
  return {
    strokes: shape.strokes.map((stroke) => stroke.map(turn)),
    heads: shape.heads.map((head) => head.map(turn)),
  };
}

export const MERGE_ARROW = turned(ahead(0, MERGE_HALF_LENGTH_M), MERGE_TURN);
