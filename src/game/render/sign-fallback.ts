import { GraphicsContext } from "pixi.js";

import { COLOR } from "./palette";
import type { SignKind } from "./sign-spots";

export const SIGN_RADIUS = 24;
const RING = 5;

export function fallbackFaces(): Record<SignKind, GraphicsContext> {
  const radius = SIGN_RADIUS;
  const triangle = [-radius, -radius * 0.8, radius, -radius * 0.8, 0, radius];
  return {
    limit: new GraphicsContext()
      .circle(0, 0, radius)
      .fill(COLOR.signRed)
      .circle(0, 0, radius - RING)
      .fill(COLOR.signFace),
    noEntry: new GraphicsContext()
      .circle(0, 0, radius)
      .fill(COLOR.signFace)
      .circle(0, 0, radius - 2)
      .fill(COLOR.signRed)
      .rect(-radius * 0.65, -5, radius * 1.3, 10)
      .fill(COLOR.signFace),
    giveWay: new GraphicsContext()
      .poly(triangle)
      .fill(COLOR.signFace)
      .poly(triangle)
      .stroke({ width: RING, color: COLOR.signRed, join: "round" }),
    noStopping: new GraphicsContext()
      .circle(0, 0, radius)
      .fill(COLOR.signRed)
      .circle(0, 0, radius - RING)
      .fill(COLOR.signBlue)
      .moveTo(-radius * 0.65, -radius * 0.65)
      .lineTo(radius * 0.65, radius * 0.65)
      .moveTo(radius * 0.65, -radius * 0.65)
      .lineTo(-radius * 0.65, radius * 0.65)
      .stroke({ width: RING, color: COLOR.signRed }),
  };
}
