import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";

import { overlapping } from "./collision";
import type { Level, TrafficSpawn } from "./level";
import { initialState } from "./run-state";
import { step } from "./step";
import { BRAKE_MAX } from "./tuning";
import { kmh, metres, seconds } from "./units";

const ARMS = [0, 3, 5, 7];
const WAVES = 5;
const LIMIT = seconds(400);

function busy(level: Level, route: (lane: number, n: number) => number[]) {
  const traffic: TrafficSpawn[] = [];
  for (let wave = 0; wave < WAVES; wave++) {
    ARMS.forEach((segmentId, arm) => {
      for (const lane of [0, 1]) {
        const n = wave + arm + lane;
        traffic.push({
          kind: "car",
          tick: wave * seconds(3) + arm * 7,
          segmentId,
          lane,
          pos: metres(5),
          mkmh: kmh(20 + 10 * (n % 4)),
          exits: route(lane, n),
        });
      }
    });
  }
  return { ...level, traffic };
}

function run(level: Level) {
  const overlaps: string[] = [];
  const seen = new Set<number>();
  const speeds = new Map<number, number>();
  let hardest = 0;
  let state = initialState(level);
  while (state.tick < LIMIT && (seen.size === 0 || state.npcs.length > 0)) {
    state = step(level, state, []);
    state.npcs.forEach((npc, n) => {
      seen.add(npc.spawn);
      hardest = Math.max(hardest, (speeds.get(npc.spawn) ?? 0) - npc.speed);
      speeds.set(npc.spawn, npc.speed);
      for (const other of state.npcs.slice(n + 1)) {
        if (overlapping(level, npc, other))
          overlaps.push(`${state.tick}: ${npc.spawn} and ${other.spawn}`);
      }
    });
  }
  return { overlaps, seen: seen.size, left: state.npcs.length, state, hardest };
}

describe("forty vehicles that meet at one junction", () => {
  const anyTurn = (_: number, n: number) => [n % 4];
  const cases: [string, Level][] = [
    ["a plain crossroads", busy(buildLevel(crossroads()), anyTurn)],
    [
      "a crossroads with lights",
      busy(buildLevel(crossroads({ lights: true })), anyTurn),
    ],
    [
      "a roundabout",
      busy(buildLevel(roundabout()), (lane, n) =>
        lane === 0
          ? [0, 0, 0]
          : [0, ...Array.from({ length: n % 3 }, () => 0), 1],
      ),
    ],
  ];

  it.each(cases)(
    "never overlap and all get through %s",
    {
      timeout: 30_000,
    },
    (_, level) => {
      const { overlaps, seen, left, state, hardest } = run(level);
      expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
      expect(seen).toBe(level.traffic.length);
      expect(overlaps).toEqual([]);
      expect(left).toBe(0);
      expect(state.status).toBe("running");
    },
  );
});
