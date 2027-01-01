import { describe, expect, it } from "vitest";

import { loadLevel } from "./index";
import { sweepOf } from "./testing-town";

const town = loadLevel("test-town");
const FIRST = 100;
const BATCHES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

describe("lawful runs 100 to 149 of the test town with a late start, a slower pace and early braking", () => {
  it.each(BATCHES)(
    "are delivered without a crash or a penalty, batch %i",
    (batch) => {
      const seeds = [0, 1, 2, 3, 4].map((k) => FIRST + batch * 5 + k);
      expect(sweepOf(town, seeds)).toEqual([]);
    },
    30_000,
  );
});
