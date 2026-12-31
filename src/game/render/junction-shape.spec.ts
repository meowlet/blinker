import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";

import { junctionShape, junctionTrims } from "./junction-shape";
import { toWorld } from "./road-shapes";

const town = loadLevel("test-town");

function inside(flat: readonly number[], x: number, y: number): boolean {
  let hit = false;
  for (let n = 0, last = flat.length - 2; n < flat.length; last = n, n += 2) {
    const ax = flat[n] ?? 0;
    const ay = flat[n + 1] ?? 0;
    const bx = flat[last] ?? 0;
    const by = flat[last + 1] ?? 0;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      hit = !hit;
  }
  return hit;
}

function armsAt(junctionId: number): number {
  return new Set(
    town.segments
      .filter((s) => s.from === junctionId || s.to === junctionId)
      .map((s) => Math.min(s.id, s.oppositeId ?? s.id)),
  ).size;
}

describe("junctionShape", () => {
  it("gives every junction a surface", () => {
    for (const junction of town.junctions)
      expect(
        junctionShape(town, junction.id).outline.length,
      ).toBeGreaterThanOrEqual(6);
  });

  it("keeps every path through a junction on its surface", () => {
    for (const junction of town.junctions) {
      const { outline } = junctionShape(town, junction.id);
      for (const connector of junction.connectors)
        for (const [x, y] of connector.shape.slice(2, -2)) {
          const point = toWorld({ x: x / 1000, y: y / 1000 });
          expect(
            inside(outline, point.x, point.y),
            `junction ${junction.id} connector ${connector.id}`,
          ).toBe(true);
        }
    }
  });

  it("rounds the corners between arms with more points than corners", () => {
    const cross = town.junctions.find(
      (junction) => !junction.roundabout && armsAt(junction.id) === 4,
    );
    if (!cross) throw new Error("the level has no four-way junction");
    expect(junctionShape(town, cross.id).outline.length / 2).toBeGreaterThan(
      8 + 4 * 6,
    );
  });

  it("draws a round bulb past the mouth of a dead end", () => {
    const end = town.junctions.find((junction) => armsAt(junction.id) === 1);
    if (!end) throw new Error("the level has no dead end");
    expect(junctionShape(town, end.id).outline.length / 2).toBeGreaterThan(12);
    expect(junctionShape(town, end.id).trims.size).toBe(0);
  });

  it("trims only edges of arms whose kerbs cross outside the junction", () => {
    const trims = junctionTrims(town);
    for (const trim of trims.values()) {
      expect(trim).toBeGreaterThan(0);
      expect(trim).toBeLessThan(10);
    }
    const square = town.junctions.find(
      (junction) => !junction.roundabout && armsAt(junction.id) === 4,
    );
    expect(junctionShape(town, square?.id ?? 0).trims.size).toBe(0);
  });
});
