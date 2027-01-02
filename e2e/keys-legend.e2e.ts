import { expect, test } from "@playwright/test";

test("on a short screen the keys legend starts closed, and K or its button opens and closes it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
  const list = page.getByRole("list", { name: "Phím điều khiển" });
  const button = page.getByRole("button", { name: "Phím K" });

  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(list).toBeHidden();

  await page.keyboard.press("KeyK");
  await expect(list).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(list.getByRole("listitem")).toHaveCount(9);

  await page.keyboard.press("KeyK");
  await expect(list).toBeHidden();

  await button.click();
  await expect(list).toBeVisible();
  await page.setViewportSize({ width: 800, height: 700 });
  await expect(list).toBeVisible();
});

test("on a tall screen the keys legend starts open and follows the screen until K is pressed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
  const list = page.getByRole("list", { name: "Phím điều khiển" });

  await expect(list).toBeVisible();
  await page.setViewportSize({ width: 800, height: 500 });
  await expect(list).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(list).toBeVisible();

  await page.keyboard.press("KeyK");
  await expect(list).toBeHidden();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.keyboard.press("KeyK");
  await expect(list).toBeVisible();
});
