import { BitmapText, Container, Graphics } from "pixi.js";

import type { Connector, Level, Segment } from "@/game/sim/level";
import type { Car } from "@/game/sim/run-state";

import { innerEdgeM, laneOffsetM, pointAt } from "./geometry";
import { guideFor, guideKey, type Guide } from "./guide-rules";
import { COLOR, WORLD_PER_M } from "./palette";
import {
  edgePoint,
  lengthM,
  outerEdgeM,
  ribbon,
  shapeToWorld,
  toWorld,
} from "./road-shapes";

const INTO_EXIT_M = 7;
const HEAD_M = 3;
const ARROW_M = 0.9;
const CASING_M = 0.3;
const CASING_ALPHA = 0.85;
const CHEVRON_M = 2;
const CHEVRON_INTO_M = 4;
const CHEVRON_STROKE_M = 0.4;
const CHEVRON_ALPHA = 0.35;
const HALT_LABEL_AHEAD_M = 9;
const HALT_FONT_SIZE = 44;
const HALT_LABEL_PX = 17;
const ROUND = { cap: "round", join: "round" } as const;

export type GuideView = {
  readonly root: Container;
  draw(car: Car, rotation: number, pixelsPerMetre: number): void;
};

function drawArrow(target: Graphics, level: Level, connector: Connector) {
  const onto = level.segments[connector.to];
  if (!onto) return;
  const offset = laneOffsetM(onto, connector.toLane);
  const neck = edgePoint(onto, INTO_EXIT_M, offset);
  const tip = edgePoint(onto, INTO_EXIT_M + HEAD_M, offset);
  const half = ARROW_M * 1.6;
  const leftWing = edgePoint(onto, INTO_EXIT_M, offset - half);
  const rightWing = edgePoint(onto, INTO_EXIT_M, offset + half);
  const shaft = [...shapeToWorld(connector.shape), neck.x, neck.y];
  const head = [leftWing.x, leftWing.y, tip.x, tip.y, rightWing.x, rightWing.y];
  const casing = { color: COLOR.exitCasing, alpha: CASING_ALPHA, ...ROUND };
  target
    .poly(shaft, false)
    .stroke({ width: (ARROW_M + 2 * CASING_M) * WORLD_PER_M, ...casing })
    .poly(head)
    .stroke({ width: 2 * CASING_M * WORLD_PER_M, ...casing })
    .poly(shaft, false)
    .stroke({ width: ARROW_M * WORLD_PER_M, color: COLOR.exit, ...ROUND })
    .poly(head)
    .fill(COLOR.exit);
}

function drawChevron(target: Graphics, onto: Segment): void {
  const at = Math.min(lengthM(onto), CHEVRON_INTO_M);
  const middle = (innerEdgeM(onto) + outerEdgeM(onto, at)) / 2;
  const tip = edgePoint(onto, at, middle);
  const left = edgePoint(onto, at - CHEVRON_M / 2, middle - CHEVRON_M / 2);
  const right = edgePoint(onto, at - CHEVRON_M / 2, middle + CHEVRON_M / 2);
  target.poly([left.x, left.y, tip.x, tip.y, right.x, right.y], false).stroke({
    width: CHEVRON_STROKE_M * WORLD_PER_M,
    color: COLOR.line,
    alpha: CHEVRON_ALPHA,
    ...ROUND,
  });
}

export function createGuideView(level: Level, fontFamily: string): GuideView {
  const root = new Container();
  const exits = new Graphics();
  const halt = new BitmapText({
    text: "← chọn lối ra →",
    anchor: 0.5,
    style: { fontFamily, fontSize: HALT_FONT_SIZE, fill: COLOR.halt },
  });
  halt.visible = false;
  root.addChild(exits, halt);
  let drawn = "";

  function redraw(guide: Guide | null): void {
    exits.clear();
    halt.visible = false;
    if (!guide) return;
    const { segment, taken } = guide;
    for (const onto of guide.others) drawChevron(exits, onto);
    if (taken) {
      if (guide.arrow) drawArrow(exits, level, taken);
      return;
    }
    const end = lengthM(segment);
    exits
      .poly(
        ribbon(
          segment,
          end - 1.6,
          end - 0.6,
          innerEdgeM(segment),
          outerEdgeM(segment, end),
        ),
      )
      .fill(COLOR.halt);
    const line = pointAt(segment.shape, end);
    halt.position.copyFrom(
      toWorld({
        x: line.x + Math.cos(line.heading) * HALT_LABEL_AHEAD_M,
        y: line.y + Math.sin(line.heading) * HALT_LABEL_AHEAD_M,
      }),
    );
    halt.visible = true;
  }

  return {
    root,
    draw(car, rotation, pixelsPerMetre) {
      const guide = guideFor(level, car);
      const key = guideKey(guide, car);
      if (key !== drawn) {
        drawn = key;
        redraw(guide);
      }
      halt.rotation = -rotation;
      halt.scale.set(
        (HALT_LABEL_PX * WORLD_PER_M) / (HALT_FONT_SIZE * pixelsPerMetre),
      );
    },
  };
}
