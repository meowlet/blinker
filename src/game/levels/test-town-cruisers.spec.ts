import { beforeAll, describe, expect, it } from "vitest";

import { overlapping } from "@/game/sim/collision";
import { initialState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";
import { strays } from "@/game/sim/testing-npc-lanes";
import { LAWFUL, PASSING } from "@/game/sim/testing-pilot";
import { BRAKE_MAX } from "@/game/sim/tuning";
import { kmh } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import type { Flow } from "./src/flows";
import { testTownSource } from "./src/test-town";
import { flown } from "./testing-flights";
import { TOWN_FLOWS, townTraffic } from "./src/test-town-traffic";

const CRUISER_KMH = 65;
const HIGHWAY = 16;
const CRUISERS: Flow = {
  road: "east6",
  direction: "backward",
  lane: 1,
  atM: 5,
  kmh: CRUISER_KMH,
  exits: [[0, 0, 1, 1, 2, 2]],
  everyS: 16,
  jitterS: 2,
  fromS: 15,
  untilS: 380,
  seed: 91,
};

describe("the test town with 65 km/h cruisers added behind its lorries (not the town that ships)", () => {
  const level = buildLevel({
    ...testTownSource,
    traffic: townTraffic([...TOWN_FLOWS, CRUISERS]),
  });
  const changedOn = new Map<number, number>();
  const changers = new Set<number>();
  const offRoute: string[] = [];
  const overlaps: string[] = [];
  let onRing = 0;
  let hardest = 0;
  let end = "";

  function run(record: boolean): string {
    let state = initialState(level);
    while (state.tick < level.parTicks) {
      const before = state;
      state = step(level, state, []);
      if (!record) continue;
      offRoute.push(...strays(level, state));
      state.npcs.forEach((npc, n) => {
        const was = before.npcs.find((other) => other.spawn === npc.spawn);
        if (was) hardest = Math.max(hardest, was.speed - npc.speed);
        const { place } = npc;
        if (npc.laneChange && place.kind === "segment") {
          if (level.segments[place.id]?.ring) onRing += 1;
          if (was && !was.laneChange) {
            changedOn.set(place.id, (changedOn.get(place.id) ?? 0) + 1);
            changers.add(level.traffic[npc.spawn]?.mkmh ?? 0);
          }
        }
        for (const other of state.npcs.slice(n + 1))
          if (overlapping(level, npc, other))
            overlaps.push(`${state.tick}: ${npc.spawn} and ${other.spawn}`);
      });
    }
    return JSON.stringify(state);
  }

  beforeAll(() => {
    end = run(true);
  }, 120_000);

  it("has cruisers change to the left lane on the highway", () => {
    expect(changedOn.get(HIGHWAY) ?? 0).toBeGreaterThan(0);
    expect([...changers]).toEqual([kmh(CRUISER_KMH)]);
  });

  it("never has a vehicle change lane on the ring", () => {
    expect(onRing).toBe(0);
  });

  it("never has a vehicle leave its planned route", () => {
    expect(offRoute).toEqual([]);
  });

  it("never has two vehicles overlap, nor one brake harder than a full brake", () => {
    expect(overlaps).toEqual([]);
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
  });

  it.each([
    ["lawful", LAWFUL],
    ["passing", PASSING],
  ])(
    "is driven to the goal by the %s pilot with no penalty and no crash",
    (_, habits) => {
      const flight = flown(level, habits);
      expect(flight.end.status).toBe("delivered");
      expect(flight.log).toEqual([]);
    },
    120_000,
  );

  it("ends in the same state when run again", () => {
    expect(run(false)).toBe(end);
  }, 120_000);
});
