import { expect, test, type Locator, type Page } from "@playwright/test";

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
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
}

async function numberIn(locator: Locator): Promise<number> {
  return Number.parseFloat((await locator.innerText()).replace(",", "."));
}

function notice(page: Page, rule: string): Locator {
  return page
    .getByRole("status", { name: "Thông báo" })
    .getByRole("paragraph")
    .filter({ has: page.getByText(rule, { exact: true }) });
}

async function staysFor(ms: number, change: Promise<void>): Promise<void> {
  await expect(change).rejects.toThrow(`${ms}ms`);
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
  await expect(notice(page, "Không xi nhan")).toContainText(/\+3\s*giây/);
  await page.keyboard.up("KeyW");

  expect(errors).toEqual([]);
});

test("a penalty notice names the rule, says what to do instead, states the cost, then leaves", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openGame(page);

  const charged = notice(page, "Không xi nhan");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");
  await expect(charged).toBeHidden();

  await page.keyboard.down("KeyW");
  await page.keyboard.press("KeyA");

  await expect(charged).toBeVisible();
  await expect(
    charged.getByText("Bật xi nhan trước khi chuyển làn hoặc rẽ."),
  ).toBeVisible();
  await expect(charged.getByText("+3", { exact: true })).toBeVisible();
  await expect(charged.getByText("giây", { exact: true })).toBeVisible();
  await page.keyboard.up("KeyW");

  await expect(charged).toBeHidden();

  expect(errors).toEqual([]);
});

test("the kerb holds the car at 20 km/h until it pulls out with a signal", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openGame(page);

  const speed = page.getByTestId("hud-speed");
  await expect(speed).toHaveText("0");

  await page.keyboard.press("KeyQ");
  await page.keyboard.down("KeyW");
  await expect(speed).toHaveText("20");
  await staysFor(600, expect(speed).not.toHaveText("20", { timeout: 600 }));

  await page.keyboard.press("KeyA");
  await expect.poll(() => numberIn(speed)).toBeGreaterThan(25);
  await expect(page.getByTestId("hud-penalty")).toHaveText("0");
  await page.keyboard.up("KeyW");

  expect(errors).toEqual([]);
});

test("Space still brakes after Tab, and the keys legend never takes the keyboard", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openGame(page);

  const penalty = page.getByTestId("hud-penalty");
  await page.keyboard.down("KeyW");
  await expect(page.getByTestId("hud-speed")).not.toHaveText("0");
  await expect(penalty).toHaveText("0");

  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Phím K" })).not.toBeFocused();
  await page.keyboard.press("Space");

  await expect(penalty).toHaveText("3");
  await expect(notice(page, "Phanh gấp, hàng bị xô")).toContainText(
    /\+3\s*giây/,
  );
  await expect(
    page.getByRole("list", { name: "Phím điều khiển" }),
  ).toBeVisible();
  await page.keyboard.up("KeyW");

  expect(errors).toEqual([]);
});

test("Esc freezes the clock and the penalty line, and a key held through the pause still drives", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openGame(page);

  const time = page.getByTestId("hud-time");
  const speed = page.getByTestId("hud-speed");
  const paused = page.getByText("Tạm dừng", { exact: true });
  const flash = notice(page, "Không xi nhan");
  await expect(paused).toBeHidden();

  await page.keyboard.down("KeyW");
  await page.keyboard.press("KeyA");
  await expect(flash).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(paused).toBeVisible();
  const frozenTime = await time.innerText();
  const frozenSpeed = await numberIn(speed);
  await Promise.all([
    staysFor(3500, expect(time).not.toHaveText(frozenTime, { timeout: 3500 })),
    staysFor(3500, expect(flash).toBeHidden({ timeout: 3500 })),
  ]);

  await page.keyboard.press("Escape");
  await expect(paused).toBeHidden();
  await expect(time).not.toHaveText(frozenTime);
  await expect(flash).toBeHidden();
  await expect
    .poll(() => numberIn(speed))
    .toBeGreaterThan(Math.max(frozenSpeed, 10) + 5);
  await page.keyboard.up("KeyW");

  expect(errors).toEqual([]);
});

test("the run pauses when the window loses focus", async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);

  const paused = page.getByText("Tạm dừng", { exact: true });
  await expect(page.getByTestId("hud-time")).not.toHaveText("0:00");
  await expect(paused).toBeHidden();

  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(paused).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(paused).toBeHidden();

  expect(errors).toEqual([]);
});

test("a cancelled run shows the result panel, keeps it through a held Space, and Enter restarts", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await openGame(page);

  const penalty = page.getByTestId("hud-penalty");
  const panel = page.getByRole("dialog");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");
  await expect(panel).toBeHidden();

  await page.keyboard.down("Control");
  await page.keyboard.down("Space");
  await page.keyboard.up("Control");

  await page.keyboard.down("KeyW");
  await expect(async () => {
    await page.keyboard.press("KeyA");
    await expect(panel).toBeVisible({ timeout: 250 });
  }).toPass({ timeout: 90_000 });
  await page.keyboard.up("KeyW");

  await expect(panel).toHaveAttribute("data-status", /^(voided|crashed)$/);
  await expect(page.getByTestId("result-status")).toHaveText(/hủy đơn/i);
  await expect(page.getByTestId("result-total")).toHaveText("Không tính điểm");

  const shownPenalty = await numberIn(penalty);
  expect(shownPenalty).toBeGreaterThanOrEqual(3);
  const lines = await panel.getByTestId("result-penalty").allInnerTexts();
  const listed = lines.map((line) => Number.parseFloat(line.replace(",", ".")));
  expect(listed.reduce((sum, seconds) => sum + seconds, 0)).toBe(shownPenalty);
  const [minutes = "", seconds = ""] = (
    await page.getByTestId("hud-time").innerText()
  ).split(":");
  const time = page.getByTestId("result-time");
  const timeMs = Number(await time.getAttribute("data-ms"));
  expect(Math.floor(timeMs / 1000)).toBe(
    Number(minutes) * 60 + Number(seconds),
  );
  expect(await numberIn(time)).toBe(Math.round(timeMs / 100) / 10);

  const again = panel.getByRole("button", { name: "Chơi lại" });
  await expect(again).toBeFocused();
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  await staysFor(1000, expect(panel).toBeHidden({ timeout: 1000 }));
  await page.mouse.click(5, 5);
  await expect(again).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(again).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(panel).toBeHidden();
  await expect(penalty).toHaveText("0");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");

  expect(errors).toEqual([]);
});
