import { Texture } from "pixi.js";

const SIZE_PX = 128;

export const AMBER_GLOW = ["rgba(255,244,214,1)", "rgba(255,167,38,0.85)"];
export const RED_GLOW = ["rgba(255,226,220,1)", "rgba(255,59,48,0.85)"];

export function glowTexture(stops: readonly string[]): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE_PX;
  canvas.height = SIZE_PX;
  const context = canvas.getContext("2d");
  if (context) {
    const half = SIZE_PX / 2;
    const fade = context.createRadialGradient(half, half, 0, half, half, half);
    fade.addColorStop(0, stops[0] ?? "white");
    fade.addColorStop(0.25, stops[1] ?? "white");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = fade;
    context.fillRect(0, 0, SIZE_PX, SIZE_PX);
  }
  return Texture.from(canvas, true);
}
