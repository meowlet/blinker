import { expect, test, type Locator, type Page } from "@playwright/test";

type Shown = { turn: string; metres: number } | null;

const SIGNAL_KEY: Partial<Record<string, string>> = {
  left: "KeyQ",
  uturn: "KeyQ",
  right: "KeyE",
};

const EXIT_KEY: Partial<Record<string, string>> = {
  left: "ArrowLeft",
  uturn: "ArrowLeft",
  right: "ArrowRight",
};

async function shownBy(hint: Locator): Promise<Shown> {
  if (!(await hint.isVisible())) return null;
  const turn = await hint.getAttribute("data-turn");
  const metres = Number(await hint.getAttribute("data-metres"));
  return turn === null ? null : { turn, metres };
}

async function holdSpeed(page: Page, kmh: number): Promise<void> {
  const speed = Number(await page.getByTestId("hud-speed").innerText());
  if (speed < kmh) await page.keyboard.down("KeyW");
  else await page.keyboard.up("KeyW");
}

test("the next-turn plate names the turn ahead, counts the metres down, and lets go once the car is past it", async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
  const hint = page.getByTestId("hud-turn");
  const speed = page.getByTestId("hud-speed");
  await expect(speed).toHaveText("0");

  await page.keyboard.press("KeyQ");
  await page.keyboard.down("KeyW");
  await expect(speed).not.toHaveText("0");
  await expect(page.getByTestId("hud-time")).not.toHaveText("0:00");
  await page.keyboard.press("KeyA");

  await expect
    .poll(
      async () => {
        await holdSpeed(page, 30);
        return shownBy(hint);
      },
      { timeout: 60_000, intervals: [100] },
    )
    .not.toBeNull();
  const first = await shownBy(hint);
  if (first === null) throw new Error("the plate left before it was read");
  expect(["left", "right", "uturn", "roundabout"]).toContain(first.turn);
  await expect(hint).toContainText(first.metres === 0 ? "Ngay" : /\d+\s*m/);
  await expect(hint.locator("img")).toBeVisible();

  const exitKey = EXIT_KEY[first.turn];
  const signalKey = SIGNAL_KEY[first.turn];
  if (exitKey !== undefined) await page.keyboard.press(exitKey);
  if (signalKey !== undefined) await page.keyboard.press(signalKey);

  let nearest = first.metres;
  await expect
    .poll(
      async () => {
        await holdSpeed(page, 25);
        const now = await shownBy(hint);
        if (now === null) return "gone";
        if (now.turn !== first.turn || now.metres > nearest + 20) return "next";
        nearest = Math.min(nearest, now.metres);
        return "same";
      },
      { timeout: 90_000, intervals: [100] },
    )
    .not.toBe("same");
  await page.keyboard.up("KeyW");
  if (first.metres > 0) expect(nearest).toBeLessThan(first.metres);

  expect(errors).toEqual([]);
});
