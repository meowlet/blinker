import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { segmentOf } from "@/game/sim/level";

import { ARROW_HALF_LENGTH_M } from "./arrow-shapes";
import { arrowPlaces, BEFORE_JUNCTION_M } from "./lane-arrows";
import { lengthM, posToM } from "./road-shapes";

const town = loadLevel("test-town");
const places = arrowPlaces(town);

describe("arrowPlaces", () => {
  it("puts an arrow in each lane of a multi-lane approach", () => {
    const avenue = places.filter((place) => place.segmentId === 4);
    expect(avenue.map((place) => place.lane).sort((a, b) => a - b)).toEqual([
      0, 0, 1, 1,
    ]);
  });

  it("keeps every arrow off the stop line and the junction mouths", () => {
    for (const place of places) {
      const end = lengthM(segmentOf(town, place.segmentId));
      expect(place.atM - ARROW_HALF_LENGTH_M).toBeGreaterThanOrEqual(2);
      expect(place.atM + ARROW_HALF_LENGTH_M).toBeLessThanOrEqual(end - 2);
    }
  });

  it("sets the nearest arrow back the same distance everywhere", () => {
    const nearest = new Map<string, number>();
    for (const place of places) {
      if (place.turns === "merge") continue;
      const key = `${place.segmentId}/${place.lane}`;
      const gap = lengthM(segmentOf(town, place.segmentId)) - place.atM;
      nearest.set(key, Math.min(nearest.get(key) ?? Infinity, gap));
    }
    expect(nearest.size).toBeGreaterThan(0);
    for (const gap of nearest.values())
      expect(gap).toBeCloseTo(BEFORE_JUNCTION_M[0] ?? 0);
  });

  it("never overlaps two arrows in one lane", () => {
    for (const a of places)
      for (const b of places)
        if (a !== b && a.segmentId === b.segmentId && a.lane === b.lane)
          expect(Math.abs(a.atM - b.atM)).toBeGreaterThan(
            ARROW_HALF_LENGTH_M * 2,
          );
  });

  it("leaves a crossing clear", () => {
    const crossing = town.crossings[0];
    if (!crossing) throw new Error("the level has no crossing");
    const segment = segmentOf(town, crossing.segmentId);
    const wide = { ...segment, lanes: 2 };
    const at = lengthM(segment) - (BEFORE_JUNCTION_M[0] ?? 0);
    const level = {
      ...town,
      segments: town.segments.map((s) => (s.id === wide.id ? wide : s)),
      crossings: [
        {
          ...crossing,
          from: (at - 1) * (segment.length / lengthM(segment)),
          to: (at + 1) * (segment.length / lengthM(segment)),
        },
      ],
    };
    const near = arrowPlaces(level).filter(
      (place) =>
        place.segmentId === wide.id &&
        Math.abs(place.atM - posToM(wide, level.crossings[0]?.from ?? 0)) < 5,
    );
    expect(near).toEqual([]);
    expect(
      arrowPlaces(level).some((place) => place.segmentId === wide.id),
    ).toBe(true);
  });
});
