import { beforeAll, describe, expect, it } from "vitest";

import { LAWFUL, PASSING, type Habits } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { laneRun, type LaneRun } from "./testing-lanes-town";
import { shiftedBy } from "./testing-meetings";

const town = loadLevel("test-town");
const SITS_LEFT: Habits = { ...LAWFUL, keepsLeftUntilM: 60 };
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);
const LONG = seconds(5);

type Trio = { by: number; model: LaneRun; passing: LaneRun; left: LaneRun };

function trioOf(level: typeof town, by: number): Trio {
  return {
    by,
    model: laneRun(level, LAWFUL),
    passing: laneRun(level, PASSING),
    left: laneRun(level, SITS_LEFT),
  };
}

const meanTicks = (runs: LaneRun[]) =>
  runs.reduce((sum, { flight }) => sum + flight.end.tick, 0) / runs.length;

describe("the lanes a run of the test town drives in, with its traffic up to 10 seconds early or late", () => {
  const trios: Trio[] = [];

  beforeAll(() => {
    for (const by of SHIFTS)
      trios.push(trioOf(shiftedBy(town, seconds(by)), by));
  }, 300_000);

  it("is delivered without a penalty by the model pilot, the pilot that passes and the pilot that sits left", () => {
    expect(trios).toHaveLength(SHIFTS.length);
    expect(
      trios.flatMap(({ by, model, passing, left }) =>
        [model, passing, left]
          .filter(
            ({ flight }) =>
              flight.end.status !== "delivered" || flight.log.length > 0,
          )
          .map(({ flight }) => ({ by, log: flight.log })),
      ),
    ).toEqual([]);
  });

  it("is driven by the pilot that sits left no more than 1 s slower than by the model pilot", () => {
    expect(
      trios
        .filter(
          ({ model, left }) =>
            left.flight.end.tick > model.flight.end.tick + seconds(1),
        )
        .map(({ by }) => by),
    ).toEqual([]);
  });

  it("changes lane 5 times on a lawful run", () => {
    expect(trios.map(({ model }) => model.changes)).toEqual(
      SHIFTS.map(() => 5),
    );
  });

  it("sits left with the right lane free for 5 s or more on the highway in 12 or more of the 21 runs", () => {
    const sat = trios.filter(({ model }) =>
      model.leftWhileRightFree.some(
        ({ leg, ticks }) => leg === "highway" && ticks >= LONG,
      ),
    );
    expect(sat.length).toBeGreaterThanOrEqual(12);
  });

  it("gains nothing by sitting left over the model pilot that passes, on average over the 21 runs", () => {
    const left = meanTicks(trios.map((trio) => trio.left));
    const passing = meanTicks(trios.map((trio) => trio.passing));
    expect(left).toBeGreaterThanOrEqual(passing - seconds(1));
  });

  it("brings the three pilots to the goal within 1 s of each other on empty roads", () => {
    const { model, passing, left } = trioOf({ ...town, traffic: [] }, 0);
    const ticks = [model, passing, left].map(({ flight }) => flight.end.tick);
    expect(model.flight.end.status).toBe("delivered");
    expect(Math.max(...ticks) - Math.min(...ticks)).toBeLessThanOrEqual(
      seconds(1),
    );
    expect(model.leftShare.highway).toBeGreaterThan(0);
  });
});
