import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import {
  HINT_FROM_M,
  PICK_WITHIN_M,
  nextTurn,
  sameTurnHint,
  turnHint,
  type NextTurn,
} from "./next-turn";
import { routeBack } from "./route-back";
import {
  exitIndex,
  lengthOf,
  metresOf,
  onLink,
  onRoad,
  turning,
} from "./testing-turns";

describe("off the route", () => {
  const level = buildLevel(crossroads());
  const start = level.start.segmentId;
  const left = turning(level, start, "left");
  const right = turning(level, start, "right");
  const guide = [start, left.to];
  const deadEnd = turning(level, right.to, "uturn");
  const across = turning(level, deadEnd.to, "straight");

  it("finds the shortest way back and the rest of the route after it", () => {
    expect(across.to).toBe(left.to);
    expect(routeBack(level, guide, right.to)).toEqual([
      right.to,
      deadEnd.to,
      left.to,
    ]);
    const longer = [start, left.to, turning(level, left.to, "uturn").to];
    expect(routeBack(level, longer, deadEnd.to)).toEqual([
      deadEnd.to,
      ...longer.slice(1),
    ]);
  });

  it("searches a road once and hands back the same path after that", () => {
    expect(routeBack(level, guide, right.to)).toBe(
      routeBack(level, guide, right.to),
    );
    const other = [...guide];
    expect(routeBack(level, other, right.to)).not.toBe(
      routeBack(level, guide, right.to),
    );
  });

  it("keeps two levels apart when they share road ids and one route array", () => {
    const shut = {
      ...level,
      junctions: level.junctions.map((junction) => ({
        ...junction,
        connectors: junction.connectors.map((c) =>
          c.from === deadEnd.from && c.to === deadEnd.to
            ? { ...c, legal: false }
            : c,
        ),
      })),
    };
    const way = [right.to, deadEnd.to, left.to];
    const shared = [...guide];
    expect(routeBack(shut, shared, right.to)).toBeNull();
    expect(routeBack(level, shared, right.to)).toEqual(way);
    expect(routeBack(shut, shared, right.to)).toBeNull();

    const again = [...guide];
    expect(routeBack(level, again, right.to)).toEqual(way);
    expect(routeBack(shut, again, right.to)).toBeNull();
    expect(routeBack(level, again, right.to)).toEqual(way);
  });

  it("has no way back from a road that leads nowhere", () => {
    const cut = {
      ...level,
      junctions: level.junctions.map((j) => ({ ...j, connectors: [] })),
    };
    expect(routeBack(cut, guide, right.to)).toBeNull();
    expect(nextTurn(cut, guide, onRoad(cut, right.to))).toBeNull();
  });

  it("turns the car round at a dead end, however far that is", () => {
    const found = nextTurn(level, guide, onRoad(level, right.to, { exit: 0 }));
    expect(found).toEqual({
      turn: "uturn",
      exit: null,
      ordinal: null,
      distanceM: metresOf(lengthOf(level, right.to)),
      reachM: metresOf(lengthOf(level, right.to)),
      last: true,
      press: null,
      rejoin: true,
    });
    expect(found?.reachM).toBeGreaterThan(HINT_FROM_M);
    expect(turnHint(found)).toMatchObject({ turn: "uturn", rejoin: true });
    const unchosen = onRoad(level, right.to, { exit: null });
    expect(nextTurn(level, guide, unchosen)?.press).toBe("either");
  });

  it("points straight across a junction when that is the way back", () => {
    const ahead = nextTurn(level, guide, onRoad(level, deadEnd.to));
    expect(ahead).toMatchObject({
      turn: "straight",
      rejoin: true,
      press: null,
    });
    expect(ahead?.distanceM).toBeCloseTo(
      metresOf(lengthOf(level, deadEnd.to)),
      6,
    );
    const wrong = onRoad(level, deadEnd.to, {
      exit: exitIndex(level, deadEnd.to, turning(level, deadEnd.to, "left").to),
    });
    expect(nextTurn(level, guide, wrong)?.press).toBe("right");
  });

  it("follows the turns of the route again after the way back joins it", () => {
    const home = turning(level, left.to, "uturn");
    const longer = [start, left.to, home.to];
    expect(nextTurn(level, longer, onRoad(level, deadEnd.to))).toMatchObject({
      turn: "straight",
      rejoin: true,
    });
    const joining = nextTurn(level, longer, onLink(level, across));
    expect(joining).toMatchObject({ turn: "uturn", rejoin: false });
    expect(joining?.distanceM).toBeCloseTo(
      metresOf(across.length + lengthOf(level, left.to)),
      6,
    );
  });

  it("starts from the road a connector leads onto when that road is off the route", () => {
    const found = nextTurn(level, guide, onLink(level, right));
    expect(found).toMatchObject({ turn: "uturn", rejoin: true, press: null });
    expect(found?.distanceM).toBeCloseTo(
      metresOf(right.length + lengthOf(level, right.to)),
      6,
    );
  });
});

describe("turnHint", () => {
  const at = (distanceM: number, more: Partial<NextTurn> = {}): NextTurn => ({
    turn: "left",
    exit: null,
    ordinal: null,
    distanceM,
    reachM: distanceM,
    last: true,
    press: null,
    rejoin: false,
    ...more,
  });

  it("stays hidden until the turn is within reach and with no turn ahead", () => {
    expect(turnHint(null)).toBeNull();
    expect(turnHint(at(HINT_FROM_M + 0.1))).toBeNull();
    expect(turnHint(at(HINT_FROM_M + 0.1, { press: "left" }))).toBeNull();
    expect(turnHint(at(HINT_FROM_M))?.metres).toBe(150);
    expect(turnHint(at(400, { rejoin: true }))?.metres).toBe(400);
  });

  it("shows the distance in steps of 10 m and says now under 15 m", () => {
    expect(turnHint(at(124.9))?.metres).toBe(120);
    expect(turnHint(at(125))?.metres).toBe(130);
    expect(turnHint(at(15))?.metres).toBe(20);
    expect(turnHint(at(14.9))?.metres).toBe(0);
    expect(turnHint(at(0))?.metres).toBe(0);
  });

  it("measures a roundabout to its exit but opens at the distance to its entry", () => {
    const ring = { turn: "roundabout", exit: 2, last: false } as const;
    expect(turnHint(at(220, { ...ring, reachM: 151 }))).toBeNull();
    expect(turnHint(at(220, { ...ring, reachM: 150 }))?.metres).toBe(220);
    expect(turnHint(at(4, { ...ring, reachM: 0 }))?.metres).toBe(10);
    expect(turnHint(at(30, { ...ring, last: true }))?.metres).toBe(0);
  });

  it("carries the chosen exit, the ordinal and the way back to the plate", () => {
    expect(turnHint(at(50, { ordinal: 2 }))).toEqual({
      turn: "left",
      exit: null,
      ordinal: 2,
      metres: 50,
      onRoute: true,
      press: null,
      rejoin: false,
    });
    expect(turnHint(at(50, { press: "right", rejoin: true }))).toMatchObject({
      onRoute: false,
      press: "right",
      rejoin: true,
    });
  });

  it("asks for the exit key only within 60 m of the decision, and always on the way back", () => {
    const wrong = { press: "left" } as const;
    expect(turnHint(at(PICK_WITHIN_M + 0.1, wrong))).toMatchObject({
      onRoute: false,
      press: null,
    });
    expect(turnHint(at(PICK_WITHIN_M, wrong))).toMatchObject({
      onRoute: false,
      press: "left",
    });
    expect(turnHint(at(400, { ...wrong, rejoin: true }))?.press).toBe("left");
    const ring = { turn: "roundabout", exit: 2 } as const;
    const early = at(120, { ...ring, last: false, reachM: 30, press: "left" });
    expect(turnHint(early)?.press).toBe("left");
    const last = at(30, { ...ring, last: true, press: "right" });
    expect(turnHint(last)?.press).toBe("right");
    expect(turnHint(at(30))?.press).toBeNull();
  });

  it("changes only when something the plate shows changes", () => {
    const same = (a: NextTurn | null, b: NextTurn | null) =>
      sameTurnHint(turnHint(a), turnHint(b));
    expect(same(at(118), at(115.1))).toBe(true);
    expect(same(at(115.1), at(114.9))).toBe(false);
    expect(same(at(200), null)).toBe(true);
    expect(same(at(100), null)).toBe(false);
    expect(same(at(100), at(100, { press: "left" }))).toBe(false);
    expect(same(at(50), at(50, { press: "left" }))).toBe(false);
    expect(same(at(100), at(100, { ordinal: 2 }))).toBe(false);
    expect(same(at(100), at(100, { rejoin: true }))).toBe(false);
    expect(same(at(100), at(100, { turn: "right" }))).toBe(false);
    const ring = { turn: "roundabout", last: false } as const;
    expect(
      same(at(30, { ...ring, exit: 2 }), at(30, { ...ring, exit: 1 })),
    ).toBe(false);
  });
});
