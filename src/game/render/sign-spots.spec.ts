import { describe, expect, it } from "vitest";

import { ASSETS } from "@/game/assets/asset-ids";
import { loadLevel } from "@/game/levels/index";

import { WORLD_PER_M } from "./palette";
import { edgePoint, lengthM, outerEdgeM } from "./road-shapes";
import { goalSpot, lightSpots, signAsset, signSpots } from "./sign-spots";

const town = loadLevel("test-town");

describe("signAsset", () => {
  it("names the speed limit file of that limit", () => {
    for (const kmh of [30, 40, 50, 60, 80]) {
      const id = signAsset({ kind: "limit", mkmh: kmh * 1000, x: 0, y: 0 });
      expect(id).toBe(`sign-p-127-${kmh}`);
      expect(id && ASSETS[id].file).toBe(`signs/p-127-${kmh}.svg`);
    }
  });

  it("has no asset for a limit nobody drew", () => {
    for (const kmh of [0, 20, 45, 70, 90, 120])
      expect(
        signAsset({ kind: "limit", mkmh: kmh * 1000, x: 0, y: 0 }),
      ).toBeNull();
  });

  it("maps the other signs to their official codes", () => {
    const at = { mkmh: 0, x: 0, y: 0 };
    expect(signAsset({ ...at, kind: "noEntry" })).toBe("sign-p-102");
    expect(signAsset({ ...at, kind: "giveWay" })).toBe("sign-w-208");
    expect(signAsset({ ...at, kind: "noStopping" })).toBe("sign-p-130");
  });
});

describe("signSpots", () => {
  const spots = signSpots(town);

  it("has an asset for every sign of the test town", () => {
    expect(spots.length).toBeGreaterThan(10);
    for (const spot of spots) expect(signAsset(spot)).not.toBeNull();
  });

  it("puts one limit sign at each limit of a street and none on a ring", () => {
    const limits = town.segments
      .filter((segment) => !segment.ring)
      .reduce((sum, segment) => sum + segment.limits.length, 0);
    expect(spots.filter(({ kind }) => kind === "limit")).toHaveLength(limits);
  });

  it("stands every sign off the carriageway", () => {
    for (const spot of spots) {
      let nearest = Infinity;
      for (const segment of town.segments)
        for (let at = 0; at <= lengthM(segment); at += 1) {
          const edge = edgePoint(segment, at, outerEdgeM(segment, at) / 2);
          const gap = Math.hypot(edge.x - spot.x, edge.y - spot.y);
          nearest = Math.min(nearest, gap / WORLD_PER_M);
        }
      expect(nearest).toBeGreaterThan(3.4);
    }
  });
});

describe("lightSpots", () => {
  it("stands one post at every lit approach", () => {
    const phases = town.junctions.reduce(
      (sum, junction) => sum + (junction.lights?.phases.length ?? 0),
      0,
    );
    expect(phases).toBeGreaterThan(0);
    expect(lightSpots(town)).toHaveLength(phases);
  });
});

describe("goalSpot", () => {
  it("stands the marker beside the delivery bay, off the road", () => {
    const goal = town.segments[town.goal.segmentId];
    const spot = goalSpot(town);
    if (!goal || !spot) throw new Error("no goal");
    let nearest = Infinity;
    for (let at = 0; at <= lengthM(goal); at += 0.5) {
      const edge = edgePoint(goal, at, outerEdgeM(goal, at));
      const gap = Math.hypot(edge.x - spot.x, edge.y - spot.y) / WORLD_PER_M;
      nearest = Math.min(nearest, gap);
    }
    expect(nearest).toBeGreaterThan(6);
    expect(nearest).toBeLessThan(8);
  });

  it("does not stand the marker on a sign or a light post", () => {
    const spot = goalSpot(town);
    if (!spot) throw new Error("no goal");
    for (const other of [...signSpots(town), ...lightSpots(town)])
      expect(
        Math.hypot(spot.x - other.x, spot.y - other.y) / WORLD_PER_M,
      ).toBeGreaterThanOrEqual(7);
  });
});
