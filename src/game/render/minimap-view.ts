import { Container, Graphics } from "pixi.js";

import type { Level } from "@/game/sim/level";
import type { Place } from "@/game/sim/run-state";

import { pointAt, type Pose, type Shape } from "./geometry";
import { guideRoute } from "./guide-route";
import {
  fadedAlpha,
  minimapEdgePx,
  minimapFaded,
  minimapLayout,
  minimapSizePx,
  toMinimap,
  type MinimapLayout,
} from "./minimap-layout";
import { COLOR, WORLD_PER_M } from "./palette";
import { posToM } from "./road-shapes";

const MM_PER_M = 1000;
const RADIUS_SHARE = 0.38 / 8;
const ROUND = { cap: "round", join: "round" } as const;

export type MinimapView = {
  readonly root: Container;
  resize(width: number, height: number): void;
  draw(frame: MinimapFrame): void;
  destroy(): void;
};

export type MinimapFrame = {
  pose: Pose;
  place: Place;
  deltaMs: number;
  calm: boolean;
};

function plotted(layout: MinimapLayout, shape: Shape): number[] {
  return shape.flatMap(([x, y]) =>
    toMinimap(layout, x / MM_PER_M, y / MM_PER_M),
  );
}

function drawPlate(plate: Graphics, layout: MinimapLayout, size: number): void {
  const radius = Math.max(4, size * RADIUS_SHARE);
  plate
    .clear()
    .roundRect(0, 0, layout.width, layout.height, radius)
    .fill(COLOR.plateDark)
    .roundRect(1, 1, layout.width - 2, layout.height - 2, radius - 1)
    .stroke({ width: 2, color: COLOR.plateLine })
    .roundRect(4.75, 4.75, layout.width - 9.5, layout.height - 9.5, radius - 4)
    .stroke({ width: 1.5, color: COLOR.plateLine });
}

function drawMap(map: Graphics, level: Level, layout: MinimapLayout): void {
  map.clear();
  for (const segment of level.segments)
    map.poly(plotted(layout, segment.shape), false);
  for (const junction of level.junctions)
    for (const connector of junction.connectors)
      map.poly(plotted(layout, connector.shape), false);
  map.stroke({ width: 2, color: COLOR.mapRoad, ...ROUND });

  const route: number[] = [];
  const world = guideRoute(level);
  for (let n = 0; n + 1 < world.length; n += 2)
    route.push(
      ...toMinimap(
        layout,
        (world[n] ?? 0) / WORLD_PER_M,
        -(world[n + 1] ?? 0) / WORLD_PER_M,
      ),
    );
  if (route.length >= 4)
    map.poly(route, false).stroke({ width: 3, color: COLOR.guide, ...ROUND });

  const goal = level.segments[level.goal.segmentId];
  if (!goal) return;
  const middle = posToM(goal, (level.goal.from + level.goal.to) / 2);
  const at = pointAt(goal.shape, middle);
  const [x, y] = toMinimap(layout, at.x, at.y);
  map
    .roundRect(x - 4.5, y - 4.5, 9, 9, 2)
    .fill(COLOR.goal)
    .stroke({ width: 1.5, color: COLOR.plateDark });
}

export function createMinimapView(level: Level): MinimapView {
  const root = new Container();
  const plate = new Graphics();
  const map = new Graphics();
  const marker = new Graphics()
    .poly([7, 0, -5, -5, -2.5, 0, -5, 5])
    .fill(COLOR.player)
    .stroke({ width: 1.5, color: COLOR.plateDark, join: "round" });
  root.addChild(plate, map, marker);
  let size = 0;
  let screenHeight = 0;
  let layout = minimapLayout(level, minimapSizePx(0, 0));

  return {
    root,
    resize(width, height) {
      const [x, y] = minimapEdgePx(width, height);
      screenHeight = height;
      root.position.set(Math.round(x), Math.round(y));
      const next = minimapSizePx(width, height);
      if (next === size) return;
      size = next;
      layout = minimapLayout(level, size);
      drawPlate(plate, layout, size);
      drawMap(map, level, layout);
    },
    draw({ pose, place, deltaMs, calm }) {
      const [x, y] = toMinimap(layout, pose.x, pose.y);
      marker.position.set(x, y);
      marker.rotation = -pose.heading;
      const faded = minimapFaded(level, place, screenHeight);
      root.alpha = fadedAlpha(root.alpha, faded, deltaMs, calm);
    },
    destroy() {
      if (!root.destroyed) root.destroy({ children: true });
    },
  };
}
