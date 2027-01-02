import { Container, Sprite } from "pixi.js";

import type { Level } from "@/game/sim/level";

import type { AssetBook } from "./asset-book";
import { sizeCm, type TextureNeed } from "./asset-needs";
import { MAX_PIXELS_PER_METRE } from "./camera-zoom";
import { WORLD_PER_M } from "./palette";
import { sceneryPlaces, type SceneryId } from "./scenery-places";

const SCENERY_IDS: readonly SceneryId[] = [
  "tree-a",
  "tree-b",
  "building-a",
  "building-b",
  "building-c",
];

export const SCENERY_TEXTURES: readonly TextureNeed[] = SCENERY_IDS.map(
  (id) => ({ id, pixelsPerMetre: MAX_PIXELS_PER_METRE }),
);

export function createSceneryView(level: Level, book: AssetBook): Container {
  const root = new Container();
  for (const place of sceneryPlaces(level)) {
    const texture = book.texture(place.id);
    if (!texture) continue;
    const { width, height } = sizeCm(place.id);
    const sprite = new Sprite({ texture, anchor: 0.5 });
    sprite.setSize((width * WORLD_PER_M) / 100, (height * WORLD_PER_M) / 100);
    sprite.position.set(place.x, place.y);
    sprite.rotation = place.rotation;
    root.addChild(sprite);
  }
  return root;
}
