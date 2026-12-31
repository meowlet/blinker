import type { Level } from "@/game/sim/level";

import { buildLevel } from "../build/build";
import { crossroads } from "../src/fixtures";

export function broken(change: (level: Level) => void): Level {
  const level = structuredClone(buildLevel(crossroads({ lights: true })));
  change(level);
  return level;
}

export function pick<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new Error(`nothing at ${index}`);
  return item;
}
