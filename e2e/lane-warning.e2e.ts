import { expect, test, type Page } from "@playwright/test";

import { startLawfulRun } from "./replay-drive";

type Shown = { left: boolean; right: boolean; seconds: number };

async function shown(page: Page): Promise<Shown> {
  return page.evaluate(() => {
    const busy = (side: string) =>
      document.querySelector<HTMLElement>(`[data-testid="hud-lamp-${side}"]`)
        ?.dataset.busy === "true";
    const time = document.querySelector('[data-testid="hud-time"]');
    const [minutes = "0", seconds = "0"] = (time?.textContent ?? "").split(":");
    return {
      left: busy("left"),
      right: busy("right"),
      seconds: Number(minutes) * 60 + Number(seconds),
    };
  });
}

test("a lane arrow turns into a barred arrow while a vehicle is beside or close behind in that lane, then clears", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const drive = await startLawfulRun(page);
  const read = () => shown(page);
  const barred = page.getByRole("img", { name: /có xe, chưa sang được/ });

  expect(await read()).toMatchObject({ left: false, right: false });
  await expect(barred).toHaveCount(0);

  const warned = await drive(read, (now) => now.left || now.right);
  const side = warned.left ? "left" : "right";
  await expect(barred).toHaveCount(1);
  await expect(
    page.getByTestId(`hud-lamp-${side}`).getByRole("img", {
      name: /có xe, chưa sang được/,
    }),
  ).toBeVisible();

  const cleared = await drive(read, (now) => !now.left && !now.right);
  expect(cleared.seconds).toBeGreaterThanOrEqual(warned.seconds);
  await expect(barred).toHaveCount(0);
  await drive(read, (now) => now.seconds > cleared.seconds + 1);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
