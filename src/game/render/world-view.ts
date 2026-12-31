import type { Container, Graphics } from "pixi.js";

import type { Level } from "@/game/sim/level";

import type { AssetBook } from "./asset-book";
import { createMarkingsView } from "./markings-view";
import { createRoadsView } from "./roads-view";
import { createSceneryView } from "./scenery-view";
import { createSignsView } from "./signs-view";

export type WorldView = {
  readonly roads: Graphics;
  readonly markings: Graphics;
  readonly scenery: Container;
  readonly signs: Container;
  setUpright(rotation: number, pixelsPerMetre: number): void;
  drawLights(tick: number): void;
  destroy(): void;
};

export function createWorldView(
  level: Level,
  fontFamily: string,
  book: AssetBook,
): WorldView {
  const signs = createSignsView(level, fontFamily, book);
  return {
    roads: createRoadsView(level),
    markings: createMarkingsView(level),
    scenery: createSceneryView(level, book),
    signs: signs.root,
    setUpright: (rotation, pixelsPerMetre) =>
      signs.setUpright(rotation, pixelsPerMetre),
    drawLights: (tick) => signs.drawLights(tick),
    destroy: () => signs.destroy(),
  };
}
