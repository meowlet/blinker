import { BitmapText, Container, Graphics, GraphicsContext } from "pixi.js";

import type { Level } from "@/game/sim/level";
import type { RunState } from "@/game/sim/run-state";
import { CAR_LENGTH } from "@/game/sim/tuning";
import { MKMH_PER_KMH, POS_PER_METRE } from "@/game/sim/units";

import type { Camera } from "./camera";
import { blendPoses, placePose, type Pose } from "./geometry";
import { COLOR, WORLD_PER_M } from "./palette";
import { toWorld } from "./road-shapes";

const LENGTH = (CAR_LENGTH / POS_PER_METRE) * WORLD_PER_M;
const HALF_WIDTH = 9.5;
const BLINK_TICKS = 20;
const LABEL_GAP_PX = 18;

export type VehiclesView = {
  readonly root: Container;
  readonly speedLabel: BitmapText;
  draw(
    level: Level,
    previous: RunState,
    state: RunState,
    blend: number,
    player: Pose,
    camera: Camera,
  ): void;
  destroy(): void;
};

function body(color: number): GraphicsContext {
  return new GraphicsContext()
    .roundRect(-LENGTH, -HALF_WIDTH, LENGTH, HALF_WIDTH * 2, 4)
    .fill(color)
    .roundRect(-LENGTH, -HALF_WIDTH, LENGTH, HALF_WIDTH * 2, 4)
    .stroke({ width: 1.5, color: COLOR.glass })
    .rect(-17, -HALF_WIDTH + 2, 7, HALF_WIDTH * 2 - 4)
    .fill(COLOR.glass)
    .rect(-LENGTH + 5, -HALF_WIDTH + 2.5, 4, HALF_WIDTH * 2 - 5)
    .fill(COLOR.glass);
}

function indicator(side: 1 | -1): Graphics {
  const edge = HALF_WIDTH * side;
  return new Graphics()
    .rect(-8, side > 0 ? edge - 4 : edge - 2, 8, 6)
    .rect(-LENGTH, side > 0 ? edge - 4 : edge - 2, 8, 6)
    .poly([
      -LENGTH / 2 - 11,
      edge + 5 * side,
      -LENGTH / 2 + 11,
      edge + 5 * side,
      -LENGTH / 2,
      edge + 20 * side,
    ])
    .fill(COLOR.indicator);
}

function place(target: Container, pose: Pose): void {
  const at = toWorld(pose);
  target.position.set(at.x, at.y);
  target.rotation = -pose.heading;
}

export function createVehiclesView(fontFamily: string): VehiclesView {
  const root = new Container();
  const npcLayer = new Container();
  const npcBody = body(COLOR.npc);
  const playerBody = body(COLOR.player);
  const npcs: Graphics[] = [];

  const player = new Container();
  const left = indicator(-1);
  const right = indicator(1);
  const brake = new Graphics()
    .rect(-LENGTH - 1.5, -HALF_WIDTH + 1, 3, 5)
    .rect(-LENGTH - 1.5, HALF_WIDTH - 6, 3, 5)
    .fill(COLOR.brake);
  player.addChild(new Graphics(playerBody), left, right, brake);
  root.addChild(npcLayer, player);

  const speedLabel = new BitmapText({
    text: "0",
    anchor: { x: 0, y: 0.5 },
    style: { fontFamily, fontSize: 22, fill: COLOR.line },
  });

  return {
    root,
    speedLabel,
    draw(level, previous, state, blend, pose, camera) {
      const { car } = state;
      place(player, pose);
      const lit =
        car.signal !== "off" &&
        Math.floor(car.signalTicks / BLINK_TICKS) % 2 === 0;
      left.visible = lit && car.signal === "left";
      right.visible = lit && car.signal === "right";
      brake.visible =
        state.held.includes("brake") || state.held.includes("emergencyBrake");

      while (npcs.length < state.npcs.length) {
        const npc = new Graphics(npcBody);
        npcs.push(npc);
        npcLayer.addChild(npc);
      }
      npcs.forEach((npc, index) => {
        const vehicle = state.npcs[index];
        npc.visible = vehicle !== undefined;
        if (!vehicle) return;
        const now = placePose(level, vehicle.place);
        const before = previous.npcs.find((v) => v.spawn === vehicle.spawn);
        place(
          npc,
          before ? blendPoses(placePose(level, before.place), now, blend) : now,
        );
      });

      speedLabel.text = String(Math.round(car.speed / MKMH_PER_KMH));
      speedLabel.position.set(
        camera.anchor.x +
          (camera.pixelsPerMetre * HALF_WIDTH) / WORLD_PER_M +
          LABEL_GAP_PX,
        camera.anchor.y + camera.pixelsPerMetre * 2.25,
      );
    },
    destroy() {
      npcBody.destroy();
      playerBody.destroy();
    },
  };
}
