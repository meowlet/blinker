import { BitmapText, Container } from "pixi.js";

import { ASSETS } from "@/game/assets/asset-ids";
import { segmentOf, type Level } from "@/game/sim/level";
import type { Car, RunState } from "@/game/sim/run-state";
import { MKMH_PER_KMH } from "@/game/sim/units";

import type { Camera } from "./camera";
import { blendPoses, laneOffsetM, placePose, type Pose } from "./geometry";
import { COLOR } from "./palette";
import type { AssetBook } from "./asset-book";
import { AMBER_GLOW, glowTexture, RED_GLOW } from "./glow-texture";
import {
  blinkGlow,
  brakeDip,
  eased,
  laneChangeYaw,
  npcLook,
  type VehicleLook,
} from "./vehicle-look";
import { createVehicleSprite, type VehicleSprite } from "./vehicle-sprite";

const LABEL_GAP_PX = 18;
const LABEL_SIDE_M = ASSETS["car-player"].widthM / 2;
const YAW_TIME_MS = 90;
const DIP_TIME_MS = 110;
const BRAKE_HOLD_MS = 250;

export type VehiclesFrame = {
  previous: RunState;
  state: RunState;
  blend: number;
  player: Pose;
  camera: Camera;
  deltaMs: number;
  calm: boolean;
};

export type VehiclesView = {
  readonly root: Container;
  readonly speedLabel: BitmapText;
  draw(frame: VehiclesFrame): void;
  destroy(): void;
};

type Drawn = VehicleSprite & { yaw: number; dip: number; brakeMs: number };

function yawOf(level: Level, car: Car): number {
  const { place, laneChange } = car;
  if (laneChange === null || place.kind !== "segment") return 0;
  const segment = segmentOf(level, place.id);
  const right =
    laneOffsetM(segment, laneChange.to) > laneOffsetM(segment, place.lane);
  return laneChangeYaw(laneChange.ticksLeft, right);
}

export function createVehiclesView(
  level: Level,
  fontFamily: string,
  book: AssetBook,
): VehiclesView {
  const root = new Container();
  const npcBodies = new Container();
  const halos = new Container();
  const npcs = new Map<number, Drawn>();
  const glows = { amber: glowTexture(AMBER_GLOW), red: glowTexture(RED_GLOW) };

  function add(look: VehicleLook, layer: Container): Drawn {
    const sprite = createVehicleSprite(look, book, glows);
    layer.addChild(sprite.body);
    halos.addChild(sprite.halos);
    return { ...sprite, yaw: 0, dip: 0, brakeMs: 0 };
  }

  function settle(
    drawn: Drawn,
    yaw: number,
    dip: number,
    frame: VehiclesFrame,
  ) {
    const still = frame.calm || frame.state.tick === 0;
    drawn.yaw = still ? 0 : eased(drawn.yaw, yaw, frame.deltaMs, YAW_TIME_MS);
    drawn.dip = still ? 0 : eased(drawn.dip, dip, frame.deltaMs, DIP_TIME_MS);
  }

  const player = add("car-player", root);
  root.addChildAt(npcBodies, 0);
  root.addChild(halos);

  const speedLabel = new BitmapText({
    text: "0",
    anchor: { x: 0, y: 0.5 },
    style: { fontFamily, fontSize: 22, fill: COLOR.line },
  });

  return {
    root,
    speedLabel,
    draw(frame) {
      const { previous, state, blend, camera } = frame;
      const { car } = state;
      const glow =
        car.signal === "off" ? 0 : blinkGlow(car.signalTicks, frame.calm);
      const braking =
        state.held.includes("brake") || state.held.includes("emergencyBrake");
      const slowedBy = previous.car.speed - car.speed;
      settle(
        player,
        yawOf(level, car),
        braking ? brakeDip(slowedBy) : 0,
        frame,
      );
      player.show(frame.player, player.yaw, player.dip, {
        left: car.signal === "left" ? glow : 0,
        right: car.signal === "right" ? glow : 0,
        brake: braking ? 1 : 0,
      });

      for (const drawn of npcs.values()) drawn.hide();
      for (const vehicle of state.npcs) {
        const drawn =
          npcs.get(vehicle.spawn) ?? add(npcLook(vehicle.spawn), npcBodies);
        npcs.set(vehicle.spawn, drawn);
        const now = placePose(level, vehicle.place);
        const before = previous.npcs.find((v) => v.spawn === vehicle.spawn);
        const slowed = before ? before.speed - vehicle.speed : 0;
        if (state.tick === 0) drawn.brakeMs = 0;
        else if (slowed > 0 || vehicle.speed === 0)
          drawn.brakeMs = BRAKE_HOLD_MS;
        else drawn.brakeMs = Math.max(0, drawn.brakeMs - frame.deltaMs);
        settle(drawn, 0, brakeDip(slowed), frame);
        drawn.show(
          before ? blendPoses(placePose(level, before.place), now, blend) : now,
          0,
          drawn.dip,
          { left: 0, right: 0, brake: drawn.brakeMs > 0 ? 1 : 0 },
        );
      }

      speedLabel.text = String(Math.round(car.speed / MKMH_PER_KMH));
      speedLabel.position.set(
        camera.anchor.x + camera.pixelsPerMetre * LABEL_SIDE_M + LABEL_GAP_PX,
        camera.anchor.y + camera.pixelsPerMetre * 2.25,
      );
    },
    destroy() {
      glows.amber.destroy(true);
      glows.red.destroy(true);
    },
  };
}
