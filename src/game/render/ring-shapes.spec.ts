import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";

import { shapeLengthM } from "./geometry";
import {
  alongShape,
  islandOutline,
  ringDividers,
  ringInnerLanes,
  ringLoops,
} from "./ring-shapes";

const town = loadLevel("test-town");
const ring = town.segments.filter((segment) => segment.ring);

describe("ring shapes", () => {
  it("chains the ring segments of a roundabout into one loop", () => {
    const loops = ringLoops(town);
    expect(loops).toHaveLength(1);
    expect(
      loops[0]?.map((segment) => segment.id).sort((a, b) => a - b),
    ).toEqual(ring.map((segment) => segment.id));
    loops[0]?.forEach((segment, n, loop) =>
      expect(loop[(n + 1) % loop.length]?.from).toBe(segment.to),
    );
  });

  it("outlines the island with every inner-edge point of the ring", () => {
    const [loop] = ringLoops(town);
    expect(islandOutline(loop ?? [])).toHaveLength(
      ring.reduce((sum, segment) => sum + segment.shape.length, 0),
    );
  });

  it("carries the lane divider and the inner edge across each ring node", () => {
    for (const junction of town.junctions.filter((j) => j.roundabout)) {
      const lanes = ringInnerLanes(town, junction);
      expect(lanes).toHaveLength(1);
      const wide = ring.some((segment) => segment.lanes > 1);
      expect(ringDividers(town, junction)).toHaveLength(wide ? 1 : 0);
    }
  });

  it("has none away from a roundabout", () => {
    const plain = town.junctions.find((junction) => !junction.roundabout);
    if (!plain) throw new Error("the level has no plain junction");
    expect(ringDividers(town, plain)).toEqual([]);
    expect(ringInnerLanes(town, plain)).toEqual([]);
  });

  it("samples a shape between two distances", () => {
    const shape = [
      [0, 0],
      [10_000, 0],
    ] as const;
    const points = alongShape(shape, 2, 4);
    expect(points[0]?.x).toBeCloseTo(2);
    expect(points.at(-1)?.x).toBeCloseTo(4);
    expect(alongShape(shape, 8, 50).at(-1)?.x).toBeCloseTo(shapeLengthM(shape));
  });
});
