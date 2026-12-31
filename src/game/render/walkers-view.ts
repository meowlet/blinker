import { Container, Graphics, GraphicsContext } from "pixi.js";

import { crossingClock } from "@/game/sim/crossings";
import type { Crossing, Level, Segment } from "@/game/sim/level";

import { COLOR, WORLD_PER_M } from "./palette";
import { edgePoint, outerEdgeM, posToM } from "./road-shapes";
import type { Point } from "./geometry";

const RADIUS = 0.6 * WORLD_PER_M;
const KERB_GAP_M = 0.9;
const ALONG = [0.2, 0.5, 0.8];

export type WalkersView = {
  readonly root: Container;
  draw(tick: number): void;
  destroy(): void;
};

type Walker = { dot: Graphics; from: Point; to: Point };
type Group = { crossing: Crossing; walkers: Walker[] };

function drawnHere(level: Level, crossing: Crossing, segment: Segment) {
  const { oppositeId } = segment;
  if (oppositeId === null || segment.id < oppositeId) return true;
  return !level.crossings.some((other) => other.segmentId === oppositeId);
}

function widthM(segment: Segment | undefined, atM: number): number {
  return segment ? outerEdgeM(segment, atM) : 0;
}

export function createWalkersView(level: Level): WalkersView {
  const root = new Container();
  const body = new GraphicsContext()
    .circle(0, 0, RADIUS)
    .fill(COLOR.walker)
    .circle(0, 0, RADIUS)
    .stroke({ width: 1.5, color: COLOR.glass });
  const groups: Group[] = [];

  for (const crossing of level.crossings) {
    const segment = level.segments[crossing.segmentId];
    if (!segment || !drawnHere(level, crossing, segment)) continue;
    const fromM = posToM(segment, crossing.from);
    const toM = posToM(segment, crossing.to);
    const opposite = level.segments[segment.oppositeId ?? -1];
    const walkers = ALONG.map((part, index): Walker => {
      const atM = fromM + (toM - fromM) * part;
      const near = edgePoint(
        segment,
        atM,
        outerEdgeM(segment, atM) + KERB_GAP_M,
      );
      const far = edgePoint(segment, atM, -widthM(opposite, atM) - KERB_GAP_M);
      const dot = new Graphics(body);
      dot.visible = false;
      root.addChild(dot);
      return index % 2 === 0
        ? { dot, from: near, to: far }
        : { dot, from: far, to: near };
    });
    groups.push({ crossing, walkers });
  }

  return {
    root,
    draw(tick) {
      for (const { crossing, walkers } of groups) {
        const { phase, at } = crossingClock(crossing, tick);
        const part =
          phase === "crossing" && crossing.cross > 0 ? at / crossing.cross : 0;
        for (const { dot, from, to } of walkers) {
          dot.visible = phase !== "clear";
          dot.position.set(
            from.x + (to.x - from.x) * part,
            from.y + (to.y - from.y) * part,
          );
        }
      }
    },
    destroy() {
      body.destroy();
    },
  };
}
