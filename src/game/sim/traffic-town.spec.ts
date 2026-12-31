import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";

import { overlapping } from "./collision";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { BRAKE_MAX } from "./tuning";
import { seconds } from "./units";

const town = loadLevel("test-town");
const STUCK_AFTER = seconds(40);

function where(npc: RunState["npcs"][number]): string {
  const { place } = npc;
  return place.kind === "segment"
    ? `segment ${place.id}`
    : `junction ${place.junctionId} connector ${place.id}`;
}

describe("the traffic of the test town, left alone for the whole par time", () => {
  const overlaps: string[] = [];
  const stuck = new Set<string>();
  const seen = new Set<number>();
  const moved = new Map<number, { pos: number; tick: number }>();
  let state = initialState(town);
  let most = 0;
  let hardest = 0;
  const speeds = new Map<number, number>();
  while (state.tick < town.parTicks) {
    state = step(town, state, []);
    most = Math.max(most, state.npcs.length);
    state.npcs.forEach((npc, n) => {
      seen.add(npc.spawn);
      hardest = Math.max(hardest, (speeds.get(npc.spawn) ?? 0) - npc.speed);
      speeds.set(npc.spawn, npc.speed);
      const last = moved.get(npc.spawn);
      if (!last || npc.speed > 0)
        moved.set(npc.spawn, { pos: npc.place.pos, tick: state.tick });
      else if (state.tick - last.tick > STUCK_AFTER)
        stuck.add(`traffic ${npc.spawn} on ${where(npc)}`);
      for (const other of state.npcs.slice(n + 1)) {
        if (overlapping(town, npc, other))
          overlaps.push(`${state.tick}: ${npc.spawn} and ${other.spawn}`);
      }
    });
  }

  it("leaves the car alone on its kerb", () => {
    expect(state.status).toBe("running");
    expect(state.penalties).toEqual([]);
  });

  it("brings every vehicle onto the map", () => {
    expect([...seen].sort((a, b) => a - b)).toEqual(
      town.traffic.map((_, index) => index),
    );
    expect(most).toBeLessThanOrEqual(town.traffic.length);
  });

  it("never has a vehicle brake harder than a full brake", () => {
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
  });

  it("never has two vehicles overlap", () => {
    expect(overlaps).toEqual([]);
  });

  it("never has a vehicle stand for longer than one cycle of the slowest light", () => {
    expect([...stuck]).toEqual([]);
  });

  it("has taken every vehicle off the map again by the end", () => {
    expect(state.npcs.map((npc) => `${npc.spawn} on ${where(npc)}`)).toEqual(
      [],
    );
  });
});
