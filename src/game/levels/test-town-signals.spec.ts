import { describe, expect, it } from "vitest";

import { connectorAhead } from "@/game/sim/exits";
import type { Level } from "@/game/sim/level";
import { initialState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import { loadLevel } from "./index";
import { testTownSource } from "./src/test-town";
import { shiftedBy } from "./testing-meetings";

const town = loadLevel("test-town");
const TRUSTING: Habits = { ...LAWFUL, trustsSignals: true };
const REACTS_AFTER = 30;
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);
const OTHER_LIGHTS: [number, number][] = [
  [2, 3.5],
  [-7, 7],
  [-6, 14],
  [-4, 21],
];

function lightsFrom(startS: number): Level {
  return buildLevel({
    ...testTownSource,
    nodes: testTownSource.nodes.map((node) =>
      node.lightSeconds
        ? { ...node, lightSeconds: { ...node.lightSeconds, startS } }
        : node,
    ),
  });
}

function trusting(level: Level) {
  const flight = fly(level, (state) =>
    state.tick < REACTS_AFTER ? [] : pilot(level, state, TRUSTING),
  );
  return { status: flight.end.status, fined: flight.log };
}

describe("the indicators of the other vehicles in the test town", () => {
  it("are never followed by another way out than the one they showed", () => {
    const planned = new Map<number, number>();
    const broken: string[] = [];
    let state = initialState(town);
    let taken = 0;
    while (state.tick < town.parTicks) {
      state = step(town, state, []);
      for (const npc of state.npcs) {
        const { place } = npc;
        if (place.kind === "connector") {
          const shown = planned.get(npc.spawn);
          if (shown === undefined) continue;
          planned.delete(npc.spawn);
          taken += 1;
          if (shown !== place.id)
            broken.push(`${state.tick}: ${npc.spawn} took ${place.id}`);
          continue;
        }
        const exit = town.traffic[npc.spawn]?.exits[npc.exitIndex] ?? null;
        const ahead = connectorAhead(town, place.id, place.lane, exit);
        if (ahead) planned.set(npc.spawn, ahead.connector.id);
      }
    }
    expect(taken).toBeGreaterThan(200);
    expect(broken).toEqual([]);
  });
});

describe(
  "a driver who keeps the rules and takes an indicator at its word",
  { timeout: 180_000 },
  () => {
    it.each(SHIFTS)(
      "is never fined and never hit with the traffic %i seconds off",
      (by) => {
        expect(trusting(shiftedBy(town, seconds(by)))).toEqual({
          status: "delivered",
          fined: [],
        });
      },
    );

    it.each(OTHER_LIGHTS)(
      "is never fined and never hit with the traffic %i seconds off and the light started at second %f",
      (by, startS) => {
        const level = shiftedBy(lightsFrom(startS), seconds(by));
        expect(trusting(level)).toEqual({ status: "delivered", fined: [] });
      },
    );
  },
);
