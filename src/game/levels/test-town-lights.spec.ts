import { beforeAll, describe, expect, it } from "vitest";

import { LAWFUL } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { judged, lightsFrom, lightStarts, type Judged } from "./testing-lights";

const starts = lightStarts(loadLevel("test-town"));

describe("the light of the test town, started at every half second of its round, with traffic", () => {
  const kept: Judged[] = [];

  beforeAll(() => {
    for (const startS of starts) kept.push(judged(lightsFrom(startS), LAWFUL));
  }, 240_000);

  it("never fines a driver who keeps the rules", () => {
    expect(kept).toHaveLength(starts.length);
    expect(kept.filter((run) => run.status !== "delivered")).toEqual([]);
    expect(kept.filter((run) => run.codes.length > 0)).toEqual([]);
  });

  it("changes the time of a driver who keeps the rules by less than 8 seconds", () => {
    const lawful = kept.map((run) => run.ticks);
    expect(lawful).toHaveLength(starts.length);
    expect(Math.max(...lawful) - Math.min(...lawful)).toBeLessThan(seconds(8));
  });
});
