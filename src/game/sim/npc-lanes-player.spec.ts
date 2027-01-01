import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Car, RunState } from "./run-state";
import { stopDistance } from "./speed";
import { drive, startInLane, withNpcs, type ScriptEntry } from "./testing";
import { watchLanes } from "./testing-npc-lanes";
import { BRAKE_MAX, CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad({ lanes: 3, limitKmh: 100 }));
const MIDDLE = 1;
const RIGHT = 2;
const AT = metres(300);
const SLOT = CAR_LENGTH + FOLLOW_GAP;
const REACTION = 45;
const SPEEDS = [40, 60, 80];
const BEHIND_M = [24.9, 44.2, 71.2];
const AHEAD_M = [15.4, 34.7, 61.7];

type Scene = {
  npcKmh: number;
  car: Partial<Car> & { lane: number; pos: number; speed: number };
  leftLeaderAt?: number;
};

function ready({ npcKmh, car, leftLeaderAt }: Scene) {
  const { lane, pos, speed, ...rest } = car;
  const start = startInLane(road, { lane, pos, speed });
  const slow = Math.max(20, npcKmh - 5);
  const { level, state } = withNpcs(
    road,
    { ...start, car: { ...start.car, ...rest } },
    [
      { segmentId: 0, lane: RIGHT, pos: AT, kmh: 100, speedKmh: npcKmh },
      {
        segmentId: 0,
        lane: RIGHT,
        pos: AT + SLOT + stopDistance(kmh(npcKmh), road.grip),
        kmh: slow,
      },
      ...(leftLeaderAt === undefined
        ? []
        : [{ segmentId: 0, lane: MIDDLE, pos: leftLeaderAt, kmh: 20 }]),
    ],
  );
  const npcs = state.npcs.map((npc) =>
    npc.spawn === 0
      ? { ...npc, laneIntent: { side: "left" as const, ticksLeft: 0 } }
      : npc,
  );
  return { level, state: { ...state, npcs } };
}

function changesAtOnce(scene: Scene): boolean {
  const { level, state } = ready(scene);
  return drive(level, [], 1, state).npcs[0]?.laneChange !== null;
}

function signalsStill(scene: Scene): boolean {
  const { level, state } = ready(scene);
  return drive(level, [], 1, state).npcs[0]?.laneIntent?.side === "left";
}

const speedOf = (n: number) => SPEEDS[n] ?? 0;

describe.each([0, 1, 2])(
  "a vehicle that wants the lane the player is in, case %i",
  (n) => {
    const playerKmh = speedOf(n);
    const npcKmh = playerKmh - 15;
    const needed = stopDistance(kmh(playerKmh), road.grip) + SLOT;
    const behind = (back: number): Scene => ({
      npcKmh,
      car: { lane: MIDDLE, pos: AT - back, speed: kmh(playerKmh) },
    });

    it("needs the player's stopping distance and a slot behind it", () => {
      expect(needed / metres(1)).toBeCloseTo(BEHIND_M[n] ?? 0, 1);
      expect(changesAtOnce(behind(needed - metres(1)))).toBe(false);
      expect(signalsStill(behind(needed - metres(1)))).toBe(true);
      expect(changesAtOnce(behind(needed + metres(1)))).toBe(true);
    });

    it("leaves the player room to react after 45 ticks and brake, with a slow vehicle ahead of it", () => {
      const scene = {
        ...behind(needed + metres(1.5)),
        leftLeaderAt: AT + SLOT + stopDistance(kmh(npcKmh), road.grip) + 1,
      };
      const { level, state } = ready(scene);
      const script: ScriptEntry[] = [
        [0, "throttle", "press"],
        [REACTION, "throttle", "release"],
        [REACTION, "brake", "press"],
      ];
      const seen = watchLanes(level, state, seconds(12), script);
      expect(seen.began.get(0)).toBe(1);
      expect(seen.state.status).toBe("running");
      expect(seen.state.penalties).toEqual([]);
      expect(seen.overlaps).toEqual([]);
    });

    it("does not move in beside the player", () => {
      for (const offset of [-metres(9), 0, metres(9)])
        expect(changesAtOnce(behind(offset))).toBe(false);
    });

    it.each([
      ["into", 0, MIDDLE],
      ["out of", MIDDLE, 0],
    ])(
      "does not move in while the player changes %s that lane",
      (_, lane, to) => {
        const laneChange = { to, ticksLeft: 30, solidCrossed: false };
        const scene = behind(needed - metres(5));
        const { level, state } = ready({
          ...scene,
          car: { ...scene.car, lane, laneChange },
        });
        const during = watchLanes(level, state, 29);
        expect(during.state.car.laneChange).not.toBeNull();
        expect(during.began.size).toBe(0);
        const after = watchLanes(level, during.state, seconds(3));
        expect(after.began.has(0)).toBe(to === 0);
        expect(after.state.status).toBe("running");
      },
    );
  },
);

describe.each([0, 1, 2])(
  "a vehicle that wants the lane the player is ahead in, case %i",
  (n) => {
    const npcKmh = speedOf(n);
    const needed = stopDistance(kmh(npcKmh), road.grip);
    const ahead = (tail: number): Scene => ({
      npcKmh,
      car: { lane: MIDDLE, pos: AT + SLOT + tail, speed: kmh(npcKmh) },
    });

    it("needs its own stopping distance behind the player's tail", () => {
      expect(needed / metres(1)).toBeCloseTo(AHEAD_M[n] ?? 0, 1);
      expect(changesAtOnce(ahead(needed - metres(1)))).toBe(false);
      expect(changesAtOnce(ahead(needed + metres(1)))).toBe(true);
    });

    it("never crashes into a player who then does nothing for 12 seconds", () => {
      const { level, state } = ready(ahead(needed + metres(1)));
      const seen = watchLanes(level, state, seconds(12));
      expect(seen.began.get(0)).toBe(1);
      expect(seen.state.status).toBe("running");
      expect(seen.state.penalties).toEqual([]);
      expect(seen.hardestBrake).toBeLessThanOrEqual(BRAKE_MAX);
    });
  },
);

describe("the player cutting in on a vehicle that is changing lane", () => {
  it("still crashes when it is too close", () => {
    const { level, state } = ready({
      npcKmh: 60,
      car: { lane: MIDDLE, pos: AT + metres(6), speed: kmh(20) },
    });
    const changing: RunState = {
      ...state,
      npcs: state.npcs.map((npc) =>
        npc.spawn === 0
          ? {
              ...npc,
              laneIntent: null,
              laneChange: { to: MIDDLE, ticksLeft: 30, solidCrossed: false },
            }
          : npc,
      ),
    };
    expect(watchLanes(level, changing, seconds(3)).state.status).toBe(
      "crashed",
    );
  });
});
