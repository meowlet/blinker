import type { Level } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import { testTownSource } from "./src/test-town";

export const RUNNER: Habits = { ...LAWFUL, lights: false };
export const LIGHT_FINES = ["RED_LIGHT", "YELLOW_LIGHT"];
const STEP_S = 0.5;

export type Judged = ReturnType<typeof judged>;

export function lightStarts(town: Level): number[] {
  const cycle = Math.max(
    ...town.junctions.flatMap(({ lights }) =>
      (lights?.phases ?? []).map((p) => p.green + p.yellow + p.red),
    ),
  );
  const steps = Math.ceil(cycle / seconds(STEP_S));
  return Array.from({ length: steps }, (_, n) => n * STEP_S);
}

export function lightsFrom(startS: number): Level {
  return buildLevel({
    ...testTownSource,
    nodes: testTownSource.nodes.map((node) =>
      node.lightSeconds
        ? { ...node, lightSeconds: { ...node.lightSeconds, startS } }
        : node,
    ),
  });
}

export function judged(level: Level, habits: Habits) {
  const flight = fly(level, (state) => pilot(level, state, habits));
  return {
    status: flight.end.status,
    ticks: flight.end.tick,
    ms: scoreRun(level, flight.end).totalMs,
    codes: [...new Set(flight.log.map((line) => line.split(" ")[1] ?? ""))],
  };
}
