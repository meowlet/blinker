import { describe, expect, it } from "vitest";

import type { InputEvent } from "@/game/sim/commands";
import { segmentOf, type Level } from "@/game/sim/level";
import { initialState, type RunState } from "@/game/sim/run-state";
import { scoreRun } from "@/game/sim/score";
import { step } from "@/game/sim/step";
import { codesOf } from "@/game/sim/testing";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { nextOnGuide } from "@/game/sim/testing-route";
import { kmh, metres } from "@/game/sim/units";

import { loadLevel } from "./index";

const town = loadLevel("test-town");
const empty: Level = { ...town, traffic: [] };
const approach = empty.guide.findLast(
  (id) =>
    nextOnGuide(empty, id) !== null &&
    empty.junctions[segmentOf(empty, id).to]?.lights,
);
const road = segmentOf(empty, approach ?? -1);
const junction = empty.junctions[road.to];
const phase = junction?.lights?.phases.find(
  (entry) => entry.segmentId === road.id,
);
const exits = junction?.exits.find((entry) => entry.from === road.id);

function yellowOnset(): number {
  if (!junction?.lights || !phase) throw new Error("no light on the guide");
  const cycle = phase.green + phase.yellow + phase.red;
  return junction.lights.offset + phase.offset + phase.green + 4 * cycle;
}

function finish(awayM: number, speedKmh: number, habits: Habits): RunState {
  const base = initialState(empty);
  const exit = exits?.to.indexOf(nextOnGuide(empty, road.id) ?? -1) ?? -1;
  let state: RunState = {
    ...base,
    tick: yellowOnset(),
    car: {
      ...base.car,
      speed: kmh(speedKmh),
      exit,
      signal: "left",
      signalTicks: 200,
      place: {
        kind: "segment",
        id: road.id,
        lane: 0,
        pos: road.length - metres(awayM),
      },
    },
  };
  const decide = (now: RunState): InputEvent[] => pilot(empty, now, habits);
  while (state.status === "running") state = step(empty, state, decide(state));
  return state;
}

describe("the last light of the test town turning yellow in front of the car", () => {
  const through: Habits = {
    ...LAWFUL,
    ignoresLightsAt: junction ? [junction.id] : [],
  };

  it("has a light on the guide whose red lasts longer than the old yellow fine", () => {
    expect(phase?.red ?? 0).toBeGreaterThan(600);
  });

  it.each([
    [40, 50],
    [36, 50],
    [30, 40],
  ])(
    "costs more to drive through from %i m at %i km/h than to stop and wait",
    (awayM, speedKmh) => {
      const waited = finish(awayM, speedKmh, LAWFUL);
      const drove = finish(awayM, speedKmh, through);
      expect(waited.status).toBe("delivered");
      expect(drove.status).toBe("delivered");
      expect(codesOf(waited)).toEqual([]);
      expect(codesOf(drove)).toEqual(["YELLOW_LIGHT"]);
      expect(drove.tick).toBeLessThan(waited.tick);
      expect(scoreRun(empty, drove).totalMs).toBeGreaterThan(
        scoreRun(empty, waited).totalMs,
      );
    },
  );
});
