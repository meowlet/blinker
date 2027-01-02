import { describe, expect, it } from "vitest";

import type { Connector, Level } from "@/game/sim/level";
import { CAR_CLEARANCE_MM } from "@/game/sim/tuning";

import { loadLevel } from "../index";
import { buildLevel } from "../build/build";
import { crossroads, roundabout } from "../src/fixtures";
import { broken } from "./testing";
import { ringExitErrors, turnErrors } from "./turns";

function pairOf(level: Level): { junction: number; pair: Connector[] } {
  for (const junction of level.junctions)
    for (const one of junction.connectors) {
      const two = junction.connectors.find(
        (other) =>
          other.id > one.id &&
          other.from === one.from &&
          other.to === one.to &&
          other.fromLane !== one.fromLane &&
          other.toLane !== one.toLane,
      );
      if (two) return { junction: junction.id, pair: [one, two] };
    }
  throw new Error("no two lanes that turn together");
}

function apart(gapMm: number): Level {
  return broken((level) => {
    const [one, two] = pairOf(level).pair;
    if (!one || !two) return;
    one.shape = [
      [0, 0],
      [0, 10_000],
    ];
    two.shape = [
      [gapMm, 2_000],
      [gapMm, 12_000],
    ];
  });
}

describe("two lanes that make the same turn side by side", () => {
  it("are accepted as the builder lays them, in the fixtures and in the test town", () => {
    expect(turnErrors(buildLevel(crossroads({ lights: true })))).toEqual([]);
    expect(turnErrors(loadLevel("test-town"))).toEqual([]);
  });

  it("are refused when their paths come closer than two cars can pass", () => {
    const level = apart(CAR_CLEARANCE_MM - 1);
    const { junction, pair } = pairOf(level);
    expect(turnErrors(level)).toContain(
      `junction ${junction}: connectors ${pair[0]?.id} and ${pair[1]?.id} turn side by side closer than two cars can pass`,
    );
  });

  it("are accepted at exactly the distance two cars need", () => {
    const level = apart(CAR_CLEARANCE_MM);
    const { junction } = pairOf(level);
    expect(
      turnErrors(level).filter((error) =>
        error.startsWith(`junction ${junction}:`),
      ),
    ).toEqual([]);
  });

  it("keep a whole lane between them through a turn back in the test town", () => {
    const town = loadLevel("test-town");
    const back = town.junctions.flatMap((junction) =>
      junction.connectors.filter(
        (one) => one.turn === "uturn" && one.fromLane === 1,
      ),
    );
    let pairs = 0;
    for (const outer of back) {
      const inner = town.junctions
        .flatMap((junction) => junction.connectors)
        .find(
          (one) =>
            one.turn === "uturn" &&
            one.from === outer.from &&
            one.fromLane === 0 &&
            one.toLane !== outer.toLane,
        );
      if (!inner) continue;
      pairs += 1;
      const gaps = outer.shape.map(([x, y]) =>
        Math.min(...inner.shape.map(([u, v]) => Math.hypot(x - u, y - v))),
      );
      expect(Math.min(...gaps)).toBeGreaterThan(3_400);
    }
    expect(pairs).toBeGreaterThan(2);
  });
});

describe("leaving a ring from its inner lane", () => {
  it("gives way to the outer lane that stays, in the fixture and in the test town", () => {
    expect(ringExitErrors(buildLevel(roundabout()))).toEqual([]);
    expect(ringExitErrors(loadLevel("test-town"))).toEqual([]);
    expect(ringExitErrors(buildLevel(crossroads()))).toEqual([]);
  });

  it("is refused when the way out no longer gives way to the lane it crosses", () => {
    const level = structuredClone(buildLevel(roundabout()));
    const junction = level.junctions.find((one) => one.roundabout);
    const out = junction?.connectors.find(
      (one) => one.turn === "right" && one.fromLane === 0,
    );
    if (!junction || !out) throw new Error("no way out of the inner lane");
    const [crossed] = out.yieldTo;
    out.yieldTo = [];
    expect(ringExitErrors(level)).toEqual([
      `junction ${junction.id}: connector ${out.id} leaves the ring across ${crossed} without giving way`,
    ]);
  });

  it("is refused when the crossing itself is missing, so that no give way was laid either", () => {
    const level = structuredClone(buildLevel(roundabout()));
    const junction = level.junctions.find((one) => one.roundabout);
    const out = junction?.connectors.find(
      (one) => one.turn === "right" && one.fromLane === 0,
    );
    if (!junction || !out) throw new Error("no way out of the inner lane");
    const [crossed] = out.yieldTo;
    out.yieldTo = [];
    out.conflicts = out.conflicts.filter((id) => id !== crossed);
    const across = `junction ${junction.id}: connector ${out.id} leaves the ring across ${crossed}`;
    expect(ringExitErrors(level)).toEqual([
      `${across} without giving way`,
      `${across} and the crossing is not recorded`,
    ]);
  });
});
