import type { Container } from "pixi.js";

import {
  easeViewSpeed,
  frameFor,
  stoppingDistancesM,
  turnLead,
} from "./camera-zoom";
import { turnBetween, type Pose } from "./geometry";
import { WORLD_PER_M } from "./palette";
import { toWorld } from "./road-shapes";

export const TURN_TIME_MS = 500;

export function easeHeading(
  current: number,
  target: number,
  deltaMs: number,
): number {
  const share = 1 - Math.exp(-deltaMs / TURN_TIME_MS);
  return current + turnBetween(current, target) * share;
}

export type View = { pose: Pose; speed: number; calm: boolean };

export type Camera = {
  readonly rotation: number;
  readonly pixelsPerMetre: number;
  readonly anchor: { x: number; y: number };
  resize(width: number, height: number): void;
  snap(view: View): void;
  follow(view: View, deltaMs: number): void;
};

export function createCamera(
  world: Container,
  grip: number,
  calmSpeed: number,
): Camera {
  const stops = stoppingDistancesM(grip);
  const size = { width: 0, height: 0 };
  const anchor = { x: 0, y: 0 };
  let heading = Math.PI / 2;
  let viewSpeed = 0;
  let pixelsPerMetre = 1;

  function apply({ pose, calm }: View): void {
    const frame = frameFor(stops, size.height, viewSpeed);
    const lead = calm ? 0 : turnLead(turnBetween(heading, pose.heading));
    pixelsPerMetre = frame.pixelsPerMetre;
    anchor.x = size.width * (0.5 + lead);
    anchor.y = size.height * (1 - frame.carFromBottom);
    const focus = toWorld(pose);
    world.pivot.set(focus.x, focus.y);
    world.position.set(anchor.x, anchor.y);
    world.scale.set(pixelsPerMetre / WORLD_PER_M);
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
      size.width = width;
      size.height = height;
    },
    snap(view) {
      heading = view.pose.heading;
      viewSpeed = view.calm ? calmSpeed : view.speed;
      apply(view);
    },
    follow(view, deltaMs) {
      heading = easeHeading(heading, view.pose.heading, deltaMs);
      viewSpeed = view.calm
        ? calmSpeed
        : easeViewSpeed(viewSpeed, view.speed, deltaMs);
      apply(view);
    },
  };
}
