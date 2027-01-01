import { describe, expect, it } from "vitest";

import { segmentOf, type Level } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";

import { loadLevel } from "./index";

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

const COMBINATIONS: [string, Partial<Habits>][] = [
  ["30 over on the highway alone", { overOn: { [HIGHWAY]: 30 } }],
  ["50 over on the highway alone", { overOn: { [HIGHWAY]: 50 } }],
  ["flat out on the highway alone", { overOn: { [HIGHWAY]: 90 } }],
  ["never giving way at 4 km/h over every limit", { ...BRISK, ...PUSHY }],
  [
    "never giving way and the last light at 4 km/h over every limit",
    { ...BRISK, ...PUSHY, ...YELLOW },
  ],
  [
    "never giving way or signalling at 4 km/h over every limit",
    { ...BRISK, ...PUSHY, signals: false },
  ],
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
      ["with traffic", town],
      ["on empty roads", empty],
    ])("%s", (_, level) => {
      const flown = (habits: Habits) =>
        fly(level, (state) => pilot(level, state, habits));
      const kept = flown(LAWFUL);
      const best = scoreRun(level, kept.end).totalMs;

      it("is delivered by the rules without a penalty", () => {
        expect(kept.end.status).toBe("delivered");
        expect(kept.log).toEqual([]);
      });

      it.each(COMBINATIONS)(
        "gains nothing from a fine when %s",
        (_name, habits) => {
          const run = flown({ ...LAWFUL, ...habits });
          const total = scoreRun(level, run.end).totalMs;
          if (run.end.status !== "delivered" || run.log.length === 0) return;
          expect(total).toBeGreaterThan(best);
        },
      );

      it("commits an offence in most of them", () => {
        const fined = COMBINATIONS.filter(
          ([, habits]) => flown({ ...LAWFUL, ...habits }).log.length > 0,
        );
        expect(fined.length).toBeGreaterThanOrEqual(14);
      });
    });
  },
);
