import { ASSETS, type AssetId } from "@/game/assets/asset-ids";

const OVERSAMPLE = 2;
const MAX_DEVICE_RATIO = 3;

export type TextureNeed = { id: AssetId; pixelsPerMetre: number };

export function sizeCm(id: AssetId): { width: number; height: number } {
  const { widthM, lengthM } = ASSETS[id];
  return { width: widthM * 100, height: lengthM * 100 };
}

export function textureResolution(
  pixelsPerMetre: number,
  deviceRatio: number,
): number {
  const ratio = Math.min(MAX_DEVICE_RATIO, Math.max(1, deviceRatio));
  return (pixelsPerMetre * ratio * OVERSAMPLE) / 100;
}
