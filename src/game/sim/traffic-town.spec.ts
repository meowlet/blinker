import { beforeAll, describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";

import { overlapping } from "./collision";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { strays } from "./testing-npc-lanes";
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

const MOST_AT_ONCE = 55;
const FEWEST_AT_ONCE = 25;
const BUSY_FROM = seconds(60);
const PLANNED = {
  0: 32,
  1: 2,
  3: 34,
  4: 1,
  5: 2,
  9: 13,
  13: 66,
  15: 16,
  17: 18,
  21: 41,
  25: 24,
  29: 19,
};
const END = 2 * town.parTicks;

describe("the traffic of the test town, left alone for twice the par time", () => {
  const overlaps: string[] = [];
  const offRoute: string[] = [];
  const stuck = new Set<string>();
  const seen = new Set<number>();
  const moved = new Map<number, { pos: number; tick: number }>();
  let state = initialState(town);
  let most = 0;
  let fewest = Infinity;
  let hardest = 0;
  const speeds = new Map<number, number>();
  beforeAll(() => {
    while (state.tick < END) {
      state = step(town, state, []);
      most = Math.max(most, state.npcs.length);
      offRoute.push(...strays(town, state));
      if (state.tick >= BUSY_FROM) fewest = Math.min(fewest, state.npcs.length);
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
  }, 120_000);

  it("leaves the car alone on its kerb", () => {
    expect(state.status).toBe("running");
    expect(state.penalties).toEqual([]);
  });

  it("brings every vehicle onto the map", () => {
    const due = town.traffic.flatMap((spawn, index) =>
      spawn.tick < END - seconds(30) ? [index] : [],
    );
    expect(due.length).toBeGreaterThan(150);
    expect(due.filter((index) => !seen.has(index))).toEqual([]);
  });

  it("never has more than 55 vehicles on the map at once, nor fewer than 25 after the first minute", () => {
    expect(most).toBeGreaterThan(40);
    expect(most).toBeLessThanOrEqual(MOST_AT_ONCE);
    expect(fewest).toBeGreaterThanOrEqual(FEWEST_AT_ONCE);
  });

  it("sends the planned number of vehicles out of every source", () => {
    const sent = new Map<number, number>();
    for (const spawn of town.traffic)
      sent.set(spawn.segmentId, (sent.get(spawn.segmentId) ?? 0) + 1);
    expect(Object.fromEntries(sent)).toEqual(PLANNED);
  });

  it("stays under the same 55 vehicles with its flows up to 10 seconds early or late", () => {
    const peaks = Array.from({ length: 11 }, (_, n) => {
      const ticks = seconds(2 * n - 10);
      const shifted = {
        ...town,
        traffic: town.traffic.map((spawn) =>
          spawn.tick === 0
            ? spawn
            : { ...spawn, tick: Math.max(1, spawn.tick + ticks) },
        ),
      };
      let run = initialState(shifted);
      let peak = 0;
      while (run.tick < END) {
        run = step(shifted, run, []);
        peak = Math.max(peak, run.npcs.length);
      }
      return peak;
    });
    expect(Math.max(...peaks)).toBeLessThanOrEqual(MOST_AT_ONCE);
  }, 180_000);

  it("never has a vehicle brake harder than a full brake", () => {
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
  });

  it("never has two vehicles overlap", () => {
    expect(overlaps).toEqual([]);
  });

  it("never has a vehicle leave its planned route", () => {
    expect(offRoute).toEqual([]);
  });

  it("never has a vehicle stand for longer than one cycle of the slowest light", () => {
    expect([...stuck]).toEqual([]);
  });

  it("has taken every vehicle of the first par time off the map again by the end", () => {
    const early = state.npcs.filter(
      (npc) => (town.traffic[npc.spawn]?.tick ?? 0) < town.parTicks,
    );
    expect(early.map((npc) => `${npc.spawn} on ${where(npc)}`)).toEqual([]);
  });
});
