import { BitmapFont } from "pixi.js";

let installed = 0;

export type LabelFont = { family: string; destroy(): void };

export function installLabelFont(): LabelFont {
  installed += 1;
  const family = `blinker-label-${installed}`;
  BitmapFont.install({
    name: family,
    chars: "0123456789",
    resolution: 2,
    style: {
      fontFamily: "system-ui, sans-serif",
      fontSize: 48,
      fontWeight: "700",
      fill: 0xffffff,
    },
  });
  return {
    family,
    destroy() {
      BitmapFont.uninstall(family);
    },
  };
}
