import { BitmapText, Container, Graphics } from "pixi.js";

import { connectorAhead } from "@/game/sim/exits";
import type { Connector, Level, Segment } from "@/game/sim/level";
import type { Car } from "@/game/sim/run-state";

import { innerEdgeM, laneOffsetM, pointAt } from "./geometry";
import { guideRoute } from "./guide-route";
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
const HALT_LABEL_AHEAD_M = 9;
const HALT_FONT_SIZE = 44;
const HALT_LABEL_PX = 17;
const ROUND = { cap: "round", join: "round" } as const;

export type GuideView = {
  readonly route: Graphics;
  readonly root: Container;
  draw(car: Car, rotation: number, pixelsPerMetre: number): void;
};

function laneOf(segment: Segment, car: Car): number {
  const { place } = car;
  if (place.kind !== "segment") return 0;
  return Math.min(segment.lanes - 1, Math.max(0, place.lane));
}

function drawArrow(
  target: Graphics,
  level: Level,
  connector: Connector,
  color: number,
  alpha: number,
  widthM: number,
): void {
  const onto = level.segments[connector.to];
  if (!onto) return;
  const offset = laneOffsetM(onto, connector.toLane);
  const neck = edgePoint(onto, INTO_EXIT_M, offset);
  const tip = edgePoint(onto, INTO_EXIT_M + HEAD_M, offset);
  const half = widthM * 1.6;
  const leftWing = edgePoint(onto, INTO_EXIT_M, offset - half);
  const rightWing = edgePoint(onto, INTO_EXIT_M, offset + half);
  target
    .poly([...shapeToWorld(connector.shape), neck.x, neck.y], false)
    .stroke({ width: widthM * WORLD_PER_M, color, alpha, ...ROUND })
    .poly([leftWing.x, leftWing.y, tip.x, tip.y, rightWing.x, rightWing.y])
    .fill({ color, alpha });
}

export function createGuideView(level: Level, fontFamily: string): GuideView {
  const root = new Container();
  const route = new Graphics().poly(guideRoute(level), false).stroke({
    width: 1.1 * WORLD_PER_M,
    color: COLOR.guide,
    alpha: 0.45,
    ...ROUND,
  });
  const exits = new Graphics();
  const halt = new BitmapText({
    text: "← chọn lối ra →",
    anchor: 0.5,
    style: { fontFamily, fontSize: HALT_FONT_SIZE, fill: COLOR.halt },
  });
  halt.visible = false;
  root.addChild(exits, halt);
  let drawn = "";

  function redraw(car: Car): void {
    exits.clear();
    halt.visible = false;
    const { place } = car;
    if (place.kind !== "segment") return;
    const segment = level.segments[place.id];
    const junction = segment ? level.junctions[segment.to] : undefined;
    const entry = junction?.exits.find((e) => e.from === place.id);
    if (!segment || !junction || !entry) return;
    const lane = laneOf(segment, car);
    const leaving = junction.connectors.filter((c) => c.from === segment.id);
    const taken = connectorAhead(level, segment.id, lane, car.exit)?.connector;
    for (const to of entry.to) {
      const connector =
        leaving.find((c) => c.to === to && c.fromLane === lane) ??
        leaving.find((c) => c.to === to);
      if (connector && connector !== taken)
        drawArrow(exits, level, connector, COLOR.exitDim, 0.22, 0.6);
    }
    if (taken) {
      drawArrow(exits, level, taken, COLOR.exit, 1, 0.9);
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
    route,
    root,
    draw(car, rotation, pixelsPerMetre) {
      const { place } = car;
      const key =
        place.kind === "segment"
          ? `${place.id}:${place.lane}:${car.exit}`
          : "junction";
      if (key !== drawn) {
        drawn = key;
        redraw(car);
      }
      halt.rotation = -rotation;
      halt.scale.set(
        (HALT_LABEL_PX * WORLD_PER_M) / (HALT_FONT_SIZE * pixelsPerMetre),
      );
    },
  };
}
