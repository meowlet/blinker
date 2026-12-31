import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import type { Body } from "./collision";
import { standsFirst } from "./gates";
import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import { lightAt } from "./lights";
import { CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { metres } from "./units";

const lit = buildLevel(crossroads({ lights: true }));
const unlit = buildLevel(crossroads());
const SOUTH_IN = 0;
const WEST_IN = 3;
const LEFT_FROM_NORTH = 17;
const STRAIGHT = 2;
const RIGHT = 3;
const GREEN = 0;

function standing(
  level: Level,
  id: number,
  back: number,
  o: Partial<Body> = {},
): Body {
  const pos = segmentOf(level, id).length - back;
  return {
    place: { kind: "segment", id, lane: 0, pos },
    speed: 0,
    exit: STRAIGHT,
    ...o,
  };
}

function waitsFor(level: Level, others: (Body | undefined)[], tick = GREEN) {
  const centre = junctionOf(level, 0);
  const turn = connectorOf(centre, LEFT_FROM_NORTH);
  return standsFirst(level, centre, turn, [undefined, ...others], 0, tick);
}

describe("a vehicle that turns left at a green light", () => {
  it("waits for one that stands first at the opposite line and goes straight on or right", () => {
    expect(lightAt(junctionOf(lit, 0), SOUTH_IN, GREEN)).toBe("green");
    expect(waitsFor(lit, [standing(lit, SOUTH_IN, 0)])).toBe(true);
    expect(waitsFor(lit, [standing(lit, SOUTH_IN, 0, { exit: RIGHT })])).toBe(
      true,
    );
    expect(waitsFor(lit, [standing(lit, SOUTH_IN, 0, { exit: null })])).toBe(
      true,
    );
  });

  it("does not wait for one that turns left itself", () => {
    expect(waitsFor(lit, [standing(lit, SOUTH_IN, 0, { exit: 1 })])).toBe(
      false,
    );
  });

  it("waits for one up to a car and a gap back from its line, moving or not", () => {
    const reach = CAR_LENGTH + FOLLOW_GAP;
    expect(waitsFor(lit, [standing(lit, SOUTH_IN, reach)])).toBe(true);
    expect(waitsFor(lit, [standing(lit, SOUTH_IN, reach + 1)])).toBe(false);
    expect(
      waitsFor(lit, [standing(lit, SOUTH_IN, reach, { speed: 500 })]),
    ).toBe(true);
  });

  it("does not wait for one behind another vehicle in its lane", () => {
    const second = standing(lit, SOUTH_IN, metres(6));
    const first = standing(lit, SOUTH_IN, 0, { exit: 1 });
    expect(waitsFor(lit, [second])).toBe(true);
    expect(waitsFor(lit, [second, first])).toBe(false);
    const beside = { ...first, place: { ...first.place, lane: 1 } };
    expect(waitsFor(lit, [second, beside])).toBe(true);
  });

  it("does not wait for one whose light is red", () => {
    const turn = connectorOf(junctionOf(lit, 0), LEFT_FROM_NORTH);
    const across = connectorOf(junctionOf(lit, 0), 10);
    expect(across).toMatchObject({ from: WEST_IN, turn: "straight" });
    expect(turn.yieldTo).toContain(across.id);
    expect(lightAt(junctionOf(lit, 0), WEST_IN, GREEN)).toBe("red");
    expect(waitsFor(lit, [standing(lit, WEST_IN, 0)])).toBe(false);
    expect(lightAt(junctionOf(lit, 0), WEST_IN, 660)).toBe("green");
    expect(waitsFor(lit, [standing(lit, WEST_IN, 0)], 660)).toBe(true);
  });

  it("does not wait for one on a road that leads elsewhere", () => {
    expect(waitsFor(lit, [standing(lit, 4, 0)])).toBe(false);
  });
});

describe("a vehicle that turns left where there are no lights", () => {
  it("does not wait for a standing vehicle", () => {
    expect(waitsFor(unlit, [standing(unlit, SOUTH_IN, 0)])).toBe(false);
  });
});
