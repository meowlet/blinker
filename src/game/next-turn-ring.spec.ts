import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { connectorsFrom } from "@/game/levels/build/testing";
import { roundabout } from "@/game/levels/src/fixtures";
import type { Level } from "@/game/sim/level";

import { nextTurn, turnHint } from "./next-turn";
import {
  atStart,
  exitIndex,
  lengthOf,
  metresOf,
  onLink,
  onRoad,
  ringRoute,
  withJunction,
} from "./testing-turns";

function aroundTo(level: Level, guide: readonly number[], from: number) {
  let total = 0;
  for (let n = from; n < guide.length - 2; n++) {
    const link = connectorsFrom(level, guide[n] ?? -1).find(
      (c) => c.to === guide[n + 1],
    );
    if (!link) throw new Error("the route breaks on the ring");
    total += link.length + lengthOf(level, link.to);
  }
  return total;
}

describe("nextTurn at a roundabout", () => {
  const level = buildLevel(roundabout());
  const start = level.start.segmentId;
  const toEntry = lengthOf(level, start) - level.start.pos;

  it.each([1, 2, 3])(
    "counts exit %i from the approach and measures to the way off",
    (exits) => {
      const guide = ringRoute(level, exits);
      expect(nextTurn(level, guide, atStart(level))).toEqual({
        turn: "roundabout",
        exit: exits,
        ordinal: null,
        distanceM: metresOf(toEntry + aroundTo(level, guide, 0)),
        reachM: metresOf(toEntry),
        last: false,
        press: null,
        rejoin: false,
      });
    },
  );

  it("keeps the exit number it gave at the entry all the way round", () => {
    const guide = ringRoute(level, 3);
    const rings = guide.slice(1, -1);
    expect(rings).toHaveLength(3);
    rings.forEach((ring, index) => {
      const found = nextTurn(level, guide, onRoad(level, ring));
      expect(found?.turn).toBe("roundabout");
      expect(found?.exit).toBe(3);
      expect(found?.last).toBe(index === rings.length - 1);
      expect(found?.distanceM).toBeCloseTo(
        metresOf(lengthOf(level, ring) + aroundTo(level, guide, index + 1)),
        6,
      );
    });
    const entry = connectorsFrom(level, start).find((c) => c.to === rings[0]);
    if (!entry) throw new Error("the approach does not reach the ring");
    const entering = nextTurn(level, guide, onLink(level, entry));
    expect(entering?.exit).toBe(3);
    expect(entering?.last).toBe(false);
  });

  it("says now only on the last stretch of ring before the wanted exit", () => {
    const guide = ringRoute(level, 2);
    const [first, last] = guide.slice(1, -1);
    if (first === undefined || last === undefined) throw new Error("ring");
    const atLine = onRoad(level, start, { pos: lengthOf(level, start) });
    expect(nextTurn(level, guide, atLine)?.reachM).toBe(0);
    expect(turnHint(nextTurn(level, guide, atLine))?.metres).toBeGreaterThan(0);
    const early = onRoad(level, first, { pos: lengthOf(level, first) });
    expect(turnHint(nextTurn(level, guide, early))?.metres).toBeGreaterThan(0);
    expect(turnHint(nextTurn(level, guide, onRoad(level, last)))?.metres).toBe(
      0,
    );
  });

  it("asks for the exit key on the last stretch and warns of one pressed too early", () => {
    const guide = ringRoute(level, 2);
    const [first, last] = guide.slice(1, -1);
    const off = guide.at(-1);
    if (first === undefined || last === undefined || off === undefined)
      throw new Error("ring");
    const early = connectorsFrom(level, first).find(
      (c) => level.segments[c.to]?.ring === false,
    );
    if (!early) throw new Error("the first stretch opens no exit");

    expect(nextTurn(level, guide, onRoad(level, first))?.press).toBeNull();
    const tooSoon = onRoad(level, first, {
      exit: exitIndex(level, first, early.to),
    });
    expect(nextTurn(level, guide, tooSoon)?.press).toBe("left");
    expect(turnHint(nextTurn(level, guide, tooSoon))?.onRoute).toBe(false);

    expect(nextTurn(level, guide, onRoad(level, last))?.press).toBe("right");
    const chosen = onRoad(level, last, { exit: exitIndex(level, last, off) });
    expect(nextTurn(level, guide, chosen)?.press).toBeNull();
  });

  it("does not count a stretch of ring that opens no exit", () => {
    const guide = ringRoute(level, 3);
    const first = guide[1] ?? -1;
    const junctionId = level.segments[first]?.to ?? -1;
    const closed = withJunction(level, junctionId, (junction) => ({
      ...junction,
      connectors: junction.connectors.map((c) =>
        c.from === first && level.segments[c.to]?.ring === false
          ? { ...c, from: -1 }
          : c,
      ),
    }));
    expect(nextTurn(closed, guide, atStart(closed))?.exit).toBe(2);
    expect(nextTurn(closed, guide, onRoad(closed, first))?.exit).toBe(2);
    expect(nextTurn(level, guide, atStart(level))?.exit).toBe(3);
  });

  it("is silent once the car is on the road it left by", () => {
    const guide = ringRoute(level, 1);
    const off = guide.at(-1) ?? -1;
    expect(nextTurn(level, guide, onRoad(level, off))).toBeNull();
  });
});
