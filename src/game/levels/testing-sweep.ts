import { describe, expect, it } from "vitest";

import { loadLevel } from "./index";
import { sweepOf } from "./testing-town";

const BATCH = 5;
const BATCHES = 5;

export function describeSweep(first: number): void {
  const town = loadLevel("test-town");
  const last = first + BATCHES * BATCH - 1;
  describe(`lawful runs ${first} to ${last} of the test town with a late start, a slower pace and early braking, every second one passing`, () => {
    it.each(Array.from({ length: BATCHES }, (_, batch) => batch))(
      "are delivered without a crash or a penalty, batch %i",
      (batch) => {
        const seeds = Array.from(
          { length: BATCH },
          (_, k) => first + batch * BATCH + k,
        );
        expect(sweepOf(town, seeds)).toEqual([]);
      },
      30_000,
    );
  });
}
