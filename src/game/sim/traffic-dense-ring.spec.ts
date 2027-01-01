import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import { overlapping } from "./collision";
import type { Level, TrafficSpawn } from "./level";
import { initialState } from "./run-state";
import { step } from "./step";
import { BRAKE_MAX } from "./tuning";
import { kmh, metres, seconds } from "./units";

const ARMS = [0, 3, 5, 7];
const SPEEDS = [20, 30, 40, 50, 60];
const EVERY = 600;
const WAVES = 8;
const TICKS = 6000;

function crowded(innerLeaves = false): Level {
  let seed = 4;
  const pick = (below: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 256) % below;
  };
  const traffic: TrafficSpawn[] = [];
  for (let wave = 0; wave < WAVES; wave++)
    ARMS.forEach((segmentId, arm) => {
      for (const lane of [0, 1]) {
        const mkmh = kmh(SPEEDS[pick(SPEEDS.length)] ?? 20);
        const round = Array.from({ length: pick(4) }, () => 0);
        traffic.push({
          kind: "car",
          tick: wave * EVERY + arm * 7 + lane * 3,
          segmentId,
          lane,
          pos: metres(5),
          mkmh,
          exits: innerLeaves
            ? lane === 0
              ? [0, ...round, 1]
              : [0, ...round, 0, 1]
            : lane === 0
              ? [0, ...round]
              : [0, ...round, 1],
        });
      }
    });
  return { ...buildLevel(roundabout()), traffic };
}

describe("a roundabout fed faster than it empties", () => {
  it(
    "has no vehicle lose more speed in a tick than a full brake takes, and none overlap",
    {
      timeout: 60_000,
    },
    () => {
      const level = crowded();
      const drops: string[] = [];
      const overlaps: string[] = [];
      let state = initialState(level);
      for (let n = 0; n < TICKS; n++) {
        const before = new Map(state.npcs.map((npc) => [npc.spawn, npc.speed]));
        const { tick } = state;
        state = { ...step(level, state, []), status: "running" };
        state.npcs.forEach((npc, index) => {
          const drop = (before.get(npc.spawn) ?? 0) - npc.speed;
          if (drop > BRAKE_MAX) drops.push(`${tick}: ${npc.spawn} by ${drop}`);
          for (const other of state.npcs.slice(index + 1))
            if (overlapping(level, npc, other))
              overlaps.push(`${tick}: ${npc.spawn} and ${other.spawn}`);
        });
      }
      expect(drops).toEqual([]);
      expect(overlaps).toEqual([]);
    },
  );

  it(
    "has no vehicle stand on the ring for 30 seconds while the inner lane leaves across an outer lane that stays",
    { timeout: 60_000 },
    () => {
      const level = crowded(true);
      const still = new Map<number, number>();
      const overlaps: string[] = [];
      const left = new Set<number>();
      let longest = 0;
      let state = initialState(level);
      const onRing = (npc: (typeof state.npcs)[number]) =>
        npc.place.kind === "connector" ||
        level.segments[npc.place.id]?.ring === true;
      for (let n = 0; n < 2 * TICKS; n++) {
        const { tick } = state;
        const before = new Set(state.npcs.map((npc) => npc.spawn));
        state = { ...step(level, state, []), status: "running" };
        const now = new Set(state.npcs.map((npc) => npc.spawn));
        for (const spawn of before) if (!now.has(spawn)) left.add(spawn);
        state.npcs.forEach((npc, index) => {
          const stood =
            npc.speed > 0 || !onRing(npc) ? 0 : (still.get(npc.spawn) ?? 0) + 1;
          still.set(npc.spawn, stood);
          longest = Math.max(longest, stood);
          for (const other of state.npcs.slice(index + 1))
            if (overlapping(level, npc, other))
              overlaps.push(`${tick}: ${npc.spawn} and ${other.spawn}`);
        });
      }
      const inner = level.traffic.flatMap((spawn, index) =>
        spawn.lane === 0 ? [index] : [],
      );
      expect(inner.filter((spawn) => left.has(spawn)).length).toBeGreaterThan(
        inner.length / 2,
      );
      expect(longest).toBeGreaterThan(0);
      expect(longest).toBeLessThan(seconds(30));
      expect(overlaps).toEqual([]);
    },
  );
});
