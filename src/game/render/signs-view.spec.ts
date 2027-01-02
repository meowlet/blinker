import { Graphics, Sprite, Texture } from "pixi.js";
import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels/index";

import type { AssetBook } from "./asset-book";
import { lightSpots, signSpots } from "./sign-spots";
import { createSignsView } from "./signs-view";

const town = loadLevel("test-town");

function bookWithout(missing: string): AssetBook {
  return {
    texture: (id) => (id === missing ? null : Texture.WHITE),
    destroy: () => undefined,
  };
}

function posts(missing: string) {
  const view = createSignsView(town, "none", bookWithout(missing));
  const signs = signSpots(town).length;
  const lights = lightSpots(town).length;
  return { view, stands: view.root.children.slice(signs, signs + lights) };
}

describe("createSignsView", () => {
  it("draws the post picture behind the three lamps", () => {
    const { view, stands } = posts("nothing");
    expect(stands.length).toBeGreaterThan(0);
    for (const stand of stands) {
      expect(stand.children).toHaveLength(4);
      expect(stand.children[0]).toBeInstanceOf(Sprite);
    }
    view.destroy();
  });

  it("draws a dark body behind the lamps when the post picture is missing", () => {
    const { view, stands } = posts("signal-post");
    expect(stands.length).toBeGreaterThan(0);
    for (const stand of stands) {
      const [body, ...lamps] = stand.children;
      expect(body).toBeInstanceOf(Graphics);
      expect(lamps).toHaveLength(3);
      if (!body) continue;
      const around = body.getLocalBounds();
      for (const lamp of lamps) {
        const lit = lamp.getLocalBounds();
        expect(around.minX).toBeLessThan(lamp.x + lit.minX);
        expect(around.maxX).toBeGreaterThan(lamp.x + lit.maxX);
        expect(around.minY).toBeLessThan(lamp.y + lit.minY);
        expect(around.maxY).toBeGreaterThan(lamp.y + lit.maxY);
      }
    }
    view.destroy();
  });
});
