import { describe, expect, it } from "vitest";

import type { Crossing, Level } from "@/game/sim/level";
import { stopDistance } from "@/game/sim/speed";
import {
  ACCEL,
  CAR_LENGTH,
  CROSSING_REACTION_TICKS,
  KERB_MAX_SPEED,
  SPEEDING_MARGIN,
} from "@/game/sim/tuning";
import { brakeDistance, metres } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { broken, pick } from "./testing";

const START_ROAD = 0;
const GOAL_ROAD = broken(() => {}).goal.segmentId;

const OTHER_ROAD = 1;
const TOP = 50_000 + SPEEDING_MARGIN;
const REACH = stopDistance(TOP, 1000) + TOP * CROSSING_REACTION_TICKS;
const NEAR =
  brakeDistance(KERB_MAX_SPEED, ACCEL) + stopDistance(KERB_MAX_SPEED, 1000);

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
      "a kerb across a crossing, whether stopping is allowed or barred",
      (level) => {
        level.crossings.push(zebra(START_ROAD, 56));
        pick(level.segments, START_ROAD).kerb.push({
          from: metres(60),
          to: metres(70),
          noStopping: true,
        });
      },
      [
        "segment 0: kerb range 0 is within stopping distance of crossing 0",
        "segment 0: kerb range 1 is within stopping distance of crossing 0",
      ],
    ],
    [
      "a kerb that ends where a crossing starts",
      (level) => level.crossings.push(zebra(START_ROAD, 60)),
      ["segment 0: kerb range 0 is within stopping distance of crossing 0"],
    ],
    [
      "a kerb that ends one position inside the stopping distance of a crossing",
      (level) => {
        const crossing = zebra(START_ROAD, 0);
        crossing.from = metres(60) + REACH - 1;
        crossing.to = crossing.from + metres(4);
        level.crossings.push(crossing);
      },
      ["segment 0: kerb range 0 is within stopping distance of crossing 0"],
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
      [
        `segment ${GOAL_ROAD}: kerb range 0 is within stopping distance of crossing 0`,
      ],
    ],
    [
      "a start beside a kerb where stopping is barred",
      (level) => {
        const road = pick(level.segments, START_ROAD);
        road.kerb = [
          { from: 0, to: level.start.pos - CAR_LENGTH + 1, noStopping: true },
          {
            from: level.start.pos - CAR_LENGTH + 1,
            to: metres(60),
            noStopping: false,
          },
        ];
      },
      ["start: stopping is barred beside it"],
    ],
    [
      "a goal shorter than a car",
      (level) => {
        level.goal.to = level.goal.from + CAR_LENGTH - 1;
      },
      ["goal: it is shorter than a car"],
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
    [
      "a start on the first position of the goal",
      (level) => {
        const from = level.start.pos;
        level.goal = { segmentId: START_ROAD, from, to: from + metres(20) };
      },
      ["start: it is inside the goal"],
    ],
    [
      "a start on the last position of the goal",
      (level) => {
        const to = level.start.pos;
        level.goal = { segmentId: START_ROAD, from: to - metres(15), to };
      },
      ["start: it is inside the goal"],
    ],
    [
      "a start so near the goal that the car never reaches kerb speed",
      (level) => {
        const from = level.start.pos + NEAR - 1;
        level.goal = { segmentId: START_ROAD, from, to: from + metres(10) };
      },
      [
        "start: it is nearer the goal than a car needs to reach kerb speed and stop",
      ],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("reports a start on a crossing", () => {
    const level = broken((draft) =>
      draft.crossings.push(zebra(START_ROAD, 18)),
    );
    expect(validateLevel(level)).toContain("start: it is on crossing 0");
  });

  it("accepts kerb ranges that touch or overlap with one rule and a crossing just clear of a kerb", () => {
    const level = broken((draft) => {
      const road = pick(draft.segments, START_ROAD);
      road.kerb.push(
        { from: metres(60), to: metres(110), noStopping: true },
        { from: metres(90), to: metres(120), noStopping: true },
        { from: metres(10), to: metres(60), noStopping: false },
      );
      const after = zebra(START_ROAD, 0);
      after.from = metres(120) + REACH;
      after.to = after.from + metres(4);
      draft.crossings.push(after);
      const [kerb] = pick(draft.segments, GOAL_ROAD).kerb;
      if (!kerb) throw new Error("the goal road has no kerb");
      const before = zebra(GOAL_ROAD, 0);
      before.to = kerb.from - CAR_LENGTH;
      before.from = before.to - metres(4);
      draft.crossings.push(before);
    });
    expect(validateLevel(level)).toEqual([]);
  });

  it("accepts a start just far enough from the goal, the goal position on another segment and a crossing there", () => {
    const far = broken((draft) => {
      const from = draft.start.pos + NEAR;
      draft.goal = { segmentId: START_ROAD, from, to: from + CAR_LENGTH };
    });
    expect(validateLevel(far)).toEqual([]);
    const elsewhere = broken((draft) => {
      const road = pick(draft.segments, GOAL_ROAD);
      const { pos } = draft.start;
      road.kerb.push({ from: 0, to: metres(60), noStopping: false });
      draft.goal = { segmentId: GOAL_ROAD, from: pos, to: pos + metres(20) };
      draft.crossings.push(zebra(OTHER_ROAD, 100));
      const there = pick(draft.crossings, 0);
      there.from = Math.max(REACH, draft.start.pos - metres(1));
      there.to = there.from + metres(4);
    });
    expect(validateLevel(elsewhere)).toEqual([]);
  });
});
