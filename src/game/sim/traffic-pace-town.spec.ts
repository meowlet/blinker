import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";

import { allowedSpeed } from "./rules";
import { initialState } from "./run-state";
import { step } from "./step";
import { kmh, seconds } from "./units";

const town = loadLevel("test-town");
const SLACK = kmh(2);

describe("ten minutes of traffic in the test town", () => {
  it("never has a vehicle above the limit or the safe speed of where it is", () => {
    const fast: string[] = [];
    let state = { ...initialState(town), status: "running" as const };
    const parked = state.car;
    for (let tick = 0; tick < seconds(600); tick++) {
      state = { ...step(town, state, []), car: parked, status: "running" };
      for (const npc of state.npcs) {
        const over = npc.speed - allowedSpeed(town, npc.place);
        if (over > SLACK && fast.length < 5)
          fast.push(`spawn ${npc.spawn} is ${over} over at tick ${tick}`);
      }
    }
    expect(fast).toEqual([]);
  }, 30_000);
});
