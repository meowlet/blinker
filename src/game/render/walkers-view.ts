import { Container, Sprite, Texture } from "pixi.js";

import type { Crossing, Level, Segment } from "@/game/sim/level";

import type { AssetBook } from "./asset-book";
import { sizeCm, type TextureNeed } from "./asset-needs";
import { MAX_PIXELS_PER_METRE } from "./camera-zoom";
import type { Point } from "./geometry";
import { COLOR, WORLD_PER_M } from "./palette";
import { edgePoint, outerEdgeM, posToM } from "./road-shapes";
import {
  walkerAsset,
  walkerFrame,
  walkerLook,
  walkerStyle,
  WALKER_FRAMES,
  WALKER_STYLES,
} from "./walker-look";

export const WALKER_ACROSS_M = 1.9;
const ACROSS = WALKER_ACROSS_M * WORLD_PER_M;
const ALONG = [0.2, 0.5, 0.8];
const SHAPE = sizeCm("walker-a-1");
const DEEP = (ACROSS * SHAPE.height) / SHAPE.width;

export const WALKER_TEXTURES: readonly TextureNeed[] = WALKER_STYLES.flatMap(
  (style) =>
    WALKER_FRAMES.map((frame) => ({
      id: walkerAsset(style, frame),
      pixelsPerMetre:
        (MAX_PIXELS_PER_METRE * WALKER_ACROSS_M * 100) / SHAPE.width,
    })),
);

export type WalkersView = {
  readonly root: Container;
  draw(tick: number): void;
};

type Walker = {
  body: Sprite;
  frames: readonly (Texture | null)[];
  from: Point;
  to: Point;
  lengthM: number;
};
type Group = { crossing: Crossing; walkers: Walker[] };

function drawnHere(level: Level, crossing: Crossing, segment: Segment) {
  const { oppositeId } = segment;
  if (oppositeId === null || segment.id < oppositeId) return true;
  return !level.crossings.some((other) => other.segmentId === oppositeId);
}

function widthM(segment: Segment | undefined, atM: number): number {
  return segment ? outerEdgeM(segment, atM) : 0;
}

export function createWalkersView(level: Level, book: AssetBook): WalkersView {
  const root = new Container();
  const groups: Group[] = [];

  level.crossings.forEach((crossing, crossingIndex) => {
    const segment = level.segments[crossing.segmentId];
    if (!segment || !drawnHere(level, crossing, segment)) return;
    const fromM = posToM(segment, crossing.from);
    const toM = posToM(segment, crossing.to);
    const opposite = level.segments[segment.oppositeId ?? -1];
    const walkers = ALONG.map((part, index): Walker => {
      const atM = fromM + (toM - fromM) * part;
      const near = edgePoint(segment, atM, outerEdgeM(segment, atM));
      const far = edgePoint(segment, atM, -widthM(opposite, atM));
      const [from, to] = index % 2 === 0 ? [near, far] : [far, near];
      const style = walkerStyle(crossingIndex, index);
      const frames = WALKER_FRAMES.map((frame) =>
        book.texture(walkerAsset(style, frame)),
      );
      const body = new Sprite({ texture: Texture.WHITE, anchor: 0.5 });
      if (frames.includes(null)) body.tint = COLOR.walker;
      body.rotation = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2;
      body.setSize(ACROSS, DEEP);
      body.alpha = 0;
      root.addChild(body);
      const lengthM = Math.hypot(to.x - from.x, to.y - from.y) / WORLD_PER_M;
      return { body, frames, from, to, lengthM };
    });
    groups.push({ crossing, walkers });
  });

  return {
    root,
    draw(tick) {
      for (const { crossing, walkers } of groups) {
        const { part, alpha } = walkerLook(crossing, tick);
        for (const { body, frames, from, to, lengthM } of walkers) {
          const texture = frames[walkerFrame(part * lengthM)];
          if (texture && body.texture !== texture) {
            body.texture = texture;
            body.setSize(ACROSS, DEEP);
          }
          body.alpha = alpha;
          body.position.set(
            from.x + (to.x - from.x) * part,
            from.y + (to.y - from.y) * part,
          );
        }
      }
    },
  };
}
