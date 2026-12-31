import { describe, expect, it } from "vitest";

import type { Junction, Level } from "@/game/sim/level";
import { seconds } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { crossroads } from "../src/fixtures";
import { buildLevel } from "./build";
import type { LevelSource } from "./source";
import { fiveWay } from "./testing";

function centreOf(level: Level): Junction {
  const junction = level.junctions[0];
  if (!junction) throw new Error("no centre junction");
  return junction;
}

function timed(
  source: LevelSource,
  lightSeconds: { green: number; yellow: number },
): LevelSource {
  return {
    ...source,
    nodes: source.nodes.map((node) =>
      node.control === "lights" ? { ...node, lightSeconds } : node,
    ),
  };
}

function nonRedAt(junction: Junction, segmentId: number, tick: number) {
  const phase = junction.lights?.phases.find((p) => p.segmentId === segmentId);
  if (!phase) throw new Error(`segment ${segmentId} has no phase`);
  const cycle = phase.green + phase.yellow + phase.red;
  const at = (((tick - phase.offset) % cycle) + cycle) % cycle;
  return at < phase.green + phase.yellow;
}

describe("traffic lights", () => {
  it("groups opposite arms of a crossroads into two groups of 8/3/11", () => {
    const cross = buildLevel(crossroads({ lights: true }));
    const first = { offset: 0, green: 480, yellow: 180, red: 660 };
    const second = { offset: 660, green: 480, yellow: 180, red: 660 };
    expect(centreOf(cross).lights).toEqual({
      offset: 0,
      phases: [
        { segmentId: 0, ...first },
        { segmentId: 3, ...second },
        { segmentId: 5, ...first },
        { segmentId: 7, ...second },
      ],
    });
    expect(cross.junctions.slice(1).every((j) => j.lights === null)).toBe(true);
    expect(buildLevel(crossroads()).junctions[0]?.lights).toBeNull();
  });

  it("derives red from the green and yellow of the other groups", () => {
    const level = buildLevel(
      timed(crossroads({ lights: true }), { green: 10, yellow: 3 }),
    );
    const times = { green: seconds(10), yellow: seconds(3), red: seconds(13) };
    expect(centreOf(level).lights?.phases.slice(0, 2)).toEqual([
      { segmentId: 0, offset: 0, ...times },
      { segmentId: 3, offset: seconds(13), ...times },
    ]);
  });

  it("opens a new group for an arm that is not opposite a whole group", () => {
    const level = buildLevel(fiveWay());
    const times = { green: 180, yellow: 180, red: 1080 };
    expect(centreOf(level).lights?.phases).toEqual([
      { segmentId: 0, offset: 0, ...times },
      { segmentId: 3, offset: 0, ...times },
      { segmentId: 5, offset: 360, ...times },
      { segmentId: 7, offset: 720, ...times },
      { segmentId: 9, offset: 1080, ...times },
    ]);
    expect(validateLevel(level)).toEqual([]);
  });

  it("never shows two conflicting arms of different groups a light that is not red", () => {
    for (const source of [crossroads({ lights: true }), fiveWay()]) {
      const junction = centreOf(buildLevel(source));
      const phases = junction.lights?.phases ?? [];
      const cycles = phases.map((p) => p.green + p.yellow + p.red);
      const cycle = cycles[0] ?? 0;
      expect(cycle).toBeGreaterThan(0);
      expect(cycles.every((length) => length === cycle)).toBe(true);
      const offsetOf = (segmentId: number): number | undefined =>
        phases.find((p) => p.segmentId === segmentId)?.offset;
      const clashing = new Map<string, [number, number]>();
      for (const a of junction.connectors)
        for (const id of a.conflicts) {
          const b = junction.connectors[id];
          if (b && offsetOf(a.from) !== offsetOf(b.from))
            clashing.set(`${a.from}/${b.from}`, [a.from, b.from]);
        }
      expect(clashing.size).toBeGreaterThan(0);
      for (const [a, b] of clashing.values()) {
        for (let tick = 0; tick < cycle; tick++)
          expect(
            nonRedAt(junction, a, tick) && nonRedAt(junction, b, tick),
          ).toBe(false);
      }
    }
  });
});
