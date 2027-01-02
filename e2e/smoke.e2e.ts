import { expect, test } from "@playwright/test";

test("the game mounts with its hud and the car speeds up while W is held", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");

  const speed = page.getByTestId("hud-speed");
  await expect(page.locator(".stage-canvas canvas")).toBeVisible();
  await expect(page.locator(".stage-canvas canvas")).toHaveCount(1);
  await expect(speed).toHaveText("0");
  await expect(page.getByTestId("hud-time")).toBeVisible();
  await expect(page.getByTestId("hud-penalty")).toHaveText("0");

  const keys = page.getByRole("list", { name: "Phím điều khiển" });
  await expect(keys).toBeVisible();
  const toggle = page.getByRole("button", { name: "Phím K" });
  await toggle.click();
  await expect(keys).toBeHidden();

  await page.keyboard.press("KeyK");
  await expect(keys).toBeVisible();
  await expect(toggle).not.toBeFocused();
  await page.keyboard.press("KeyK");
  await expect(keys).toBeHidden();

  await page.keyboard.down("KeyW");
  await expect(speed).not.toHaveText("0");
  await page.keyboard.up("KeyW");

  expect(errors).toEqual([]);
});
