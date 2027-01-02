import { Container, Graphics, Sprite, Texture } from "pixi.js";

import { ASSETS, type LampPoint } from "@/game/assets/asset-ids";

import type { Pose } from "./geometry";
import { COLOR, WORLD_PER_M } from "./palette";
import { toWorld } from "./road-shapes";
import type { AssetBook } from "./asset-book";
import { sizeCm } from "./asset-needs";
import {
  lampOffset,
  turned,
  WORLD_PER_CM,
  type VehicleLook,
} from "./vehicle-look";

const HALO_STRENGTH = 0.65;
const FRONT_HALO = 1.8 * WORLD_PER_M;
const REAR_HALO = 1.56 * WORLD_PER_M;
const SALOONS: readonly VehicleLook[] = [
  "car-player",
  "car-npc",
  "car-npc-red",
  "car-npc-sand",
];
const FRONT_REF: LampPoint = [38, 44];
const REAR_REF: LampPoint = [30, 422];

export type Lamps = { left: number; right: number; brake: number };

export type VehicleSprite = {
  readonly body: Container;
  readonly halos: Container;
  hide(): void;
  show(pose: Pose, yaw: number, dip: number, lamps: Lamps): void;
};

type Halo = { sprite: Sprite; offset: { x: number; y: number } };

function frontWedge(lens: Graphics, [x, y]: LampPoint, side: 1 | -1): void {
  const at = (dx: number) => x + (dx - FRONT_REF[0]) * side;
  const down = (dy: number) => y + dy - FRONT_REF[1];
  lens
    .moveTo(at(24), down(78))
    .bezierCurveTo(at(27), down(46), at(44), down(22), at(73), down(14))
    .bezierCurveTo(at(58), down(30), at(49), down(52), at(46), down(78))
    .closePath();
}

function rearCorner(lens: Graphics, [x, y]: LampPoint, side: 1 | -1): void {
  const at = (dx: number) => x + (dx - REAR_REF[0]) * side;
  const down = (dy: number) => y + dy - REAR_REF[1];
  lens
    .moveTo(at(22), down(408))
    .lineTo(at(38), down(408))
    .lineTo(at(38), down(436))
    .lineTo(at(36), down(436))
    .bezierCurveTo(at(27), down(436), at(22), down(430), at(22), down(420))
    .closePath();
}

function block([x, y]: LampPoint, width: number, height: number) {
  return [x - width / 2, y - height / 2, width, height, 5] as const;
}

function indicatorLens(
  look: VehicleLook,
  front: LampPoint,
  rear: LampPoint,
  side: 1 | -1,
): Graphics {
  const lens = new Graphics();
  if (SALOONS.includes(look)) {
    frontWedge(lens, front, side);
    rearCorner(lens, rear, side);
  } else {
    lens.roundRect(...block(front, 22, 22)).roundRect(...block(rear, 16, 26));
  }
  return lens.fill(COLOR.indicatorLit);
}

export function createVehicleSprite(
  look: VehicleLook,
  book: AssetBook,
  glows: { amber: Texture; red: Texture },
): VehicleSprite {
  const { anchor, lamps } = ASSETS[look];
  const size = sizeCm(look);
  const body = new Container();
  body.pivot.set(size.width * anchor[0], size.height * anchor[1]);
  body.visible = false;

  const texture = book.texture(look);
  const paint = new Sprite(texture ?? Texture.WHITE);
  paint.setSize(size.width, size.height);
  if (!texture) paint.tint = look === "car-player" ? COLOR.player : COLOR.npc;
  body.addChild(paint);

  const halos = new Container();
  halos.visible = false;
  const points = lamps?.indicators;
  const lit = {
    left: points
      ? indicatorLens(look, points.frontLeft, points.rearLeft, 1)
      : new Graphics(),
    right: points
      ? indicatorLens(look, points.frontRight, points.rearRight, -1)
      : new Graphics(),
    brake: new Graphics(),
  };
  const glow: Record<keyof Lamps, Halo[]> = { left: [], right: [], brake: [] };

  function halo(kind: keyof Lamps, point: LampPoint, diameter: number): void {
    const sprite = new Sprite(kind === "brake" ? glows.red : glows.amber);
    sprite.anchor.set(0.5);
    sprite.setSize(diameter, diameter);
    sprite.blendMode = "add";
    halos.addChild(sprite);
    glow[kind].push({ sprite, offset: lampOffset(look, point) });
  }

  if (lamps) {
    const { frontLeft, frontRight, rearLeft, rearRight } = lamps.indicators;
    for (const point of lamps.brakes)
      lit.brake.roundRect(...block([point[0], point[1] - 3], 34, 18));
    lit.brake.fill(COLOR.brakeLit);
    halo("left", frontLeft, FRONT_HALO);
    halo("left", rearLeft, REAR_HALO);
    halo("right", frontRight, FRONT_HALO);
    halo("right", rearRight, REAR_HALO);
    for (const point of lamps.brakes) halo("brake", point, REAR_HALO);
  }
  body.addChild(lit.left, lit.right, lit.brake);

  return {
    body,
    halos,
    hide() {
      body.visible = false;
      halos.visible = false;
    },
    show(pose, yaw, dip, levels) {
      const at = toWorld(pose);
      const rotation = Math.PI / 2 - pose.heading + yaw;
      body.visible = true;
      body.position.set(at.x, at.y);
      body.rotation = rotation;
      body.scale.set(WORLD_PER_CM * (1 + dip / 2), WORLD_PER_CM * (1 - dip));
      halos.visible = levels.left > 0 || levels.right > 0 || levels.brake > 0;
      for (const kind of ["left", "right", "brake"] as const) {
        const level = levels[kind];
        lit[kind].visible = level > 0;
        lit[kind].alpha = level;
        for (const { sprite, offset } of glow[kind]) {
          sprite.visible = level > 0;
          if (level <= 0) continue;
          const from = turned(offset, rotation);
          sprite.alpha = level * HALO_STRENGTH;
          sprite.position.set(at.x + from.x, at.y + from.y);
        }
      }
    },
  };
}
