import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { connectorsFrom } from "@/game/levels/build/testing";
import { roundabout } from "@/game/levels/src/fixtures";
import { initialState } from "@/game/sim/run-state";

import { nextTurn, trackTurnEntry, type Driver } from "./next-turn";
import { trackRingEntry } from "./next-turn-ring";
import { atStart, onLink, onRoad, ringRoute } from "./testing-turns";

describe("the ring entry", () => {
  const level = buildLevel(roundabout());
  const start = level.start.segmentId;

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

    function follow(drivers: readonly Driver[]): (number | null)[] {
      let entry: number | undefined;
      return drivers.map((driver) => {
        entry = trackTurnEntry(level, guide, driver, entry);
        return nextTurn(level, guide, driver, entry)?.exit ?? null;
      });
    }
    const roundFrom = (ring: number, length: number) =>
      Array.from(
        { length },
        (_, k) => round[(round.indexOf(ring) + k) % round.length] ?? -1,
      );

    it.each(entries.map((entry) => [stretches(entry.to), entry] as const))(
      "reads exit %i on the approach, in the entry and on every stretch of ring",
      (exits, entry) => {
        const approach = nextTurn(level, guide, onRoad(level, entry.from));
        expect(approach).toMatchObject({
          turn: "roundabout",
          exit: exits,
          rejoin: true,
        });
        const rings = roundFrom(entry.to, exits);
        const read = follow([
          onRoad(level, entry.from),
          onLink(level, entry),
          ...rings.map((ring) => onRoad(level, ring)),
        ]);
        expect(read).toEqual(Array.from(read, () => exits));
        const last = rings.at(-1) ?? -1;
        expect(
          nextTurn(level, guide, onRoad(level, last), entry.to)?.last,
        ).toBe(true);
      },
    );

    it("holds the number of the whole ring from a missed exit until that exit comes round again", () => {
      const [entry] = connectorsFrom(level, start);
      if (!entry) throw new Error("the approach does not reach the ring");
      const past = round[(round.indexOf(leave) + 1) % round.length] ?? -1;
      const read = follow([
        atStart(level),
        onLink(level, entry),
        ...roundFrom(entry.to, 3).map((ring) => onRoad(level, ring)),
        ...roundFrom(past, 4).map((ring) => onRoad(level, ring)),
      ]);
      expect(read).toEqual([3, 3, 3, 3, 3, 4, 4, 4, 4]);
      expect(trackTurnEntry(level, guide, onRoad(level, past), entry.to)).toBe(
        past,
      );
      expect(
        trackTurnEntry(level, guide, onRoad(level, guide[1] ?? -1), past),
      ).toBe(past);
      expect(trackTurnEntry(level, guide, atStart(level), past)).toBe(
        undefined,
      );
    });
  });

  describe("trackRingEntry", () => {
    const [entry] = connectorsFrom(level, start);
    if (!entry) throw new Error("the approach does not reach the ring");
    const onward = connectorsFrom(level, entry.to).find(
      (c) => level.segments[c.to]?.ring === true,
    );
    const off = connectorsFrom(level, entry.to).find(
      (c) => level.segments[c.to]?.ring === false,
    );
    if (!onward || !off) throw new Error("the ring stretch has no way on");

    it("is empty on a road and on the way off the ring", () => {
      expect(trackRingEntry(level, atStart(level), undefined)).toBeUndefined();
      expect(trackRingEntry(level, atStart(level), entry.to)).toBeUndefined();
      expect(trackRingEntry(level, onLink(level, off), entry.to)).toBe(
        undefined,
      );
    });

    it("takes the stretch the entry leads onto and holds it round the ring", () => {
      expect(trackRingEntry(level, onLink(level, entry), undefined)).toBe(
        entry.to,
      );
      expect(trackRingEntry(level, onLink(level, entry), 99)).toBe(entry.to);
      expect(trackRingEntry(level, onRoad(level, entry.to), entry.to)).toBe(
        entry.to,
      );
      expect(trackRingEntry(level, onLink(level, onward), entry.to)).toBe(
        entry.to,
      );
      expect(trackRingEntry(level, onRoad(level, onward.to), entry.to)).toBe(
        entry.to,
      );
      expect(trackRingEntry(level, onRoad(level, onward.to), undefined)).toBe(
        onward.to,
      );
    });

    it("is cleared by a restart in the middle of the ring", () => {
      const midRing = trackRingEntry(level, onRoad(level, onward.to), entry.to);
      expect(midRing).toBe(entry.to);
      expect(
        trackRingEntry(level, initialState(level).car, midRing),
      ).toBeUndefined();
    });

    it("is not shared by two games on the same level", () => {
      const guide = ringRoute(level, 3);
      const other = level.segments
        .filter((s) => !s.ring && s.id !== start)
        .flatMap((s) => connectorsFrom(level, s.id))
        .find((c) => c.to === guide[2]);
      if (!other) throw new Error("no arm enters at the second stretch");
      const first = trackRingEntry(level, onLink(level, entry), undefined);
      const second = trackRingEntry(level, onLink(level, other), undefined);
      const shared = onRoad(level, other.to);
      expect(
        nextTurn(level, guide, shared, trackRingEntry(level, shared, first))
          ?.exit,
      ).toBe(3);
      expect(
        nextTurn(level, guide, shared, trackRingEntry(level, shared, second))
          ?.exit,
      ).toBe(2);
      expect(nextTurn(level, guide, shared, first)?.exit).toBe(3);
    });
  });
});
