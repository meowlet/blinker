import { Container } from "pixi.js";

import { segmentOf, type Level } from "@/game/sim/level";
import type { Car, RunState } from "@/game/sim/run-state";

import { aimedPose } from "./body-aim";
import { blendPoses, laneOffsetM, type Pose } from "./geometry";
import type { AssetBook } from "./asset-book";
import { AMBER_GLOW, glowTexture, RED_GLOW } from "./glow-texture";
import { npcSignal } from "./npc-signal";
import {
  blinkGlow,
  brakeDip,
  brakeLampMs,
  eased,
  laneChangeYaw,
  npcLook,
  type VehicleLook,
} from "./vehicle-look";
import { createVehicleSprite, type VehicleSprite } from "./vehicle-sprite";

const YAW_TIME_MS = 90;
const DIP_TIME_MS = 110;
const BLINK_SHIFT_TICKS = 7;

export type VehiclesFrame = {
  previous: RunState;
  state: RunState;
  blend: number;
  player: Pose;
  deltaMs: number;
  calm: boolean;
};

export type VehiclesView = {
  readonly root: Container;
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

  return {
    root,
    draw(frame) {
      const { previous, state, blend } = frame;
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
      const aimed = blendPoses(
        aimedPose(level, previous.car),
        aimedPose(level, car),
        blend,
      );
      const pose = { ...frame.player, heading: aimed.heading };
      player.show(pose, player.yaw, player.dip, {
        left: car.signal === "left" ? glow : 0,
        right: car.signal === "right" ? glow : 0,
        brake: braking ? 1 : 0,
      });

      for (const drawn of npcs.values()) drawn.hide();
      for (const vehicle of state.npcs) {
        const drawn =
          npcs.get(vehicle.spawn) ??
          add(
            npcLook(
              vehicle.spawn,
              level.traffic[vehicle.spawn]?.mkmh ?? Infinity,
            ),
            npcBodies,
          );
        npcs.set(vehicle.spawn, drawn);
        const now = aimedPose(level, vehicle);
        const before = previous.npcs.find((v) => v.spawn === vehicle.spawn);
        const slowed = before ? before.speed - vehicle.speed : 0;
        drawn.brakeMs =
          state.tick === 0
            ? 0
            : brakeLampMs(drawn.brakeMs, slowed, vehicle.speed, frame.deltaMs);
        settle(drawn, 0, brakeDip(slowed), frame);
        const side = npcSignal(level, vehicle);
        const blink =
          side === "off"
            ? 0
            : blinkGlow(
                state.tick + vehicle.spawn * BLINK_SHIFT_TICKS,
                frame.calm,
              );
        drawn.show(
          before ? blendPoses(aimedPose(level, before), now, blend) : now,
          0,
          drawn.dip,
          {
            left: side === "left" ? blink : 0,
            right: side === "right" ? blink : 0,
            brake: drawn.brakeMs > 0 ? 1 : 0,
          },
        );
      }
    },
    destroy() {
      glows.amber.destroy(true);
      glows.red.destroy(true);
    },
  };
}
