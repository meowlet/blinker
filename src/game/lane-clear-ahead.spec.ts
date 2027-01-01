import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import type { Side } from "@/game/sim/rules";
import { startInLane, withNpcs } from "@/game/sim/testing";
import { CAR_LENGTH } from "@/game/sim/tuning";
import { kmh, metres } from "@/game/sim/units";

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
const OWN = 1;
const NEXT: Record<Side, number> = { left: 0, right: 2 };

function warned(
  side: Side,
  otherKmh: number,
  ownKmh: number,
  gap: number,
  before = LANES_CLEAR,
): boolean {
  const { level, state } = withNpcs(
    road,
    startInLane(road, { pos: FROM, lane: OWN, speed: kmh(ownKmh) }),
    [
      {
        segmentId: 0,
        lane: NEXT[side],
        pos: FROM - CAR_LENGTH - gap,
        kmh: otherKmh,
      },
    ],
  );
  return laneWarning(level, state, before)[side];
}

describe.each(["left", "right"] as const)("the lane to the %s", (side) => {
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
});
