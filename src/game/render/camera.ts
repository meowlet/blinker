import type { Container } from "pixi.js";

import { turnBetween, type Pose } from "./geometry";
import { WORLD_PER_M } from "./palette";
import { toWorld } from "./road-shapes";

export const VIEW_AHEAD_M = 110;
export const CAR_FROM_BOTTOM = 0.25;
export const TURN_TIME_MS = 500;
export const MIN_PIXELS_PER_METRE = 5;

export function easeHeading(
  current: number,
  target: number,
  deltaMs: number,
): number {
  const share = 1 - Math.exp(-deltaMs / TURN_TIME_MS);
  return current + turnBetween(current, target) * share;
}

export type Camera = {
  readonly rotation: number;
  readonly pixelsPerMetre: number;
  readonly anchor: { x: number; y: number };
  resize(width: number, height: number): void;
  snap(pose: Pose): void;
  follow(pose: Pose, deltaMs: number): void;
};

export function createCamera(world: Container): Camera {
  let heading = Math.PI / 2;
  let pixelsPerMetre = 1;
  const anchor = { x: 0, y: 0 };

  function apply(pose: Pose): void {
    const focus = toWorld(pose);
    world.pivot.set(focus.x, focus.y);
    world.rotation = heading - Math.PI / 2;
  }

  return {
    get rotation() {
      return world.rotation;
    },
    get pixelsPerMetre() {
      return pixelsPerMetre;
    },
    anchor,
    resize(width, height) {
      anchor.x = width / 2;
      anchor.y = height * (1 - CAR_FROM_BOTTOM);
      pixelsPerMetre = Math.max(MIN_PIXELS_PER_METRE, anchor.y / VIEW_AHEAD_M);
      world.position.set(anchor.x, anchor.y);
      world.scale.set(pixelsPerMetre / WORLD_PER_M);
    },
    snap(pose) {
      heading = pose.heading;
      apply(pose);
    },
    follow(pose, deltaMs) {
      heading = easeHeading(heading, pose.heading, deltaMs);
      apply(pose);
    },
  };
}
