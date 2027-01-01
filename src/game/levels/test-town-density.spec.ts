import { beforeAll, describe, expect, it } from "vitest";

import { LAWFUL } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { LEGS, measure, type Density, type Leg } from "./testing-density";
import { shiftedBy } from "./testing-meetings";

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
  highway: 0.85,
  bend: 0.9,
  "major-w": 0.95,
  delivery: 0.5,
};
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);
const AHEAD_NOT_YET: Leg[] = ["highway", "bend", "major-w"];
const FRAMED_NOT_YET: Leg[] = ["delivery"];

describe("how much traffic a lawful run of the test town has around it", () => {
  let busy: Density;
  let empty: Density;
  const shifted: Density[] = [];
  const share = (leg: Leg, of: "aheadTicks" | "framedTicks") =>
    busy.legs[leg][of] / busy.legs[leg].ticks;
  const meanShare = (leg: Leg, of: "aheadTicks" | "framedTicks") =>
    shifted.reduce(
      (sum, run) => sum + run.legs[leg][of] / run.legs[leg].ticks,
      0,
    ) / shifted.length;

  beforeAll(() => {
    for (const by of SHIFTS)
      shifted.push(measure(shiftedBy(town, seconds(by)), LAWFUL));
    busy = measure(town, LAWFUL);
    empty = measure({ ...town, traffic: [] }, LAWFUL);
  }, 240_000);

  it("is measured over 21 runs with the traffic up to 10 seconds early or late, all delivered without a penalty", () => {
    expect(shifted).toHaveLength(SHIFTS.length);
    expect(
      shifted.filter(
        ({ flight }) => flight.end.status !== "delivered" || flight.log.length,
      ),
    ).toEqual([]);
    expect(shifted[10]?.flight.end.tick).toBe(busy.flight.end.tick);
  });

  it("drives every leg on the way to a delivery without a penalty", () => {
    expect(busy.flight.end.status).toBe("delivered");
    expect(busy.flight.log).toEqual([]);
    expect(LEGS.filter((leg) => busy.legs[leg].ticks === 0)).toEqual([]);
  });

  it.each(LEGS)(
    "has a vehicle within 40 m ahead in the car's own lane on %s no less often than measured, on average over the 21 runs",
    (leg) => {
      expect(meanShare(leg, "aheadTicks")).toBeGreaterThanOrEqual(
        AHEAD_FLOOR[leg],
      );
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
    "has a vehicle in the picture on %s no less often than measured, on average over the 21 runs",
    (leg) => {
      expect(meanShare(leg, "framedTicks")).toBeGreaterThanOrEqual(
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
