import { expect, test, type Page } from "@playwright/test";

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

async function openGame(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator(".stage-canvas canvas")).toBeVisible();
}

test("driving moves the speed, R restarts, and leaving the kerb with no signal costs 3 seconds", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openGame(page);

  const speed = page.getByTestId("hud-speed");
  const penalty = page.getByTestId("hud-penalty");
  await expect(speed).toHaveText("0");
  await expect(penalty).toHaveText("0");

  await page.keyboard.down("KeyW");
  await expect(speed).not.toHaveText("0");
  await page.keyboard.up("KeyW");

  await page.keyboard.press("KeyR");
  await expect(speed).toHaveText("0");

  await page.keyboard.down("KeyW");
  await page.keyboard.press("KeyA");
  await expect(penalty).toHaveText("3");
  await expect(page.getByText("Không xi nhan +3 giây")).toBeVisible();
  await page.keyboard.up("KeyW");

  expect(errors).toEqual([]);
});

test("Esc pauses the clock and Esc again resumes it", async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);

  const time = page.getByTestId("hud-time");
  const paused = page.getByText("Tạm dừng", { exact: true });
  await expect(time).not.toHaveText("0:00");
  await expect(paused).toBeHidden();

  await page.keyboard.press("Escape");
  await expect(paused).toBeVisible();
  const frozen = await time.textContent();
  await expect(time).toHaveText(frozen ?? "");

  await page.keyboard.press("Escape");
  await expect(paused).toBeHidden();
  await expect(time).not.toHaveText(frozen ?? "");

  expect(errors).toEqual([]);
});

test("running off the end of the oncoming lane voids the run, and the result panel restarts it", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await openGame(page);

  const penalty = page.getByTestId("hud-penalty");
  const status = page.getByTestId("result-status");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");
  await expect(status).toBeHidden();

  await page.keyboard.down("KeyW");
  await page.keyboard.press("KeyA");
  await expect(penalty).toHaveText("3");
  await expect(async () => {
    await page.keyboard.press("KeyA");
    await expect(penalty).toHaveText("6", { timeout: 300 });
  }).toPass();

  await expect(status).toHaveText("Đi ngược chiều, hủy đơn", {
    timeout: 45_000,
  });
  await page.keyboard.up("KeyW");
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("Không xi nhan ×2")).toBeVisible();
  await expect(panel.getByText("+6,0 giây")).toBeVisible();
  await expect(page.getByTestId("result-total")).toHaveText(/^\d+,\d giây$/);

  const again = panel.getByRole("button", { name: "Chơi lại" });
  await expect(again).toBeFocused();
  await page.keyboard.press("Space");

  await expect(status).toBeHidden();
  await expect(penalty).toHaveText("0");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");

  expect(errors).toEqual([]);
});
