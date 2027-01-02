import { describe, expect, it } from "vitest";

import { initialState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";
import { NPC_LEFT_LANE_MIN_CRUISE } from "@/game/sim/tuning";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { shiftedBy } from "./testing-meetings";

const town = loadLevel("test-town");
const IDLE_FOR = seconds(340);
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);

describe("the left lanes of the player's route, with the car left on the kerb for 340 seconds", () => {
  it("never hold a vehicle that cruises under 60 km/h, over 21 shifts of the traffic", () => {
    const found = new Set<string>();
    let slowChanges = 0;
    for (const by of SHIFTS) {
      const level = shiftedBy(town, seconds(by));
      let state = initialState(level);
      while (state.tick < IDLE_FOR) {
        state = step(level, state, []);
        for (const npc of state.npcs) {
          const cruise = level.traffic[npc.spawn]?.mkmh ?? 0;
          if (cruise >= NPC_LEFT_LANE_MIN_CRUISE) continue;
          if (npc.laneChange) slowChanges += 1;
          const { place } = npc;
          if (place.kind !== "segment" || place.lane !== 0) continue;
          const road = level.segments[place.id];
          if (road && road.lanes > 1 && level.guide.includes(place.id))
            found.add(`shift ${by}: ${cruise / 1000} km/h on ${place.id}`);
        }
      }
    }
    expect([...found]).toEqual([]);
    expect(slowChanges).toBe(0);
  }, 240_000);
});
