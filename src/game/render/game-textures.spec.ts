import { describe, expect, it } from "vitest";

import { ASSETS, type AssetId } from "@/game/assets/asset-ids";
import { loadLevel } from "@/game/levels/index";

import { texturePx } from "./asset-needs";
import { MAX_PIXELS_PER_METRE, screenScale } from "./camera-zoom";
import { gameTextures } from "./game-textures";
import { WORLD_PER_M } from "./palette";
import { SIGN_RADIUS } from "./sign-fallback";
import { drawnWidth, MAX_RADIUS_PX, MIN_RADIUS_PX } from "./signs-view";
import { WALKER_ACROSS_M } from "./walkers-view";

const town = loadLevel("test-town");
const needs = gameTextures(town);

function upright(id: AssetId): boolean {
  return id.startsWith("sign") || id === "goal-marker";
}

function drawnPx(id: AssetId): number {
  if (id.startsWith("walker")) return WALKER_ACROSS_M * MAX_PIXELS_PER_METRE;
  if (!upright(id)) return ASSETS[id].widthM * MAX_PIXELS_PER_METRE;
  const scale = screenScale(
    SIGN_RADIUS,
    MAX_PIXELS_PER_METRE,
    MIN_RADIUS_PX,
    MAX_RADIUS_PX,
  );
  return (drawnWidth(id) / WORLD_PER_M) * scale * MAX_PIXELS_PER_METRE;
}

describe("gameTextures", () => {
  it("asks for every kind of picture the town shows", () => {
    const ids = needs.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      "car-player",
      "bus-short",
      "walker-a-1",
      "walker-c-2",
      "tree-a",
      "building-c",
      "signal-post",
      "goal-marker",
      "sign-p-102",
    ] as const)
      expect(ids).toContain(id);
  });

  it("draws no picture larger than its texture at the closest zoom", () => {
    for (const need of needs) {
      const stretch = drawnPx(need.id) / texturePx(need, 1).width;
      expect(stretch, need.id).toBeLessThanOrEqual(1);
    }
  });

  it("makes no texture more than four times what the screen shows", () => {
    for (const need of needs)
      for (const ratio of [1, 2, 3]) {
        const stretch =
          (drawnPx(need.id) * ratio) / texturePx(need, ratio).width;
        expect(stretch, need.id).toBeGreaterThanOrEqual(0.25);
      }
  });

  it("gives a walker about fifty texture pixels across", () => {
    const need = needs.find(({ id }) => id === "walker-a-1");
    if (!need) throw new Error("no walker texture");
    expect(texturePx(need, 1).width).toBeCloseTo(
      WALKER_ACROSS_M * MAX_PIXELS_PER_METRE * 2,
    );
  });
});
