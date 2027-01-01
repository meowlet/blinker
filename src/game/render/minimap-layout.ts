import type { Level } from "@/game/sim/level";

const MM_PER_M = 1000;
export const MINIMAP_PAD_PX = 10;
export const MINIMAP_MIN_SIDE = 0.5;

export type MinimapLayout = {
  width: number;
  height: number;
  scale: number;
  offset: [number, number];
};

export type BoundsM = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export function minimapSizePx(width: number, height: number): number {
  return Math.round(Math.min(160, Math.max(110, Math.min(width, height) / 5)));
}

export function minimapEdgePx(width: number, height: number): [number, number] {
  return [Math.max(10, width * 0.012), Math.max(10, height * 0.016)];
}

export function townBoundsM(level: Level): BoundsM {
  const bounds = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
  };
  const shapes = [
    ...level.segments.map((segment) => segment.shape),
    ...level.junctions.flatMap((j) => j.connectors.map((c) => c.shape)),
  ];
  for (const shape of shapes)
    for (const [x, y] of shape) {
      bounds.minX = Math.min(bounds.minX, x / MM_PER_M);
      bounds.maxX = Math.max(bounds.maxX, x / MM_PER_M);
      bounds.minY = Math.min(bounds.minY, y / MM_PER_M);
      bounds.maxY = Math.max(bounds.maxY, y / MM_PER_M);
    }
  return bounds;
}

export function minimapLayout(level: Level, sizePx: number): MinimapLayout {
  const { minX, maxX, minY, maxY } = townBoundsM(level);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const room = sizePx - 2 * MINIMAP_PAD_PX;
  const scale = room / Math.max(spanX, spanY);
  const least = Math.round(sizePx * MINIMAP_MIN_SIDE);
  const width = Math.max(least, Math.round(spanX * scale + 2 * MINIMAP_PAD_PX));
  const height = Math.max(
    least,
    Math.round(spanY * scale + 2 * MINIMAP_PAD_PX),
  );
  return {
    width,
    height,
    scale,
    offset: [
      (width - spanX * scale) / 2 - minX * scale,
      (height - spanY * scale) / 2 + maxY * scale,
    ],
  };
}

export function toMinimap(
  { scale, offset }: MinimapLayout,
  xM: number,
  yM: number,
): [number, number] {
  return [offset[0] + xM * scale, offset[1] - yM * scale];
}
