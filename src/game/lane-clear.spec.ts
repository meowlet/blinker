import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import type { Side } from "@/game/sim/rules";
import type { RunState } from "@/game/sim/run-state";
import {
  drive,
  patchSegment,
  startInLane,
  withNpcs,
  type ScriptEntry,
} from "@/game/sim/testing";
import { CAR_LENGTH } from "@/game/sim/tuning";
import { kmh, metres, POS_PER_METRE, seconds } from "@/game/sim/units";

import {
  brakingRoom,
  CLEAR_AHEAD_TICKS,
  CLEAR_ROOM,
  LANES_CLEAR,
  laneWarning,
  WARN_AHEAD_TICKS,
  WARN_ROOM,
} from "./lane-clear";

const road = buildLevel(
  straightRoad({ lengthM: 2000, lanes: 3, limitKmh: 80 }),
);
const FROM = metres(300);
const SIGNALLED = seconds(1);
const OTHER: Record<Side, Side> = { left: "right", right: "left" };
const LANES: Record<Side, { own: number; next: number }> = {
  left: { own: 1, next: 0 },
  right: { own: 1, next: 2 },
};

function scene(
  side: Side,
  behindKmh: number,
  ownKmh: number,
  gap: number,
  lane = LANES[side].next,
) {
  return withNpcs(
    road,
    startInLane(road, { pos: FROM, lane: LANES[side].own, speed: kmh(ownKmh) }),
    [{ segmentId: 0, lane, pos: FROM - CAR_LENGTH - gap, kmh: behindKmh }],
  );
}

function warned(
  side: Side,
  behindKmh: number,
  ownKmh: number,
  gap: number,
  before = LANES_CLEAR,
): boolean {
  const { level, state } = scene(side, behindKmh, ownKmh, gap);
  return laneWarning(level, state, before)[side];
}

function crashesAt(
  side: Side,
  behindKmh: number,
  ownKmh: number,
  gap: number,
): boolean {
  const signal = side === "left" ? "signalLeft" : "signalRight";
  const change = side === "left" ? "laneLeft" : "laneRight";
  const script: ScriptEntry[] = [
    [0, signal, "press"],
    [0, signal, "release"],
    [SIGNALLED, change, "press"],
    [SIGNALLED, change, "release"],
  ];
  const lead = (kmh(behindKmh) - kmh(ownKmh)) * SIGNALLED;
  const { level, state } = scene(side, behindKmh, ownKmh, gap + lead);
  let now: RunState = state;
  for (let n = 0; n < seconds(12) && now.status === "running"; n++)
    now = drive(level, script, 1, now);
  return now.status === "crashed";
}

function widestCrash(side: Side, behindKmh: number, ownKmh: number): number {
  let widest = -1;
  for (let gapM = 0; gapM <= 40; gapM += 0.5)
    if (crashesAt(side, behindKmh, ownKmh, metres(gapM))) widest = gapM;
  return widest;
}

describe.each(["left", "right"] as const)("the lane to the %s", (side) => {
  it.each([
    [40, 20],
    [60, 30],
    [80, 40],
  ])(
    "warns of a vehicle at %i km/h behind a car at %i km/h half a second before a change would crash",
    (behindKmh, ownKmh) => {
      const crash = metres(widestCrash(side, behindKmh, ownKmh));
      expect(crash).toBeGreaterThan(0);
      const closing = kmh(behindKmh) - kmh(ownKmh);
      const early = crash + closing * seconds(0.5);
      for (let gap = 0; gap <= early; gap += metres(0.5))
        expect(warned(side, behindKmh, ownKmh, gap), `${gap}`).toBe(true);
      expect(warned(side, behindKmh, ownKmh, early)).toBe(true);
      expect(laneWarning(...both(side, behindKmh, ownKmh, early))).toEqual({
        ...LANES_CLEAR,
        [side]: true,
      });

      const on =
        brakingRoom(kmh(behindKmh), kmh(ownKmh)) +
        closing * WARN_AHEAD_TICKS +
        WARN_ROOM;
      expect(on).toBeGreaterThan(early);
      expect(warned(side, behindKmh, ownKmh, on - 1)).toBe(true);
      expect(warned(side, behindKmh, ownKmh, on)).toBe(false);
      expect(crashesAt(side, behindKmh, ownKmh, on)).toBe(false);
    },
  );

  it("keeps warning until the gap has grown well past the point it came on", () => {
    const closing = kmh(60) - kmh(30);
    const room = brakingRoom(kmh(60), kmh(30));
    const on = room + closing * WARN_AHEAD_TICKS + WARN_ROOM;
    const off = room + closing * CLEAR_AHEAD_TICKS + CLEAR_ROOM;
    const lit = { ...LANES_CLEAR, [side]: true };
    expect(off - on).toBeGreaterThan(metres(5));
    expect(warned(side, 60, 30, on, lit)).toBe(true);
    expect(warned(side, 60, 30, off - 1, lit)).toBe(true);
    expect(warned(side, 60, 30, off, lit)).toBe(false);
    expect(warned(side, 60, 30, off - 1)).toBe(false);
  });

  it("warns of a vehicle alongside, whatever the speeds", () => {
    for (const gapM of [-0.5, -4.5, -8.5]) {
      expect(warned(side, 30, 60, metres(gapM))).toBe(true);
      expect(warned(side, 60, 60, metres(gapM))).toBe(true);
    }
  });

  it("is silent for a vehicle ahead, one no faster a car's length back, and one two lanes over", () => {
    expect(warned(side, 60, 60, -2 * CAR_LENGTH)).toBe(false);
    expect(warned(side, 80, 60, -2 * CAR_LENGTH)).toBe(false);
    expect(warned(side, 30, 60, -2 * CAR_LENGTH - metres(30))).toBe(false);
    expect(warned(side, 60, 60, CAR_LENGTH)).toBe(false);
    expect(warned(side, 30, 60, CAR_LENGTH)).toBe(false);

    const wide = buildLevel(
      straightRoad({ lengthM: 2000, lanes: 4, limitKmh: 80 }),
    );
    const far = side === "left" ? 0 : 3;
    const own = side === "left" ? 2 : 1;
    const { level, state } = withNpcs(
      wide,
      startInLane(wide, { pos: FROM, lane: own, speed: kmh(30) }),
      [{ segmentId: 0, lane: far, pos: FROM - CAR_LENGTH, kmh: 80 }],
    );
    expect(laneWarning(level, state, LANES_CLEAR)).toBe(LANES_CLEAR);
  });

  it("warns of a slower vehicle ahead within the room the car needs to slow to its speed", () => {
    const closing = kmh(60) - kmh(30);
    const room = brakingRoom(kmh(60), kmh(30));
    const on = room + closing * WARN_AHEAD_TICKS + WARN_ROOM;
    const off = room + closing * CLEAR_AHEAD_TICKS + CLEAR_ROOM;
    const ahead = (tailGap: number) => -2 * CAR_LENGTH - tailGap;
    const lit = { ...LANES_CLEAR, [side]: true };
    expect(warned(side, 30, 60, ahead(0))).toBe(true);
    expect(warned(side, 30, 60, ahead(on - 1))).toBe(true);
    expect(warned(side, 30, 60, ahead(on))).toBe(false);
    expect(warned(side, 30, 60, ahead(off - 1), lit)).toBe(true);
    expect(warned(side, 30, 60, ahead(off), lit)).toBe(false);
    expect(off - on).toBeGreaterThan(metres(5));
  });

  it("warns of a slower vehicle ahead that is changing into the lane from beyond it, and not while it stays there", () => {
    const wide = buildLevel(
      straightRoad({ lengthM: 2000, lanes: 5, limitKmh: 80 }),
    );
    const own = 2;
    const next = side === "left" ? 1 : 3;
    const far = side === "left" ? 0 : 4;
    const at = FROM + CAR_LENGTH + metres(10);
    const { level, state } = withNpcs(
      wide,
      startInLane(wide, { pos: FROM, lane: own, speed: kmh(60) }),
      [{ segmentId: 0, lane: far, pos: at, kmh: 30 }],
    );
    const moving = (to: number | null) => ({
      ...state,
      npcs: state.npcs.map((npc) => ({
        ...npc,
        laneChange:
          to === null ? null : { to, ticksLeft: 50, solidCrossed: false },
      })),
    });
    expect(laneWarning(level, moving(null), LANES_CLEAR)[side]).toBe(false);
    expect(laneWarning(level, moving(next), LANES_CLEAR)[side]).toBe(true);
  });

  it("never warns towards the other side", () => {
    const { level, state } = scene(side, 80, 40, 0);
    expect(laneWarning(level, state, LANES_CLEAR)[OTHER[side]]).toBe(false);
  });

  it("is silent across a solid line and where there is no lane", () => {
    const { level, state } = scene(side, 80, 40, 0);
    const boundary = Math.max(LANES[side].own, LANES[side].next);
    const barred = patchSegment(level, 0, {
      solid: [{ boundary, from: 0, to: metres(2000) }],
    });
    expect(laneWarning(barred, state, LANES_CLEAR)).toBe(LANES_CLEAR);

    const edge = side === "left" ? 0 : 2;
    const atEdge: RunState = {
      ...state,
      car: {
        ...state.car,
        place: { kind: "segment", id: 0, lane: edge, pos: FROM },
      },
      npcs: state.npcs.map((npc) => ({
        ...npc,
        place: { ...npc.place, lane: side === "left" ? -1 : 3 },
      })),
    };
    expect(laneWarning(level, atEdge, LANES_CLEAR)).toBe(LANES_CLEAR);
  });

  it("hands back the same value while nothing changes", () => {
    const { level, state } = scene(side, 80, 40, 0);
    const lit = laneWarning(level, state, LANES_CLEAR);
    expect(laneWarning(level, state, lit)).toBe(lit);
    expect(lit).not.toBe(LANES_CLEAR);
  });
});

function both(side: Side, behindKmh: number, ownKmh: number, gap: number) {
  const { level, state } = scene(side, behindKmh, ownKmh, gap);
  return [level, state, LANES_CLEAR] as const;
}

describe("brakingRoom", () => {
  it("is the ground the faster one needs beyond the slower one when both brake to a stop", () => {
    expect(brakingRoom(0, 0)).toBe(0);
    expect(brakingRoom(kmh(40), kmh(40))).toBe(0);
    expect(brakingRoom(kmh(30), kmh(60))).toBe(0);
    expect(brakingRoom(kmh(60), kmh(30)) / POS_PER_METRE).toBeCloseTo(17.36, 2);
    expect(brakingRoom(kmh(80), kmh(40)) / POS_PER_METRE).toBeCloseTo(30.86, 2);
    expect(brakingRoom(kmh(80), 0) / POS_PER_METRE).toBeCloseTo(41.15, 2);
  });
});
