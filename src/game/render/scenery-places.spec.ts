import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels/index";

import { LANE_WIDTH_M } from "./geometry";
import { junctionShape } from "./junction-shape";
import { kerbBands } from "./kerb-bands";
import { WORLD_PER_M } from "./palette";
import { edgePoint, lengthM, outerEdgeM, posToM } from "./road-shapes";
import {
  distanceToSurface,
  SCENERY_MARGIN_M,
  sceneryPlaces,
  seeded,
  SIGN_CLEAR_M,
} from "./scenery-places";
import { goalSpot, lightSpots, signSpots } from "./sign-spots";

const town = loadLevel("test-town");
const places = sceneryPlaces(town);
const SAMPLE_M = 0.5;
const SLACK_M = 0.4;

function roadSamples(): { x: number; y: number }[] {
  const samples: { x: number; y: number }[] = [];
  for (const segment of town.segments) {
    const end = lengthM(segment);
    const bands = kerbBands(segment);
    for (let at = 0; at <= end; at += SAMPLE_M) {
      const kerb = bands.some(({ marks }) => marks[0] <= at && at <= marks[3]);
      const pos = (at / end) * segment.length;
      const goal =
        segment.id === town.goal.segmentId &&
        town.goal.from <= pos &&
        pos <= town.goal.to;
      const width = outerEdgeM(segment, at) + (kerb || goal ? LANE_WIDTH_M : 0);
      for (let across = 0; across <= width; across += SAMPLE_M)
        samples.push(edgePoint(segment, at, across));
      samples.push(edgePoint(segment, at, width));
    }
  }
  for (const junction of town.junctions) {
    const { outline } = junctionShape(town, junction.id);
    for (let n = 0; n + 1 < outline.length; n += 2)
      samples.push({ x: outline[n] ?? 0, y: outline[n + 1] ?? 0 });
  }
  return samples;
}

function gapM(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y) / WORLD_PER_M;
}

describe("seeded", () => {
  it("repeats for the same text and differs for another", () => {
    const one = seeded("test-town");
    const two = seeded("test-town");
    const other = seeded("another-town");
    const first = [one(), one(), one()];
    expect([two(), two(), two()]).toEqual(first);
    expect([other(), other(), other()]).not.toEqual(first);
    for (const value of first) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("distanceToSurface", () => {
  const square = [0, 0, 10, 0, 10, 10, 0, 10];

  it("is zero inside and the gap to the nearest edge outside", () => {
    expect(distanceToSurface({ x: 5, y: 5 }, square)).toBe(0);
    expect(distanceToSurface({ x: 13, y: 5 }, square)).toBeCloseTo(3);
    expect(distanceToSurface({ x: 13, y: 14 }, square)).toBeCloseTo(5);
  });
});

describe("sceneryPlaces", () => {
  it("places the same scenery every time", () => {
    expect(sceneryPlaces(town)).toEqual(places);
  });

  it("keeps the town sparse but not bare", () => {
    const roadKm =
      town.segments.reduce((sum, segment) => sum + lengthM(segment), 0) / 1000;
    const trees = places.filter(({ id }) => id.startsWith("tree"));
    const buildings = places.filter(({ id }) => id.startsWith("building"));
    expect(trees.length / roadKm).toBeGreaterThan(5);
    expect(trees.length / roadKm).toBeLessThan(30);
    expect(buildings.length / roadKm).toBeGreaterThan(1);
    expect(buildings.length / roadKm).toBeLessThan(9);
    expect(new Set(places.map(({ id }) => id)).size).toBe(5);
  });

  it("keeps every footprint a margin clear of every road surface", () => {
    const samples = roadSamples();
    expect(samples.length).toBeGreaterThan(10_000);
    for (const place of places) {
      let nearest = Infinity;
      for (const sample of samples)
        nearest = Math.min(nearest, gapM(place, sample));
      expect(nearest).toBeGreaterThanOrEqual(
        place.radiusM + SCENERY_MARGIN_M - SLACK_M,
      );
    }
  });

  it("keeps clear of signs, light posts and the goal marker", () => {
    const goal = goalSpot(town);
    const posts = [...signSpots(town), ...lightSpots(town)];
    if (goal) posts.push({ ...goal, kind: "limit", mkmh: 0 });
    expect(posts.length).toBeGreaterThan(10);
    for (const place of places)
      for (const post of posts)
        expect(gapM(place, post)).toBeGreaterThanOrEqual(
          place.radiusM + SIGN_CLEAR_M - 0.001,
        );
  });

  it("keeps the goal zone and the crossings open", () => {
    const goal = town.segments[town.goal.segmentId];
    if (!goal) throw new Error("no goal segment");
    const atM = posToM(goal, (town.goal.from + town.goal.to) / 2);
    const zone = edgePoint(goal, atM, outerEdgeM(goal, atM) + LANE_WIDTH_M / 2);
    for (const place of places)
      expect(gapM(place, zone)).toBeGreaterThan(place.radiusM + 2);
    for (const crossing of town.crossings) {
      const segment = town.segments[crossing.segmentId];
      if (!segment) continue;
      const at = posToM(segment, (crossing.from + crossing.to) / 2);
      const kerb = edgePoint(segment, at, outerEdgeM(segment, at));
      for (const place of places)
        expect(gapM(place, kerb)).toBeGreaterThan(place.radiusM + 1.5);
    }
  });

  it("never lets two pieces of scenery touch", () => {
    places.forEach((one, n) => {
      for (const two of places.slice(n + 1))
        expect(gapM(one, two)).toBeGreaterThan(one.radiusM + two.radiusM);
    });
  });
});
