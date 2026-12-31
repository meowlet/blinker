import { describe, expect, it } from "vitest";

import type { Crossing, Level } from "@/game/sim/level";
import { CAR_LENGTH } from "@/game/sim/tuning";
import { metres } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { broken, pick } from "./testing";

const START_ROAD = 0;
const GOAL_ROAD = broken(() => {}).goal.segmentId;

function zebra(segmentId: number, fromM: number): Crossing {
  return {
    segmentId,
    from: metres(fromM),
    to: metres(fromM + 4),
    period: 1200,
    offset: 0,
    wait: 180,
    cross: 360,
  };
}

describe("validateLevel kerbs", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "kerb ranges that overlap with different stopping rules",
      (level) =>
        pick(level.segments, START_ROAD).kerb.push({
          from: metres(59),
          to: metres(90),
          noStopping: true,
        }),
      ["segment 0: kerb ranges 0 and 1 overlap with different stopping rules"],
    ],
    [
      "a goal on a kerb where stopping is barred",
      (level) => {
        for (const kerb of pick(level.segments, GOAL_ROAD).kerb)
          kerb.noStopping = true;
      },
      ["goal: stopping is barred beside it"],
    ],
    [
      "a goal whose first place leaves the tail where stopping is barred",
      (level) => {
        const road = pick(level.segments, GOAL_ROAD);
        const [kerb] = road.kerb;
        if (!kerb) throw new Error("the goal road has no kerb");
        const split = level.goal.from - CAR_LENGTH + 1;
        road.kerb = [
          { from: kerb.from, to: split, noStopping: true },
          { from: split, to: kerb.to, noStopping: false },
        ];
      },
      ["goal: stopping is barred beside it"],
    ],
    [
      "a kerb where stopping is allowed across a crossing",
      (level) => level.crossings.push(zebra(START_ROAD, 40)),
      ["segment 0: kerb range 0 allows stopping on crossing 0"],
    ],
    [
      "a kerb where a stopped car would leave its tail on a crossing",
      (level) => {
        const [kerb] = pick(level.segments, GOAL_ROAD).kerb;
        if (!kerb) throw new Error("the goal road has no kerb");
        const crossing = zebra(GOAL_ROAD, 0);
        crossing.to = kerb.from - CAR_LENGTH + 1;
        crossing.from = crossing.to - metres(4);
        level.crossings.push(crossing);
      },
      [`segment ${GOAL_ROAD}: kerb range 0 allows stopping on crossing 0`],
    ],
    [
      "a start on a crossing",
      (level) => {
        const road = pick(level.segments, START_ROAD);
        for (const kerb of road.kerb) kerb.noStopping = true;
        level.crossings.push(zebra(START_ROAD, 18));
      },
      ["start: it is on crossing 0"],
    ],
    [
      "a start inside the goal",
      (level) => {
        level.goal = {
          segmentId: START_ROAD,
          from: metres(10),
          to: metres(30),
        };
      },
      ["start: it is inside the goal"],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("accepts kerb ranges that touch, a crossing clear of the kerb and a barred kerb across a crossing", () => {
    const level = broken((draft) => {
      const road = pick(draft.segments, START_ROAD);
      road.kerb.push({ from: metres(60), to: metres(110), noStopping: true });
      draft.crossings.push(zebra(START_ROAD, 100));
      const [kerb] = pick(draft.segments, GOAL_ROAD).kerb;
      if (!kerb) throw new Error("the goal road has no kerb");
      const before = zebra(GOAL_ROAD, 0);
      before.to = kerb.from - CAR_LENGTH;
      before.from = before.to - metres(4);
      draft.crossings.push(before);
    });
    expect(validateLevel(level)).toEqual([]);
  });
});
