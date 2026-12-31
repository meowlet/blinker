import { Container } from "pixi.js";

import type { Level } from "@/game/sim/level";

import { createMarkingsView } from "./markings-view";
import { createRoadsView } from "./roads-view";
import { createSignsView, type LightPost } from "./signs-view";

export type WorldView = {
  readonly ground: Container;
  readonly signs: Container;
  readonly lightPosts: readonly LightPost[];
  setUpright(rotation: number): void;
  destroy(): void;
};

export function createWorldView(level: Level, fontFamily: string): WorldView {
  const ground = new Container();
  ground.addChild(createRoadsView(level), createMarkingsView(level));
  const signs = createSignsView(level, fontFamily);
  return {
    ground,
    signs: signs.root,
    lightPosts: signs.lightPosts,
    setUpright: (rotation) => signs.setUpright(rotation),
    destroy: () => signs.destroy(),
  };
}
