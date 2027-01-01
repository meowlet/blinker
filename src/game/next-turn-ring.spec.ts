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

  describe("entered from an arm the route does not come by", () => {
    const guide = ringRoute(level, 3);
    const leave = guide.at(-2) ?? -1;
    const round = [guide[1] ?? -1];
    for (let hops = 0; hops < 3; hops++) {
      const next = connectorsFrom(level, round.at(-1) ?? -1).find(
        (c) => level.segments[c.to]?.ring === true,
      );
      if (!next) throw new Error("the ring does not close");
      round.push(next.to);
    }
    const entries = level.segments
      .filter((s) => !s.ring && s.id !== start)
      .flatMap((s) =>
        connectorsFrom(level, s.id)
          .filter((c) => level.segments[c.to]?.ring === true)
          .slice(0, 1),
      );
    const stretches = (from: number) => {
      const at = round.indexOf(from);
      const to = round.indexOf(leave);
      return ((to - at + round.length) % round.length) + 1;
    };

    it("covers every other arm, each with its own number", () => {
      expect(entries).toHaveLength(3);
      expect(
        entries.map((c) => stretches(c.to)).toSorted((a, b) => a - b),
      ).toEqual([1, 2, 4]);
    });

    it.each(entries.map((entry) => [stretches(entry.to), entry] as const))(
      "reads exit %i on the approach, in the entry and on every stretch of ring",
      (exits, entry) => {
        const approach = nextTurn(level, guide, onRoad(level, entry.from));
        expect(approach).toMatchObject({
          turn: "roundabout",
          exit: exits,
          rejoin: true,
        });
        expect(nextTurn(level, guide, onLink(level, entry))?.exit).toBe(exits);
        const from = round.indexOf(entry.to);
        for (let k = 0; k < exits; k++) {
          const ring = round[(from + k) % round.length] ?? -1;
          const found = nextTurn(level, guide, onRoad(level, ring));
          expect(found?.exit).toBe(exits);
          expect(found?.last).toBe(k === exits - 1);
        }
      },
    );

    it("counts afresh from the stretch where the wanted exit was missed", () => {
      const [entry] = connectorsFrom(level, start);
      if (!entry) throw new Error("the approach does not reach the ring");
      nextTurn(level, guide, onLink(level, entry));
      const past = round[(round.indexOf(leave) + 1) % round.length] ?? -1;
      expect(nextTurn(level, guide, onRoad(level, past))?.exit).toBe(4);
      expect(nextTurn(level, guide, onRoad(level, guide[1] ?? -1))?.exit).toBe(
        4,
      );
      nextTurn(level, guide, atStart(level));
      expect(nextTurn(level, guide, onRoad(level, guide[1] ?? -1))?.exit).toBe(
        3,
      );
    });
  });
});
