import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import { FADED_ALPHA, minimapLayout, toMinimap } from "./minimap-layout";
import { createMinimapView, type MinimapFrame } from "./minimap-view";

const level = buildLevel(roundabout());
const ring = level.segments.find((segment) => segment.ring);
if (!ring) throw new Error("the fixture has no ring");

function frame(more: Partial<MinimapFrame> = {}): MinimapFrame {
  return {
    pose: { x: 0, y: 0, heading: 0 },
    place: { kind: "segment", id: level.start.segmentId, lane: 0, pos: 0 },
    deltaMs: 16,
    calm: false,
    ...more,
  };
}

describe("createMinimapView", () => {
  it("moves only the marker between frames, north up", () => {
    const view = createMinimapView(level);
    view.resize(1280, 800);
    const [plate, map, marker] = view.root.children;
    if (!plate || !map || !marker) throw new Error("the view lost a layer");
    const before = map.getLocalBounds().rectangle.clone();

    view.draw(frame({ pose: { x: 30, y: 40, heading: Math.PI / 2 } }));
    const [x, y] = toMinimap(minimapLayout(level, 160), 30, 40);
    expect(marker.position.x).toBeCloseTo(x, 9);
    expect(marker.position.y).toBeCloseTo(y, 9);
    expect(marker.rotation).toBeCloseTo(-Math.PI / 2, 9);
    const north = marker.position.y;
    view.draw(frame({ pose: { x: 30, y: 90, heading: 0 } }));
    expect(marker.position.y).toBeLessThan(north);
    expect(map.getLocalBounds().rectangle).toEqual(before);
    expect(view.root.alpha).toBe(1);
    view.destroy();
  });

  it("redraws the plate for a smaller screen and sits at its margin", () => {
    const view = createMinimapView(level);
    view.resize(1280, 800);
    const wide = view.root.getLocalBounds().width;
    view.resize(800, 500);
    expect(view.root.getLocalBounds().width).toBeLessThan(wide);
    expect(view.root.position.x).toBe(10);
    expect(view.root.position.y).toBe(10);
    view.destroy();
  });

  it("fades on a short screen at a ring, at once when motion is reduced", () => {
    const view = createMinimapView(level);
    view.resize(800, 500);
    const onRing = { kind: "segment", id: ring.id, lane: 0, pos: 0 } as const;
    view.draw(frame({ place: onRing }));
    expect(view.root.alpha).toBeLessThan(1);
    expect(view.root.alpha).toBeGreaterThan(FADED_ALPHA);
    view.draw(frame({ place: onRing, calm: true }));
    expect(view.root.alpha).toBe(FADED_ALPHA);
    view.draw(frame({ calm: true }));
    expect(view.root.alpha).toBe(1);

    view.resize(1280, 800);
    view.draw(frame({ place: onRing, calm: true }));
    expect(view.root.alpha).toBe(1);
    view.destroy();
  });

  it("destroys the plate, the map and the marker, and may be destroyed twice", () => {
    const view = createMinimapView(level);
    view.resize(1280, 800);
    const layers = [...view.root.children];
    expect(layers).toHaveLength(3);
    view.destroy();
    expect(view.root.destroyed).toBe(true);
    for (const layer of layers) expect(layer.destroyed).toBe(true);
    expect(() => view.destroy()).not.toThrow();
  });
});
