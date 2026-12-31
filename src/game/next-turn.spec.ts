import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { connectorsFrom } from "@/game/levels/build/testing";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";
import type { Connector, Level, Turn } from "@/game/sim/level";
import type { Place } from "@/game/sim/run-state";
import { POS_PER_METRE, metres } from "@/game/sim/units";

import {
  HINT_FROM_M,
  nextTurn,
  sameTurnHint,
  turnHint,
  type NextTurn,
} from "./next-turn";

function onStart(level: Level, pos = level.start.pos): Place {
  return { kind: "segment", id: level.start.segmentId, lane: 0, pos };
}

function turning(level: Level, turn: Turn): Connector {
  const connector = connectorsFrom(level, level.start.segmentId).find(
    (c) => c.turn === turn && c.legal,
  );
  if (!connector) throw new Error(`the start road has no ${turn} turn`);
  return connector;
}

function lengthOf(level: Level, segmentId: number): number {
  const segment = level.segments[segmentId];
  if (!segment) throw new Error(`no segment ${segmentId}`);
  return segment.length;
}

function ringRoute(level: Level, exits: number): number[] {
  const guide = [level.start.segmentId];
  let passed = 0;
  for (let hops = 0; hops < 20; hops++) {
    const at = guide.at(-1) ?? -1;
    const leaving = connectorsFrom(level, at);
    const off = leaving.find((c) => level.segments[c.to]?.ring === false);
    const stay = leaving.find((c) => level.segments[c.to]?.ring === true);
    if (off) passed += 1;
    if (off && passed === exits) return [...guide, off.to];
    if (!stay) break;
    guide.push(stay.to);
  }
  throw new Error(`the ring has no exit ${exits}`);
}

describe("nextTurn at a plain junction", () => {
  const level = buildLevel(crossroads());
  const start = level.start.segmentId;

  it.each(["left", "right", "uturn"] as const)(
    "names a %s turn and the metres left to the junction",
    (turn) => {
      const guide = [start, turning(level, turn).to];
      const from = nextTurn(level, guide, onStart(level));
      expect(from).toEqual({
        turn,
        exit: null,
        distanceM: (lengthOf(level, start) - level.start.pos) / POS_PER_METRE,
      });

      const later = nextTurn(
        level,
        guide,
        onStart(level, level.start.pos + metres(40)),
      );
      expect(later?.distanceM).toBeCloseTo((from?.distanceM ?? 0) - 40, 6);
    },
  );

  it("is silent when the route goes straight on, and once the turn has begun", () => {
    const ahead = turning(level, "straight");
    expect(nextTurn(level, [start, ahead.to], onStart(level))).toBeNull();

    const left = turning(level, "left");
    const junctionId = level.segments[start]?.to ?? -1;
    const inTurn: Place = {
      kind: "connector",
      id: left.id,
      junctionId,
      pos: 0,
    };
    expect(nextTurn(level, [start, left.to], inTurn)).toBeNull();
    expect(
      nextTurn(level, [start, left.to], {
        kind: "segment",
        id: left.to,
        lane: 0,
        pos: 0,
      }),
    ).toBeNull();
  });

  it("is silent on a road that is not on the route", () => {
    const left = turning(level, "left");
    const right = turning(level, "right");
    const offRoute: Place = { kind: "segment", id: right.to, lane: 0, pos: 0 };
    expect(nextTurn(level, [start, left.to], offRoute)).toBeNull();
    const wrongTurn: Place = {
      kind: "connector",
      id: right.id,
      junctionId: level.segments[start]?.to ?? -1,
      pos: 0,
    };
    expect(nextTurn(level, [start, left.to, right.to], wrongTurn)).toBeNull();
  });

  it("measures through a junction crossed straight to the turn after it", () => {
    const ahead = turning(level, "straight");
    const back = connectorsFrom(level, ahead.to).find(
      (c) => c.turn === "uturn",
    );
    if (!back) throw new Error("the far end has no way back");
    const guide = [start, ahead.to, back.to];
    const expected =
      (lengthOf(level, start) -
        level.start.pos +
        ahead.length +
        lengthOf(level, ahead.to)) /
      POS_PER_METRE;
    expect(nextTurn(level, guide, onStart(level))).toEqual({
      turn: "uturn",
      exit: null,
      distanceM: expected,
    });
    const crossing: Place = {
      kind: "connector",
      id: ahead.id,
      junctionId: level.segments[start]?.to ?? -1,
      pos: 0,
    };
    expect(nextTurn(level, guide, crossing)?.distanceM).toBeCloseTo(
      expected - (lengthOf(level, start) - level.start.pos) / POS_PER_METRE,
      6,
    );
  });
});

describe("nextTurn at a roundabout", () => {
  const level = buildLevel(roundabout());
  const start = level.start.segmentId;

  it.each([1, 2, 3])("counts exit %i from the approach", (exits) => {
    const guide = ringRoute(level, exits);
    expect(nextTurn(level, guide, onStart(level))).toEqual({
      turn: "roundabout",
      exit: exits,
      distanceM: (lengthOf(level, start) - level.start.pos) / POS_PER_METRE,
    });
  });

  it("counts down the exits left while on the ring, measured to the way off", () => {
    const guide = ringRoute(level, 2);
    const first = guide[1] ?? -1;
    const last = guide.at(-2) ?? -1;
    expect(first).not.toBe(last);

    const entered = nextTurn(level, guide, {
      kind: "segment",
      id: first,
      lane: 0,
      pos: 0,
    });
    expect(entered?.turn).toBe("roundabout");
    expect(entered?.exit).toBe(2);
    expect(entered?.distanceM).toBeGreaterThan(
      lengthOf(level, first) / POS_PER_METRE,
    );

    expect(
      nextTurn(level, guide, { kind: "segment", id: last, lane: 0, pos: 0 }),
    ).toEqual({
      turn: "roundabout",
      exit: 1,
      distanceM: lengthOf(level, last) / POS_PER_METRE,
    });
  });

  it("is silent once the car is on the road it left by", () => {
    const guide = ringRoute(level, 1);
    const off = guide.at(-1) ?? -1;
    expect(
      nextTurn(level, guide, { kind: "segment", id: off, lane: 0, pos: 0 }),
    ).toBeNull();
  });
});

describe("turnHint", () => {
  const at = (distanceM: number): NextTurn => ({
    turn: "left",
    exit: null,
    distanceM,
  });

  it("stays hidden until the turn is within reach and with no turn ahead", () => {
    expect(turnHint(null)).toBeNull();
    expect(turnHint(at(HINT_FROM_M + 0.1))).toBeNull();
    expect(turnHint(at(HINT_FROM_M))?.metres).toBe(150);
  });

  it("shows the distance in steps of 10 m and says now under 15 m", () => {
    expect(turnHint(at(124.9))?.metres).toBe(120);
    expect(turnHint(at(125))?.metres).toBe(130);
    expect(turnHint(at(15))?.metres).toBe(20);
    expect(turnHint(at(14.9))?.metres).toBe(0);
    expect(turnHint(at(0))?.metres).toBe(0);
  });

  it("changes only when the shown step changes", () => {
    expect(sameTurnHint(turnHint(at(118)), turnHint(at(115.1)))).toBe(true);
    expect(sameTurnHint(turnHint(at(115.1)), turnHint(at(114.9)))).toBe(false);
    expect(sameTurnHint(turnHint(at(200)), turnHint(null))).toBe(true);
    expect(sameTurnHint(turnHint(at(100)), null)).toBe(false);
    expect(
      sameTurnHint(
        { turn: "roundabout", exit: 2, metres: 30 },
        { turn: "roundabout", exit: 1, metres: 30 },
      ),
    ).toBe(false);
  });
});
