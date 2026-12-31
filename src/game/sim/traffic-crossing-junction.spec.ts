import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { crossingPhase } from "./crossings";
import type { Crossing, Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { npcOf, withNpcs } from "./testing";
import { BRAKE_MAX } from "./tuning";
import { metres, seconds } from "./units";

const SOUTH_IN = 0;
const NORTH_OUT = 4;
const STRAIGHT = 2;
const crossing: Crossing = {
  segmentId: NORTH_OUT,
  from: metres(2),
  to: metres(6),
  period: seconds(20),
  offset: 0,
  wait: seconds(3),
  cross: seconds(6),
};
const plain = buildLevel(crossroads());
const cross: Level = { ...plain, crossings: [crossing] };

function run(tick: number, ticks: number): RunState[] {
  const start = withNpcs(cross, { ...initialState(cross), tick }, [
    {
      segmentId: SOUTH_IN,
      pos: plain.segments[SOUTH_IN]?.length ?? 0,
      kmh: 40,
      exits: [STRAIGHT],
    },
  ]);
  const states = [start.state];
  for (let n = 0; n < ticks; n++)
    states.push(step(start.level, states[n] ?? start.state, []));
  return states;
}

describe("a vehicle that comes out of a junction onto a pedestrian crossing", () => {
  const states = run(seconds(20) - 60, seconds(14));

  it("stops at the edge just past the connector and never brakes harder than a full brake", () => {
    const stopped = states.find(
      (state) => state.tick > seconds(20) && npcOf(state).speed === 0,
    );
    if (!stopped) throw new Error("the vehicle never stopped");
    expect(npcOf(stopped).place).toMatchObject({ id: NORTH_OUT });
    expect(npcOf(stopped).place.pos).toBeLessThanOrEqual(crossing.from);
    expect(npcOf(stopped).place.pos).toBeGreaterThan(crossing.from - metres(1));
    states.slice(1).forEach((state, n) => {
      const was = states[n];
      if (!was) return;
      expect(npcOf(was).speed - npcOf(state).speed).toBeLessThanOrEqual(
        BRAKE_MAX,
      );
    });
  });

  it("is never past the edge while they wait or cross, and drives on afterwards", () => {
    for (const state of states) {
      const { place } = npcOf(state);
      const past = place.kind === "segment" && place.id === NORTH_OUT;
      if (crossingPhase(crossing, state.tick) !== "clear")
        expect(past && place.pos > crossing.from).toBe(false);
    }
    const end = npcOf(states.at(-1) ?? initialState(cross));
    expect(end.place).toMatchObject({ kind: "segment", id: NORTH_OUT });
    expect(end.place.pos).toBeGreaterThan(crossing.to);
  });
});
