import { Graphics } from "pixi.js";
import type { SimState } from "@/game/sim/state";

const SIZE = 160;
const DIM_ALPHA = 0.15;

export type BlinkerView = {
  readonly root: Graphics;
  draw(state: SimState): void;
};

export function createBlinkerView(): BlinkerView {
  const root = new Graphics()
    .roundRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE, 16)
    .fill(0xffd34d);

  return {
    root,
    draw(state) {
      root.alpha = state.lit ? 1 : DIM_ALPHA;
    },
  };
}
