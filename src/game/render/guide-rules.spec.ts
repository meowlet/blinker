import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels/index";
import { segmentOf } from "@/game/sim/level";
import { initialState, type Car } from "@/game/sim/run-state";
import { MKMH_PER_KMH, POS_PER_METRE } from "@/game/sim/units";

import {
  ARROW_WITHIN_M,
  CHEVRONS_UNDER_MKMH,
  CHEVRONS_WITHIN_M,
  guideFor,
  guideKey,
} from "./guide-rules";

const town = loadLevel("test-town");
const lit = town.junctions.find((junction) => junction.lights !== null);
const exits = lit?.exits.find((entry) => entry.to.length >= 3);
if (!lit || !exits) throw new Error("no lit junction with three exits");
const approach = segmentOf(town, exits.from);

function carAt(leftM: number, kmh: number, exit: number | null = 1): Car {
  return {
    ...initialState(town).car,
    place: {
      kind: "segment",
      id: approach.id,
      lane: 0,
      pos: approach.length - leftM * POS_PER_METRE,
    },
    speed: kmh * MKMH_PER_KMH,
    exit,
  };
}

describe("guideFor", () => {
  it("shows the arrow of the chosen exit only near the junction", () => {
    expect(guideFor(town, carAt(ARROW_WITHIN_M + 1, 50))?.arrow).toBe(false);
    expect(guideFor(town, carAt(ARROW_WITHIN_M - 1, 50))?.arrow).toBe(true);
    expect(guideFor(town, carAt(1, 50))?.taken?.from).toBe(approach.id);
    expect(ARROW_WITHIN_M).toBe(60);
  });

  it("marks the other exits only when close and slow", () => {
    const slow = CHEVRONS_UNDER_MKMH / MKMH_PER_KMH - 1;
    expect(guideFor(town, carAt(CHEVRONS_WITHIN_M + 1, slow))?.others).toEqual(
      [],
    );
    expect(
      guideFor(town, carAt(CHEVRONS_WITHIN_M - 1, slow + 1))?.others,
    ).toEqual([]);
    const guide = guideFor(town, carAt(CHEVRONS_WITHIN_M - 1, slow));
    expect(guide?.others.map(({ id }) => id)).toEqual(
      exits.to.filter(
        (id) => id !== guide?.taken?.to && id !== approach.oppositeId,
      ),
    );
    expect(guide?.others.length).toBeGreaterThanOrEqual(2);
    expect(guide?.others.map(({ id }) => id)).not.toContain(guide?.taken?.to);
    expect(CHEVRONS_WITHIN_M).toBe(40);
    expect(CHEVRONS_UNDER_MKMH).toBe(20_000);
  });

  it("marks every exit while none is chosen", () => {
    const guide = guideFor(town, carAt(10, 0, null));
    expect(guide?.taken).toBeNull();
    expect(guide?.others.map(({ id }) => id)).toEqual(
      exits.to.filter((id) => id !== approach.oppositeId),
    );
    expect(exits.to).toContain(approach.oppositeId);
  });

  it("has nothing to show inside the junction", () => {
    const car: Car = {
      ...carAt(1, 10),
      place: { kind: "connector", id: 0, junctionId: lit.id, pos: 0 },
    };
    expect(guideFor(town, car)).toBeNull();
    expect(guideKey(null, car)).toBe("none");
  });
});

describe("guideKey", () => {
  it("changes when the drawing must change and only then", () => {
    const key = (car: Car) => guideKey(guideFor(town, car), car);
    expect(key(carAt(30, 10))).toBe(key(carAt(20, 5)));
    expect(key(carAt(30, 10))).not.toBe(key(carAt(30, 30)));
    expect(key(carAt(30, 30))).not.toBe(key(carAt(70, 30)));
    expect(key(carAt(30, 10, 0))).not.toBe(key(carAt(30, 10, 1)));
  });
});
