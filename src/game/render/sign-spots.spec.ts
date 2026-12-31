import { describe, expect, it } from "vitest";

import { ASSETS } from "@/game/assets/asset-ids";
import { loadLevel } from "@/game/levels/index";
import { segmentOf } from "@/game/sim/level";

import { LANE_WIDTH_M } from "./geometry";
import { WORLD_PER_M } from "./palette";
import { edgePoint, lengthM, outerEdgeM, ribbon } from "./road-shapes";
import { roadSurfaces, surfaceGapM } from "./road-surfaces";
import {
  goalSpot,
  lightSpots,
  otherLineShare,
  OWN_LINE_SHARE,
  ownRoadGapsM,
  POST_CLEAR_M,
  signAsset,
  signSpots,
  stopLineGapM,
} from "./sign-spots";

const town = loadLevel("test-town");

describe("signAsset", () => {
  it("names the speed limit file of that limit", () => {
    for (const kmh of [30, 40, 50, 60, 80]) {
      const id = signAsset({ kind: "limit", mkmh: kmh * 1000 });
      expect(id).toBe(`sign-p-127-${kmh}`);
      expect(id && ASSETS[id].file).toBe(`signs/p-127-${kmh}.svg`);
    }
  });

  it("has no asset for a limit nobody drew", () => {
    for (const kmh of [0, 20, 45, 70, 90, 120])
      expect(signAsset({ kind: "limit", mkmh: kmh * 1000 })).toBeNull();
  });

  it("maps the other signs to their official codes", () => {
    const at = { mkmh: 0 };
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

describe("signSpots in a wedge between roads", () => {
  const spots = signSpots(town);
  const { streets, rest } = roadSurfaces(town);

  it("keeps every sign clear of every road surface", () => {
    for (const spot of spots)
      expect(
        surfaceGapM(spot, [...streets.flat(), ...rest]),
      ).toBeGreaterThanOrEqual(POST_CLEAR_M);
  });

  it("stands every sign nearer its own road than any other", () => {
    for (const spot of spots) {
      const { own, other } = ownRoadGapsM(
        town,
        segmentOf(town, spot.segmentId),
        spot,
      );
      expect(own).toBeLessThan(other);
    }
  });

  it("stands a sign beyond the kerb lane where cars park", () => {
    const parked = spots.filter(({ kind }) => kind === "noStopping");
    expect(parked.length).toBeGreaterThan(0);
    for (const spot of parked) {
      const segment = segmentOf(town, spot.segmentId);
      const lanes = ribbon(segment, 0, lengthM(segment), 0, (at) =>
        outerEdgeM(segment, at),
      );
      expect(surfaceGapM(spot, [lanes])).toBeCloseTo(LANE_WIDTH_M + 3.4, 1);
    }
  });

  it("stands a sign at the kerb where nobody parks", () => {
    const open = spots.filter(({ kind, segmentId }) => {
      const { kerb } = segmentOf(town, segmentId);
      return kind === "limit" && kerb.length === 0;
    });
    expect(open.length).toBeGreaterThan(5);
    for (const spot of open)
      expect(
        ownRoadGapsM(town, segmentOf(town, spot.segmentId), spot).own,
      ).toBeCloseTo(3.4, 1);
  });
});

describe("lightSpots", () => {
  const posts = lightSpots(town);
  const { streets, rest } = roadSurfaces(town);

  it("stands one post at every lit approach", () => {
    const phases = town.junctions.reduce(
      (sum, junction) => sum + (junction.lights?.phases.length ?? 0),
      0,
    );
    expect(phases).toBeGreaterThan(0);
    expect(posts).toHaveLength(phases);
  });

  it("has a junction where five lit roads meet", () => {
    expect(
      town.junctions.some((j) => (j.lights?.phases.length ?? 0) >= 5),
    ).toBe(true);
  });

  it("keeps every post clear of every road surface", () => {
    for (const post of posts)
      expect(
        surfaceGapM(post, [...streets.flat(), ...rest]),
      ).toBeGreaterThanOrEqual(POST_CLEAR_M);
  });

  it("stands every post clearly nearest its own stop line", () => {
    const shares = posts.map((post) =>
      otherLineShare(town, segmentOf(town, post.segmentId), post),
    );
    for (const share of shares) expect(share).toBeLessThanOrEqual(0.66);
    expect(
      shares.filter((share) => share > OWN_LINE_SHARE).length,
    ).toBeLessThanOrEqual(1);
  });

  it("keeps a post within a few car lengths of its stop line", () => {
    for (const post of posts)
      expect(stopLineGapM(segmentOf(town, post.segmentId), post)).toBeLessThan(
        9,
      );
  });

  it("measures the gap to a stop line across the lanes", () => {
    const segment = segmentOf(town, posts[0]?.segmentId ?? 0);
    const end = lengthM(segment);
    const half = outerEdgeM(segment, end) / 2;
    expect(stopLineGapM(segment, edgePoint(segment, end, half))).toBeCloseTo(0);
    expect(
      stopLineGapM(segment, edgePoint(segment, end - 4, half)),
    ).toBeCloseTo(4);
    expect(
      stopLineGapM(segment, edgePoint(segment, end, 2 * half + 3)),
    ).toBeCloseTo(3);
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
