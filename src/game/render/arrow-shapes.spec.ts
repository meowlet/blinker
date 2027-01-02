import { describe, expect, it } from "vitest";

import type { Turn } from "@/game/sim/level";

import {
  ARROW_HALF_LENGTH_M,
  ARROW_HALF_WIDTH_M,
  ARROW_STROKE_M,
  arrowFor,
  MERGE_ARROW,
  type ArrowShape,
} from "./arrow-shapes";
import { LANE_WIDTH_M } from "./geometry";

const TURNS: Turn[] = ["left", "straight", "right", "uturn"];
const SETS = Array.from({ length: 15 }, (_, n) =>
  TURNS.filter((_turn, bit) => ((n + 1) >> bit) & 1),
);

function reach(shape: ArrowShape): { across: number; along: number } {
  const inked = [
    ...shape.strokes.flat().map(([along, across]) => ({
      along: Math.abs(along),
      across: Math.abs(across) + ARROW_STROKE_M / 2,
    })),
    ...shape.heads.flat().map(([along, across]) => ({
      along: Math.abs(along),
      across: Math.abs(across),
    })),
  ];
  return {
    across: Math.max(...inked.map((point) => point.across)),
    along: Math.max(...inked.map((point) => point.along)),
  };
}

describe("lane arrows", () => {
  it("leaves at least 0.6 m to each side of the lane", () => {
    expect(LANE_WIDTH_M / 2 - ARROW_HALF_WIDTH_M).toBeGreaterThanOrEqual(0.6);
  });

  it.each(SETS)("fits %s inside its box", (...turns) => {
    const { across, along } = reach(arrowFor(new Set(turns)));
    expect(across).toBeLessThanOrEqual(ARROW_HALF_WIDTH_M + 1e-9);
    expect(along).toBeLessThanOrEqual(ARROW_HALF_LENGTH_M + 1e-9);
  });

  it("fits the merge arrow inside its box", () => {
    const { across, along } = reach(MERGE_ARROW);
    expect(across).toBeLessThanOrEqual(ARROW_HALF_WIDTH_M);
    expect(along).toBeLessThanOrEqual(ARROW_HALF_LENGTH_M);
  });

  it("draws one head per direction", () => {
    expect(arrowFor(new Set<Turn>(["straight"])).heads).toHaveLength(1);
    expect(arrowFor(new Set<Turn>(["left", "right"])).heads).toHaveLength(2);
    expect(
      arrowFor(new Set<Turn>(["left", "straight", "right"])).heads,
    ).toHaveLength(3);
  });

  it("points a left turn to the left and a right turn to the right", () => {
    const tip = (turn: Turn) => arrowFor(new Set([turn])).heads[0]?.[1]?.[1];
    expect(tip("left")).toBe(-ARROW_HALF_WIDTH_M);
    expect(tip("right")).toBe(ARROW_HALF_WIDTH_M);
  });
});
