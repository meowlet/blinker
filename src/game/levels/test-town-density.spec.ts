import { beforeAll, describe, expect, it } from "vitest";

import { LAWFUL } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { LEGS, measure, type Density, type Leg } from "./testing-density";

const town = loadLevel("test-town");
const TARGET = {
  aheadShare: 0.4,
  aheadOn: ["highway", "bend", "major-w"] as Leg[],
  framedShare: 0.6,
  quietTicks: seconds(15),
};
const AHEAD_FLOOR: Record<Leg, number> = {
  depot: 0.55,
  avenue: 0.1,
  merge: 0,
  ring: 0,
  highway: 0,
  bend: 0,
  "major-w": 0,
  delivery: 0,
};
const FRAMED_FLOOR: Record<Leg, number> = {
  depot: 0.95,
  avenue: 0.95,
  merge: 0.95,
  ring: 0.95,
  highway: 0.95,
  bend: 0.8,
  "major-w": 0.95,
  delivery: 0.35,
};
const AHEAD_NOT_YET: Leg[] = ["highway", "bend", "major-w"];
const FRAMED_NOT_YET: Leg[] = ["delivery"];

describe("how much traffic a lawful run of the test town has around it", () => {
  let busy: Density;
  let empty: Density;
  const share = (leg: Leg, of: "aheadTicks" | "framedTicks") =>
    busy.legs[leg][of] / busy.legs[leg].ticks;

  beforeAll(() => {
    busy = measure(town, LAWFUL);
    empty = measure({ ...town, traffic: [] }, LAWFUL);
  }, 60_000);

  it("drives every leg on the way to a delivery without a penalty", () => {
    expect(busy.flight.end.status).toBe("delivered");
    expect(busy.flight.log).toEqual([]);
    expect(LEGS.filter((leg) => busy.legs[leg].ticks === 0)).toEqual([]);
  });

  it.each(LEGS)(
    "has a vehicle within 40 m ahead in the car's own lane on %s no less often than measured",
    (leg) => {
      expect(share(leg, "aheadTicks")).toBeGreaterThanOrEqual(AHEAD_FLOOR[leg]);
    },
  );

  it.each(TARGET.aheadOn.filter((leg) => !AHEAD_NOT_YET.includes(leg)))(
    "has a vehicle within 40 m ahead in the car's own lane on %s for 40% of the time",
    (leg) => {
      expect(share(leg, "aheadTicks")).toBeGreaterThanOrEqual(
        TARGET.aheadShare,
      );
    },
  );

  it.fails.each(AHEAD_NOT_YET)(
    "target not reached yet: a vehicle within 40 m ahead in the car's own lane on %s for 40% of the time",
    (leg) => {
      expect(share(leg, "aheadTicks")).toBeGreaterThanOrEqual(
        TARGET.aheadShare,
      );
    },
  );

  it.each(LEGS)(
    "has a vehicle in the picture on %s no less often than measured",
    (leg) => {
      expect(share(leg, "framedTicks")).toBeGreaterThanOrEqual(
        FRAMED_FLOOR[leg],
      );
    },
  );

  it.each(LEGS.filter((leg) => !FRAMED_NOT_YET.includes(leg)))(
    "has a vehicle in the picture on %s for 60% of the time",
    (leg) => {
      expect(share(leg, "framedTicks")).toBeGreaterThanOrEqual(
        TARGET.framedShare,
      );
    },
  );

  it.fails.each(FRAMED_NOT_YET)(
    "target not reached yet: a vehicle in the picture on %s for 60% of the time",
    (leg) => {
      expect(share(leg, "framedTicks")).toBeGreaterThanOrEqual(
        TARGET.framedShare,
      );
    },
  );

  it("is never quiet for longer than 15 seconds, a red or yellow light ahead counted as company", () => {
    expect(busy.longestQuietTicks).toBeGreaterThan(0);
    expect(busy.longestQuietTicks).toBeLessThan(TARGET.quietTicks);
    expect(busy.longestAloneTicks).toBeGreaterThanOrEqual(
      busy.longestQuietTicks,
    );
  });

  it("measures nothing ahead and nothing in the picture on empty roads", () => {
    expect(empty.flight.end.status).toBe("delivered");
    for (const leg of LEGS)
      expect(empty.legs[leg]).toMatchObject({
        aheadTicks: 0,
        nearTicks: 0,
        framedTicks: 0,
      });
    expect(empty.legs.highway.ticks).toBeGreaterThan(seconds(10));
  });
});
