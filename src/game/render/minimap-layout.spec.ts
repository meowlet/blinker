import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  crossroads,
  roundabout,
  straightRoad,
  teeJunction,
} from "@/game/levels/src/fixtures";
import { loadLevel } from "@/game/levels";
import type { Level } from "@/game/sim/level";

import {
  MINIMAP_MIN_SIDE,
  MINIMAP_PAD_PX,
  minimapEdgePx,
  minimapLayout,
  minimapSizePx,
  toMinimap,
  townBoundsM,
} from "./minimap-layout";

const LEVELS: [string, Level][] = [
  ["a crossroads", buildLevel(crossroads())],
  ["a roundabout", buildLevel(roundabout())],
  ["a tee junction", buildLevel(teeJunction())],
  ["one long road", buildLevel(straightRoad())],
  ["the test town", loadLevel("test-town")],
];

function shapesOf(level: Level): (readonly [number, number])[] {
  return [
    ...level.segments.flatMap((segment) => segment.shape),
    ...level.junctions.flatMap((j) => j.connectors.flatMap((c) => c.shape)),
  ];
}

describe("minimapLayout", () => {
  describe.each(LEVELS)("for %s", (_, level) => {
    it.each([160, 110])(
      "keeps every road inside a %i px plate, clear of its edge",
      (size) => {
        const layout = minimapLayout(level, size);
        expect(layout.width).toBeLessThanOrEqual(size);
        expect(layout.height).toBeLessThanOrEqual(size);
        expect(Math.max(layout.width, layout.height)).toBe(size);
        expect(Math.min(layout.width, layout.height)).toBeGreaterThanOrEqual(
          size * MINIMAP_MIN_SIDE,
        );
        for (const [x, y] of shapesOf(level)) {
          const [px, py] = toMinimap(layout, x / 1000, y / 1000);
          expect(px).toBeGreaterThanOrEqual(MINIMAP_PAD_PX - 0.51);
          expect(px).toBeLessThanOrEqual(layout.width - MINIMAP_PAD_PX + 0.51);
          expect(py).toBeGreaterThanOrEqual(MINIMAP_PAD_PX - 0.51);
          expect(py).toBeLessThanOrEqual(layout.height - MINIMAP_PAD_PX + 0.51);
        }
      },
    );

    it("fills the longer side and centres the town", () => {
      const layout = minimapLayout(level, 160);
      const { minX, maxX, minY, maxY } = townBoundsM(level);
      const [left, bottom] = toMinimap(layout, minX, minY);
      const [right, top] = toMinimap(layout, maxX, maxY);
      expect(Math.max(right - left, bottom - top)).toBeCloseTo(
        160 - 2 * MINIMAP_PAD_PX,
        6,
      );
      expect(left).toBeCloseTo(layout.width - right, 6);
      expect(top).toBeCloseTo(layout.height - bottom, 6);
    });
  });

  it("draws north up, east right, at one scale on both axes", () => {
    const layout = minimapLayout(buildLevel(crossroads()), 160);
    const [x0, y0] = toMinimap(layout, 0, 0);
    const [x1, y1] = toMinimap(layout, 100, 100);
    expect(x1 - x0).toBeCloseTo(100 * layout.scale, 9);
    expect(y0 - y1).toBeCloseTo(100 * layout.scale, 9);
    expect(layout.scale).toBeGreaterThan(0);
  });
});

describe("minimapSizePx", () => {
  it("is 160 px at 1280×800 and 110 px at 800×500, and stays between them", () => {
    expect(minimapSizePx(1280, 800)).toBe(160);
    expect(minimapSizePx(800, 500)).toBe(110);
    expect(minimapSizePx(2560, 1440)).toBe(160);
    expect(minimapSizePx(320, 240)).toBe(110);
    expect(minimapSizePx(1000, 650)).toBe(130);
    expect(minimapSizePx(650, 1000)).toBe(130);
  });
});

describe("minimapEdgePx", () => {
  it("matches the margins of the DOM plates", () => {
    expect(minimapEdgePx(1280, 800)).toEqual([1280 * 0.012, 800 * 0.016]);
    expect(minimapEdgePx(800, 500)).toEqual([10, 10]);
  });
});
