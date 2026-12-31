import type { Level } from "@/game/sim/level";

import type { TextureNeed } from "./asset-needs";
import { signTextures } from "./signs-view";
import { VEHICLE_TEXTURES } from "./vehicle-look";
import { WALKER_TEXTURES } from "./walkers-view";

export function gameTextures(level: Level): TextureNeed[] {
  return [...VEHICLE_TEXTURES, ...signTextures(level), ...WALKER_TEXTURES];
}
