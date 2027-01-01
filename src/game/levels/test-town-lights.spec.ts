import { beforeAll, describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import { loadLevel } from "./index";
import { testTownSource } from "./src/test-town";

const town = loadLevel("test-town");
const RUNNER: Habits = { ...LAWFUL, lights: false };
const LIGHT_FINES = ["RED_LIGHT", "YELLOW_LIGHT"];
const STEP_S = 0.5;
const CYCLE = Math.max(
  ...town.junctions.flatMap(({ lights }) =>
    (lights?.phases ?? []).map((p) => p.green + p.yellow + p.red),
  ),
);

function lightsFrom(startS: number): Level {
  return buildLevel({
    ...testTownSource,
    nodes: testTownSource.nodes.map((node) =>
      node.lightSeconds
        ? { ...node, lightSeconds: { ...node.lightSeconds, startS } }
        : node,
    ),
  });
}

function judged(level: Level, habits: Habits) {
  const flight = fly(level, (state) => pilot(level, state, habits));
  return {
    status: flight.end.status,
    ticks: flight.end.tick,
    ms: scoreRun(level, flight.end).totalMs,
    codes: [...new Set(flight.log.map((line) => line.split(" ")[1] ?? ""))],
  };
}

type Row = {
  startS: number;
  world: "busy" | "empty";
  kept: ReturnType<typeof judged>;
  run: ReturnType<typeof judged>;
};

describe("the light of the test town, started at every half second of its round", () => {
  const rows: Row[] = [];
  const steps = Math.ceil(CYCLE / seconds(STEP_S));

  beforeAll(() => {
    for (let n = 0; n < steps; n += 1) {
      const busy = lightsFrom(n * STEP_S);
      const worlds = { busy, empty: { ...busy, traffic: [] } };
      for (const world of ["busy", "empty"] as const)
        rows.push({
          startS: n * STEP_S,
          world,
          kept: judged(worlds[world], LAWFUL),
          run: judged(worlds[world], RUNNER),
        });
    }
  }, 480_000);

  const fined = (world: Row["world"]) =>
    rows.filter((row) => row.world === world && row.run.codes.length > 0);

  it("never fines a driver who keeps the rules", () => {
    expect(rows).toHaveLength(2 * steps);
    expect(
      rows.filter(
        ({ kept, run }) =>
          kept.status !== "delivered" || run.status !== "delivered",
      ),
    ).toEqual([]);
    expect(rows.filter((row) => row.kept.codes.length > 0)).toEqual([]);
  });

  it("fines a driver who runs it for the light alone, and never lets that driver gain", () => {
    const other = rows.filter((row) =>
      row.run.codes.some((code) => !LIGHT_FINES.includes(code)),
    );
    const gained = rows.filter(
      (row) => row.run.codes.length > 0 && row.run.ms <= row.kept.ms,
    );
    expect(other).toEqual([]);
    expect(gained).toEqual([]);
  });

  it("changes the time of a driver who keeps the rules by less than 8 seconds", () => {
    const lawful = rows
      .filter((row) => row.world === "busy")
      .map((row) => row.kept.ticks);
    expect(lawful).toHaveLength(steps);
    expect(Math.max(...lawful) - Math.min(...lawful)).toBeLessThan(seconds(8));
  });

  it("fines the runner at 10 or more of those starts with traffic and 12 or more without", () => {
    expect(fined("busy").length).toBeGreaterThanOrEqual(10);
    expect(fined("empty").length).toBeGreaterThanOrEqual(12);
  });
});
