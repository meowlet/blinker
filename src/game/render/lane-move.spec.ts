import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import { initialState, type Npc } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";
import { withNpcs } from "@/game/sim/testing";
import { LANE_CHANGE_TICKS, NPC_LANE_SIGNAL_TICKS } from "@/game/sim/tuning";
import { metres } from "@/game/sim/units";

import { aimedPose } from "./body-aim";
import { LANE_WIDTH_M, placePose, type Pose } from "./geometry";
import { laneMoveSide, laneMoveYaw, laneSignal } from "./lane-move";
import { MAX_YAW } from "./vehicle-look";

const road = buildLevel(straightRoad({ lanes: 2, limitKmh: 80 }));
const LEFT = 0;
const RIGHT = 1;
const AT = metres(100);

function rightOf(start: Pose, pose: Pose): number {
  return (
    (pose.x - start.x) * Math.sin(start.heading) -
    (pose.y - start.y) * Math.cos(start.heading)
  );
}

function changing(from: number, to: number, ticksLeft: number | null) {
  return {
    place: { kind: "segment" as const, id: 0, lane: from, pos: AT },
    via: null,
    laneChange:
      ticksLeft === null ? null : { to, ticksLeft, solidCrossed: false },
  };
}

function movedM(from: number, to: number, ticksLeft: number | null): number {
  const start = placePose(road, changing(from, to, null).place);
  const vehicle =
    ticksLeft === 0 ? changing(to, to, null) : changing(from, to, ticksLeft);
  const drawn = aimedPose(road, vehicle);
  return rightOf(start, drawn);
}

function heldUp() {
  const { level, state } = withNpcs(road, initialState(road), [
    { segmentId: 0, lane: RIGHT, pos: AT, kmh: 80, speedKmh: 40 },
    { segmentId: 0, lane: RIGHT, pos: AT + metres(25), kmh: 40 },
  ]);
  const seen: Npc[] = [];
  let now = state;
  for (let n = 0; n < NPC_LANE_SIGNAL_TICKS + LANE_CHANGE_TICKS + 60; n++) {
    now = step(level, now, []);
    const npc = now.npcs.find((other) => other.spawn === 0);
    if (npc) seen.push(npc);
  }
  return { level, seen };
}

describe("the drawn place of a vehicle changing lane", () => {
  it("starts in the lane it leaves and ends a lane width away", () => {
    expect(movedM(RIGHT, LEFT, LANE_CHANGE_TICKS)).toBeCloseTo(0);
    expect(movedM(RIGHT, LEFT, 0)).toBeCloseTo(-LANE_WIDTH_M);
    expect(movedM(LEFT, RIGHT, LANE_CHANGE_TICKS)).toBeCloseTo(0);
    expect(movedM(LEFT, RIGHT, 0)).toBeCloseTo(LANE_WIDTH_M);
  });

  it("moves one even step a tick, the same way throughout, mirrored for the other side", () => {
    const stride = LANE_WIDTH_M / LANE_CHANGE_TICKS;
    for (let left = LANE_CHANGE_TICKS; left > 0; left--) {
      const moved = movedM(LEFT, RIGHT, left - 1) - movedM(LEFT, RIGHT, left);
      expect(moved).toBeCloseTo(stride);
      expect(movedM(RIGHT, LEFT, left)).toBeCloseTo(-movedM(LEFT, RIGHT, left));
    }
  });

  it("keeps the heading of the road, leaving the angle to the yaw", () => {
    const settled = aimedPose(road, changing(RIGHT, LEFT, null));
    const midway = aimedPose(road, changing(RIGHT, LEFT, 30));
    expect(midway.heading).toBeCloseTo(settled.heading);
  });
});

describe("laneMoveYaw", () => {
  it("is straight with no change, at both ends of one and inside a junction", () => {
    expect(laneMoveYaw(road, changing(RIGHT, LEFT, null))).toBe(0);
    expect(
      laneMoveYaw(road, changing(RIGHT, LEFT, LANE_CHANGE_TICKS)),
    ).toBeCloseTo(0);
    expect(laneMoveYaw(road, changing(RIGHT, LEFT, 0))).toBeCloseTo(0);
    const inside = {
      place: { kind: "connector" as const, id: 0, junctionId: 0, pos: 0 },
      laneChange: { to: LEFT, ticksLeft: 30, solidCrossed: false },
    };
    expect(laneMoveYaw(road, inside)).toBe(0);
    expect(laneMoveSide(road, inside)).toBeNull();
  });

  it("turns into the move, most half way, mirrored for the other side", () => {
    expect(laneMoveYaw(road, changing(RIGHT, LEFT, 30))).toBeCloseTo(-MAX_YAW);
    expect(laneMoveYaw(road, changing(LEFT, RIGHT, 30))).toBeCloseTo(MAX_YAW);
    for (let left = LANE_CHANGE_TICKS; left >= 0; left--) {
      const toLeft = laneMoveYaw(road, changing(RIGHT, LEFT, left));
      expect(toLeft).toBeLessThanOrEqual(0);
      expect(toLeft).toBeCloseTo(
        -laneMoveYaw(road, changing(LEFT, RIGHT, left)),
      );
    }
  });

  it("rises to the middle of the change and falls after it", () => {
    const yaw = (left: number) =>
      laneMoveYaw(road, changing(LEFT, RIGHT, left));
    for (let left = LANE_CHANGE_TICKS; left > 0; left--) {
      const rising = left > LANE_CHANGE_TICKS / 2;
      if (rising) expect(yaw(left - 1)).toBeGreaterThan(yaw(left));
      else expect(yaw(left - 1)).toBeLessThan(yaw(left));
    }
  });
});

describe("laneSignal", () => {
  it("is off for a vehicle that neither intends nor makes a change", () => {
    expect(
      laneSignal(road, { ...changing(RIGHT, LEFT, null), laneIntent: null }),
    ).toBeNull();
  });

  it("shows the intended side before the move and the side of the move during it", () => {
    const intent = { side: "left" as const, ticksLeft: 12 };
    expect(
      laneSignal(road, { ...changing(RIGHT, LEFT, null), laneIntent: intent }),
    ).toBe("left");
    expect(
      laneSignal(road, { ...changing(RIGHT, LEFT, 40), laneIntent: null }),
    ).toBe("left");
    expect(
      laneSignal(road, { ...changing(LEFT, RIGHT, 40), laneIntent: null }),
    ).toBe("right");
    expect(
      laneSignal(road, { ...changing(LEFT, RIGHT, 40), laneIntent: intent }),
    ).toBe("right");
  });
});

describe("a held-up vehicle stepped by the simulation", () => {
  const { level, seen } = heldUp();
  const drawn = seen.map((npc) => aimedPose(level, npc));

  it("signals left on exactly the ticks it intends or makes the change", () => {
    const lit = seen.map((npc) => laneSignal(level, npc));
    const set = seen.map(
      (npc) => npc.laneIntent !== null || npc.laneChange !== null,
    );
    expect(lit.map((side) => side !== null)).toEqual(set);
    expect(new Set(lit)).toEqual(new Set(["left", null]));
    expect(lit.filter((side) => side === "left")).toHaveLength(
      NPC_LANE_SIGNAL_TICKS + LANE_CHANGE_TICKS,
    );
    expect(lit[0]).toBe("left");
    expect(lit.at(-1)).toBeNull();
  });

  it("is drawn in its lane at both ends and never jumps sideways between ticks", () => {
    const first = seen[0];
    const last = seen.at(-1);
    if (!first || !last) throw new Error("no vehicle");
    const sideways = drawn.map((pose) => rightOf(drawn[0] ?? pose, pose));
    expect(first.place).toMatchObject({ lane: RIGHT });
    expect(last.place).toMatchObject({ lane: LEFT });
    expect(last.laneChange).toBeNull();
    expect(sideways[0]).toBeCloseTo(0);
    expect(sideways.at(-1)).toBeCloseTo(-LANE_WIDTH_M);
    const settled = placePose(level, last.place);
    expect(drawn.at(-1)?.x).toBeCloseTo(settled.x);
    expect(drawn.at(-1)?.y).toBeCloseTo(settled.y);
    const stride = LANE_WIDTH_M / LANE_CHANGE_TICKS;
    for (let n = 1; n < sideways.length; n++) {
      const moved = (sideways[n] ?? 0) - (sideways[n - 1] ?? 0);
      expect(moved).toBeLessThanOrEqual(1e-9);
      expect(moved).toBeGreaterThanOrEqual(-stride - 1e-9);
    }
  });

  it("is angled only while it changes lane", () => {
    seen.forEach((npc) => {
      const yaw = laneMoveYaw(level, npc);
      if (npc.laneChange === null) expect(yaw).toBe(0);
      else expect(yaw).toBeLessThanOrEqual(0);
    });
  });
});
