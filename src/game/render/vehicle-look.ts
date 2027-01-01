import { ASSETS, type AssetId, type LampPoint } from "@/game/assets/asset-ids";
import { BLINK_TICKS, blinkPhase } from "@/game/signal-blink";
import {
  BRAKE_MIN,
  EMERGENCY_BRAKE,
  LANE_CHANGE_TICKS,
} from "@/game/sim/tuning";
import { MKMH_PER_KMH } from "@/game/sim/units";

import { sizeCm, type TextureNeed } from "./asset-needs";
import { MAX_PIXELS_PER_METRE } from "./camera-zoom";
import type { Point } from "./geometry";
import { WORLD_PER_M } from "./palette";

export const WORLD_PER_CM = WORLD_PER_M / 100;
export const MAX_YAW = 0.07;
export const MAX_DIP = 0.03;
export const BRAKE_HOLD_MS = 250;
export const STOPPED_LAMP_MS = 2000;

const CAR_LOOKS = [
  "car-npc",
  "car-npc-red",
  "car-npc-green",
  "car-npc-sand",
  "car-npc",
  "car-npc-green",
  "car-npc-red",
  "car-npc-sand",
] as const satisfies readonly AssetId[];

export const BUS_UP_TO_MKMH = 25 * MKMH_PER_KMH;
export const LORRY_UP_TO_MKMH = 45 * MKMH_PER_KMH;

export type NpcLook = (typeof CAR_LOOKS)[number] | "bus-short" | "truck-short";
export type VehicleLook = NpcLook | "car-player";

export const VEHICLE_LOOKS: readonly VehicleLook[] = [
  "car-player",
  ...new Set(CAR_LOOKS),
  "bus-short",
  "truck-short",
];

export const VEHICLE_TEXTURES: readonly TextureNeed[] = VEHICLE_LOOKS.map(
  (id) => ({ id, pixelsPerMetre: MAX_PIXELS_PER_METRE }),
);

export function npcLook(spawn: number, cruiseMkmh: number): NpcLook {
  if (cruiseMkmh <= BUS_UP_TO_MKMH) return "bus-short";
  if (cruiseMkmh <= LORRY_UP_TO_MKMH) return "truck-short";
  const size = CAR_LOOKS.length;
  const index = ((Math.trunc(spawn) % size) + size) % size;
  return CAR_LOOKS[index] ?? "car-npc";
}

export function lampOffset(id: AssetId, [x, y]: LampPoint): Point {
  const { anchor } = ASSETS[id];
  const { width, height } = sizeCm(id);
  return {
    x: (x - width * anchor[0]) * WORLD_PER_CM,
    y: (y - height * anchor[1]) * WORLD_PER_CM,
  };
}

export function turned(offset: Point, rotation: number): Point {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return {
    x: offset.x * cos - offset.y * sin,
    y: offset.x * sin + offset.y * cos,
  };
}

export function blinkGlow(signalTicks: number, steady: boolean): number {
  const phase = blinkPhase(signalTicks);
  if (phase >= BLINK_TICKS) return 0;
  if (steady) return 1;
  return Math.sin((Math.PI * phase) / BLINK_TICKS) ** 0.6;
}

export function laneChangeYaw(
  ticksLeft: number,
  towardsRight: boolean,
): number {
  const done = Math.min(1, Math.max(0, 1 - ticksLeft / LANE_CHANGE_TICKS));
  const yaw = MAX_YAW * Math.sin(Math.PI * done);
  return towardsRight ? yaw : -yaw;
}

export function brakeDip(slowedBy: number): number {
  const share = (slowedBy - BRAKE_MIN) / (EMERGENCY_BRAKE - BRAKE_MIN);
  return MAX_DIP * Math.min(1, Math.max(0, share));
}

export function eased(
  current: number,
  target: number,
  deltaMs: number,
  timeMs: number,
): number {
  return current + (target - current) * (1 - Math.exp(-deltaMs / timeMs));
}

export function brakeLampMs(
  leftMs: number,
  slowedBy: number,
  speed: number,
  deltaMs: number,
): number {
  if (slowedBy <= 0) return Math.max(0, leftMs - deltaMs);
  return Math.max(leftMs, speed === 0 ? STOPPED_LAMP_MS : BRAKE_HOLD_MS);
}
