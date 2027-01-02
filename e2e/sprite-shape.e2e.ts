import { expect, test, type Page } from "@playwright/test";

import { ASSETS } from "../src/game/assets/asset-ids";

const HALF_WIDTH_PX = 60;
const BAND = { top: 0.55, bottom: 0.88 };
const WHITE = 225;
const TOLERANCE = 0.25;

type Box = { width: number; height: number };

async function whiteBodyBox(page: Page): Promise<Box> {
  const canvas = page.locator(".stage-canvas canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("the canvas has no box");
  const shot = await page.screenshot({
    clip: {
      x: Math.round(box.x + box.width / 2) - HALF_WIDTH_PX,
      y: Math.round(box.y + box.height * BAND.top),
      width: HALF_WIDTH_PX * 2,
      height: Math.round(box.height * (BAND.bottom - BAND.top)),
    },
  });
  return page.evaluate(
    async ({ png, white }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const { naturalWidth: width, naturalHeight: height } = image;
      const context = new OffscreenCanvas(width, height).getContext("2d");
      if (!context) throw new Error("no 2d context");
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const isWhite = (at: number) =>
        Math.min(
          data[at * 4] ?? 0,
          data[at * 4 + 1] ?? 0,
          data[at * 4 + 2] ?? 0,
        ) >= white;
      const seen = new Uint8Array(width * height);
      let widest = { pixels: 0, left: 0, right: -1 };
      for (let start = 0; start < width * height; start++) {
        if (seen[start] === 1 || !isWhite(start)) continue;
        seen[start] = 1;
        const stack = [start];
        let pixels = 0;
        let [left, right] = [width, 0];
        for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
          const x = at % width;
          pixels += 1;
          left = Math.min(left, x);
          right = Math.max(right, x);
          const around = [
            x > 0 ? at - 1 : -1,
            x < width - 1 ? at + 1 : -1,
            at - width,
            at + width < width * height ? at + width : -1,
          ];
          for (const next of around) {
            if (next < 0 || seen[next] === 1 || !isWhite(next)) continue;
            seen[next] = 1;
            stack.push(next);
          }
        }
        if (pixels > widest.pixels) widest = { pixels, left, right };
      }
      let [top, bottom] = [height, -1];
      for (let y = 0; y < height; y++) {
        for (let x = widest.left; x <= widest.right; x++) {
          if (!isWhite(y * width + x)) continue;
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      return {
        width: widest.right - widest.left + 1,
        height: Math.max(0, bottom - top + 1),
      };
    },
    { png: shot.toString("base64"), white: WHITE },
  );
}

test("the player's car is drawn in the proportions of its drawing", async ({
  page,
}) => {
  const { widthM, lengthM } = ASSETS["car-player"];

  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");

  await expect(async () => {
    const box = await whiteBodyBox(page);
    const shape = box.width / box.height / (widthM / lengthM);
    expect(box.height, JSON.stringify(box)).toBeGreaterThan(20);
    expect(shape, JSON.stringify(box)).toBeGreaterThan(1 - TOLERANCE);
    expect(shape, JSON.stringify(box)).toBeLessThan(1 + TOLERANCE);
  }).toPass({ timeout: 10_000 });
});
