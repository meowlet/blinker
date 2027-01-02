import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { connectorsFrom, fiveWay } from "@/game/levels/build/testing";
import { crossroads } from "@/game/levels/src/fixtures";
import { metres } from "@/game/sim/units";

import { nextTurn } from "./next-turn";
import {
  atStart,
  exitIndex,
  lengthOf,
  metresOf,
  onLink,
  onRoad,
  turning,
  twoRoadsInLine,
  withJunction,
} from "./testing-turns";

describe("nextTurn at a plain junction", () => {
  const level = buildLevel(crossroads());
  const start = level.start.segmentId;
  const toJunction = metresOf(lengthOf(level, start) - level.start.pos);

  it.each(["left", "right", "uturn"] as const)(
    "names a %s turn and the metres left to the junction",
    (turn) => {
      const onto = turning(level, start, turn).to;
      const guide = [start, onto];
      const chosen = exitIndex(level, start, onto);
      expect(nextTurn(level, guide, atStart(level, chosen))).toEqual({
        turn,
        exit: null,
        ordinal: null,
        distanceM: toJunction,
        reachM: toJunction,
        last: true,
        press: null,
        rejoin: false,
      });
      const later = nextTurn(
        level,
        guide,
        onRoad(level, start, { pos: level.start.pos + metres(40) }),
      );
      expect(later?.distanceM).toBeCloseTo(toJunction - 40, 6);
    },
  );

  it("says which way to press until the exit of the route is the chosen one", () => {
    const left = turning(level, start, "left").to;
    const right = turning(level, start, "right").to;
    const to = (onto: number, exit?: number | null) =>
      nextTurn(level, [start, onto], atStart(level, exit))?.press;
    expect(to(left)).toBe("left");
    expect(to(right)).toBe("right");
    expect(to(left, exitIndex(level, start, right))).toBe("left");
    expect(to(right, exitIndex(level, start, left))).toBe("right");
    expect(to(left, null)).toBe("either");
    expect(to(left, exitIndex(level, start, left))).toBeNull();
    expect(nextTurn(level, [start, left], atStart(level))?.turn).toBe("left");
  });

  it("is silent when the route goes straight on, unless another exit is chosen", () => {
    const ahead = turning(level, start, "straight").to;
    const right = turning(level, start, "right").to;
    const guide = [start, ahead];
    expect(nextTurn(level, guide, atStart(level))).toBeNull();
    expect(
      nextTurn(level, guide, atStart(level, exitIndex(level, start, right))),
    ).toEqual({
      turn: "straight",
      exit: null,
      ordinal: null,
      distanceM: toJunction,
      reachM: toJunction,
      last: true,
      press: "left",
      rejoin: false,
    });
  });

  it("is silent once the last turn has begun", () => {
    const left = turning(level, start, "left");
    expect(nextTurn(level, [start, left.to], onLink(level, left))).toBeNull();
    expect(
      nextTurn(level, [start, left.to], onRoad(level, left.to)),
    ).toBeNull();
  });

  it("keeps the turn after a junction crossed straight until the car is in that junction", () => {
    const ahead = turning(level, start, "straight");
    const back = turning(level, ahead.to, "uturn");
    const guide = [start, ahead.to, back.to];
    expect(nextTurn(level, guide, atStart(level))).toBeNull();
    const crossing = nextTurn(level, guide, onLink(level, ahead));
    expect(crossing?.turn).toBe("uturn");
    expect(crossing?.distanceM).toBeCloseTo(
      metresOf(ahead.length + lengthOf(level, ahead.to)),
      6,
    );
    expect(crossing?.press).toBeNull();
  });

  it("takes the legal connector of a pair, whichever is listed first", () => {
    const left = turning(level, start, "left");
    const junctionId = level.segments[start]?.to ?? -1;
    const decoy = withJunction(level, junctionId, (junction) => ({
      ...junction,
      connectors: junction.connectors.map((c, index) =>
        index === 0
          ? { ...left, id: c.id, legal: false, turn: "right" as const }
          : c,
      ),
    }));
    const first = decoy.junctions[junctionId]?.connectors[0];
    expect(first?.to).toBe(left.to);
    expect(first?.turn).toBe("right");
    expect(nextTurn(decoy, [start, left.to], atStart(decoy))?.turn).toBe(
      "left",
    );
  });
});

describe("nextTurn where the road only carries on", () => {
  const level = twoRoadsInLine();
  const [one, two] = level.guide;
  if (one === undefined || two === undefined) throw new Error("no guide");

  it("measures through a junction with no choice to the turn beyond it", () => {
    const through = connectorsFrom(level, one).find((c) => c.to === two);
    const back = turning(level, two, "uturn");
    if (!through) throw new Error("the two roads do not meet");
    const found = nextTurn(level, [one, two, back.to], atStart(level));
    expect(found?.turn).toBe("uturn");
    expect(found?.distanceM).toBeCloseTo(
      metresOf(
        lengthOf(level, one) -
          level.start.pos +
          through.length +
          lengthOf(level, two),
      ),
      6,
    );
  });
});

describe("nextTurn where two exits turn the same way", () => {
  const level = buildLevel(fiveWay());
  const start = level.start.segmentId;
  const lefts = connectorsFrom(level, start)
    .filter((c) => c.turn === "left" && c.fromLane === 0)
    .map((c) => c.to)
    .toSorted(
      (a, b) => exitIndex(level, start, a) - exitIndex(level, start, b),
    );

  it("numbers them from the left, in the order the arrow keys step", () => {
    expect(lefts).toHaveLength(2);
    lefts.forEach((onto, index) => {
      const found = nextTurn(level, [start, onto], atStart(level));
      expect(found?.turn).toBe("left");
      expect(found?.ordinal).toBe(index + 1);
    });
    const right = turning(level, start, "right").to;
    expect(nextTurn(level, [start, right], atStart(level))?.ordinal).toBeNull();
  });

  it("tells the two apart by the chosen exit", () => {
    const [sharp, gentle] = lefts;
    if (sharp === undefined || gentle === undefined) throw new Error("lefts");
    const wants = (onto: number, chosen: number) =>
      nextTurn(
        level,
        [start, onto],
        atStart(level, exitIndex(level, start, chosen)),
      )?.press;
    expect(wants(gentle, sharp)).toBe("right");
    expect(wants(sharp, gentle)).toBe("left");
    expect(wants(gentle, gentle)).toBeNull();
  });
});
