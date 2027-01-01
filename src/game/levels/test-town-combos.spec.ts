import { describe, expect, it } from "vitest";

import { segmentOf, type Level } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, PASSING, type Habits } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { codesIn, flown } from "./testing-flights";
import { shiftedBy } from "./testing-meetings";

const town = loadLevel("test-town");
const empty: Level = { ...town, traffic: [] };
const roads = town.guide.filter((id) => !segmentOf(town, id).ring);
const [, AVENUE = -1, MERGE = -1, HIGHWAY = -1, BEND = -1, MAJOR = -1] = roads;
const LAST_LIGHT =
  town.guide
    .map((id) => segmentOf(town, id).to)
    .findLast((id) => town.junctions[id]?.lights) ?? -1;
const rings = town.segments.filter((road) => road.ring).map((road) => road.id);

const RING: Habits["curveOverOn"] = Object.fromEntries(
  rings.map((id) => [id, 24]),
);
const YELLOW = { ignoresLightsAt: [LAST_LIGHT] };
const PUSHY = { noYield: true };

const BRISK: Partial<Habits> = {
  overKmh: 4,
  curveOverOn: Object.fromEntries([...rings, BEND].map((id) => [id, 4])),
};

const NEVER_GIVING_WAY: [string, number, Partial<Habits>][] = [
  ["never giving way at 4 km/h over every limit", 5, { ...BRISK, ...PUSHY }],
  [
    "never giving way and the last light at 4 km/h over every limit",
    7,
    { ...BRISK, ...PUSHY, ...YELLOW },
  ],
  [
    "never giving way or signalling at 4 km/h over every limit",
    5,
    { ...BRISK, ...PUSHY, signals: false },
  ],
];

const COMBINATIONS: [string, Partial<Habits>][] = [
  [
    "staying right on the highway and crossing its solid line at the end",
    { cutsInLateOn: { [HIGHWAY]: 45 } },
  ],
  [
    "passing the queue of the major road in the lane that may not turn",
    { jumpsQueueOn: { [MAJOR]: 1 } },
  ],
  ["30 over on the highway alone", { overOn: { [HIGHWAY]: 30 } }],
  ["rounding the ring at 54 km/h", { curveOverOn: RING }],
  ["the ring at 54 without giving way", { curveOverOn: RING, ...PUSHY }],
  ["driving through the last light", YELLOW],
  ["the last light without giving way", { ...YELLOW, ...PUSHY }],
  ["the ring at 54 and the last light", { curveOverOn: RING, ...YELLOW }],
  [
    "the ring at 54, the last light and no giving way",
    { curveOverOn: RING, ...YELLOW, ...PUSHY },
  ],
  [
    "the ring, the last light and 20 over on the merge",
    { curveOverOn: RING, ...YELLOW, overOn: { [MERGE]: 20 } },
  ],
  [
    "the ring, the last light, no giving way and 20 over on the merge",
    { curveOverOn: RING, ...YELLOW, ...PUSHY, overOn: { [MERGE]: 20 } },
  ],
  [
    "the ring, the last light, no giving way and 10 over on the highway",
    { curveOverOn: RING, ...YELLOW, ...PUSHY, overOn: { [HIGHWAY]: 10 } },
  ],
  [
    "the ring, the last light, no giving way and the bend at 44 km/h",
    {
      curveOverOn: { ...RING, [BEND]: 14 },
      ...YELLOW,
      ...PUSHY,
      overOn: { [BEND]: 4 },
    },
  ],
  [
    "the ring, the last light, no giving way and 40 over on the major road",
    { curveOverOn: RING, ...YELLOW, ...PUSHY, overOn: { [MAJOR]: 40 } },
  ],
  [
    "the ring, the last light, no giving way and 20 over on the avenue",
    { curveOverOn: RING, ...YELLOW, ...PUSHY, overOn: { [AVENUE]: 20 } },
  ],
];

describe(
  "mixed ways of breaking the rules in the test town",
  { timeout: 90_000 },
  () => {
    it("names the roads and the light it breaks them on", () => {
      expect([AVENUE, MERGE, HIGHWAY, BEND, MAJOR].every((id) => id >= 0)).toBe(
        true,
      );
      expect(town.junctions[LAST_LIGHT]?.lights).not.toBeNull();
      expect(rings.length).toBeGreaterThan(2);
    });

    describe.each([
      ["with traffic", town, COMBINATIONS],
      [
        "on empty roads",
        empty,
        COMBINATIONS.filter(([, habits]) => !habits.noYield),
      ],
    ])("%s", (_, level, combinations) => {
      const kept = flown(level);
      const keptMs = scoreRun(level, kept.end).totalMs;
      const passed = flown(level, PASSING);
      const passedMs = scoreRun(level, passed.end).totalMs;

      it("is delivered by the rules without a penalty", () => {
        expect(kept.end.status).toBe("delivered");
        expect(kept.log).toEqual([]);
        expect(passed.end.status).toBe("delivered");
        expect(passed.log).toEqual([]);
      });

      it.each(combinations)(
        "fines and gains nothing when %s",
        (_name, habits) => {
          const run = flown(level, { ...LAWFUL, ...habits });
          expect(run.log).not.toEqual([]);
          if (run.end.status !== "delivered") return;
          const ms = scoreRun(level, run.end).totalMs;
          expect(ms).toBeGreaterThan(keptMs);
          expect(ms).toBeGreaterThan(passedMs);
        },
      );
    });

    it.each(NEVER_GIVING_WAY)(
      "fines NO_YIELD and gains nothing when %s, with the traffic %i seconds late so that a gap is tight",
      (_name, lateS, habits) => {
        const late = shiftedBy(town, seconds(lateS));
        const kept = flown(late);
        const run = flown(late, { ...LAWFUL, ...habits });
        expect(kept.log).toEqual([]);
        expect(codesIn(run)).toContain("NO_YIELD");
        expect(run.end.status).toBe("delivered");
        expect(scoreRun(late, run.end).totalMs).toBeGreaterThan(
          scoreRun(late, kept.end).totalMs,
        );
      },
    );
  },
);
