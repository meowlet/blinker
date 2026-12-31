import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { defaultExit } from "./exits";
import { segmentOf, type Level } from "./level";
import { lightAt } from "./lights";
import { initialState } from "./run-state";
import { step } from "./step";
import { withNpcs } from "./testing";
import { BRAKE_MAX } from "./tuning";
import { metres } from "./units";

type Approach = {
  name: string;
  level: Level;
  segmentId: number;
  onset: number;
};

function approachesOf(name: string, level: Level): Approach[] {
  const quiet = { ...level, traffic: [], crossings: [] };
  return quiet.junctions.flatMap((junction) =>
    (junction.lights?.phases ?? []).map((phase) => ({
      name: `${name}, segment ${phase.segmentId}`,
      level: quiet,
      segmentId: phase.segmentId,
      onset: (junction.lights?.offset ?? 0) + phase.offset + phase.green,
    })),
  );
}

function arrive(o: Approach, awayM: number, speedKmh: number) {
  const { level, segmentId, onset } = o;
  const road = segmentOf(level, segmentId);
  const junction = level.junctions[road.to];
  const placed = withNpcs(level, { ...initialState(level), tick: onset }, [
    {
      segmentId,
      pos: road.length - metres(awayM),
      kmh: speedKmh,
      exits: [defaultExit(level, segmentId) ?? 0],
    },
  ]);
  let { state } = placed;
  let hardest = 0;
  for (let n = 0; n < 400; n++) {
    const [was] = state.npcs;
    const { tick } = state;
    state = step(placed.level, state, []);
    const [now] = state.npcs;
    if (!was || !now) break;
    hardest = Math.max(hardest, was.speed - now.speed);
    if (now.place.kind === "connector")
      return {
        hardest,
        entered: junction ? lightAt(junction, segmentId, tick) : null,
      };
  }
  return { hardest, entered: null };
}

const lit = buildLevel(crossroads({ lights: true }));
const town = loadLevel("test-town");
const approaches = [
  ...approachesOf("crossroads", lit),
  ...approachesOf("slippery crossroads", { ...lit, grip: 600 }),
  ...approachesOf("town", town),
  ...approachesOf("slippery town", { ...town, grip: 600 }),
];

describe("a vehicle that meets a yellow light", { timeout: 30_000 }, () => {
  it("is tried on every lit approach", () => {
    expect(approaches).toHaveLength(26);
  });

  it.each(approaches)(
    "never enters on red and never brakes harder than a full brake: $name",
    (approach) => {
      const cap = Math.floor((BRAKE_MAX * approach.level.grip) / 1000);
      const onRed: string[] = [];
      const tooHard: string[] = [];
      let onYellow = 0;
      for (let speed = 10; speed <= 60; speed += 5)
        for (let away = 1; away <= 70; away += 1) {
          const { entered, hardest } = arrive(approach, away, speed);
          if (entered === "yellow") onYellow++;
          if (entered === "red") onRed.push(`${speed} km/h at ${away} m`);
          if (hardest > cap)
            tooHard.push(`${speed} km/h at ${away} m: ${hardest}`);
        }
      expect(onYellow).toBeGreaterThan(20);
      expect(onRed).toEqual([]);
      expect(tooHard).toEqual([]);
    },
  );
});
