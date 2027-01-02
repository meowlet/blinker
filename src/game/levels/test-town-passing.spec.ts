import { beforeAll, describe, expect, it } from "vitest";

import { LAWFUL, pilot } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { shiftedBy } from "./testing-meetings";
import { passingRun, type PassingRun } from "./testing-passing";

const town = loadLevel("test-town");
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);
const FORCED_TARGET = 3;

type Pair = { by: number; followed: number; run: PassingRun };

describe("the test town driven by the pilot that passes slower vehicles", () => {
  const pairs: Pair[] = [];

  beforeAll(() => {
    for (const by of SHIFTS) {
      const level = shiftedBy(town, seconds(by));
      const followed = fly(level, (state) => pilot(level, state, LAWFUL));
      pairs.push({ by, followed: followed.end.tick, run: passingRun(level) });
    }
  }, 240_000);

  it("is delivered without a penalty, with the traffic up to 10 seconds early or late", () => {
    expect(pairs).toHaveLength(SHIFTS.length);
    expect(
      pairs.filter(
        ({ run: { flight } }) =>
          flight.end.status !== "delivered" || flight.log.length > 0,
      ),
    ).toEqual([]);
  });

  it("never starts a lane change while the lane arrow to that side warns", () => {
    expect(pairs.flatMap(({ run }) => run.moves).length).toBeGreaterThan(
      2 * SHIFTS.length,
    );
    expect(
      pairs.flatMap(({ by, run }) =>
        run.movesWarned.map((move) => ({ by, ...move })),
      ),
    ).toEqual([]);
  });

  it("is at the goal no more than a second after the pilot that follows", () => {
    expect(
      pairs
        .filter(
          ({ followed, run }) => run.flight.end.tick > followed + seconds(1),
        )
        .map(({ by }) => by),
    ).toEqual([]);
  });

  it.fails(
    "target not reached yet: forces at least 3 decisions on each of the 21 runs",
    () => {
      const fewest = Math.min(...pairs.map(({ run }) => run.forced.length));
      expect(fewest).toBeGreaterThanOrEqual(FORCED_TARGET);
    },
  );

  it("forces no decision on empty roads", () => {
    const alone = passingRun({ ...town, traffic: [] });
    expect(alone.flight.end.status).toBe("delivered");
    expect(alone.forced).toEqual([]);
    expect(alone.passedOn).toEqual([]);
  });
});
