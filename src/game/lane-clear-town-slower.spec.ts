import { describe, expect, it } from "vitest";

import { SHIFTS_S, unwarnedHits } from "./testing-lane-forks";

describe("a lane change in the test town started while the arrow is not barred, 25 km/h under the limits", () => {
  it.each(SHIFTS_S)(
    "is never run into from behind with the traffic %i s later",
    (bySeconds) => {
      const { hits, tried } = unwarnedHits(bySeconds, 25);
      expect(tried).toBeGreaterThan(0);
      expect(hits).toEqual([]);
    },
    120_000,
  );
});
