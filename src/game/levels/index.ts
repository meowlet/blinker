import type { Level } from "@/game/sim/level";

import { levelSchema } from "./schema";
import testTown from "./test-town.level.json";

const BUILT = { "test-town": testTown };

export type LevelId = keyof typeof BUILT;

export function loadLevel(id: LevelId): Level {
  return levelSchema.parse(BUILT[id]);
}
