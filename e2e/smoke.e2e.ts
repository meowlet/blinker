import { expect, test } from "@playwright/test";

test("the game mounts and its simulation advances", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");

  const hud = page.getByTestId("hud-blinks");
  await expect(hud).toHaveText("0");
  await expect(page.locator(".stage-canvas canvas")).toBeVisible();
  await expect(hud).not.toHaveText("0");

  expect(errors).toEqual([]);
});
