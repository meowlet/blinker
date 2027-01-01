import { expect, test, type Page } from "@playwright/test";

import { startLawfulRun } from "./replay-drive";

type Shown = {
  turn: string | null;
  exit: string | null;
  metres: number | null;
  seconds: number;
};

async function shown(page: Page): Promise<Shown> {
  return page.evaluate(() => {
    const plate = document.querySelector<HTMLElement>(
      '[data-testid="hud-turn"]',
    );
    const time = document.querySelector('[data-testid="hud-time"]');
    const [minutes = "0", seconds = "0"] = (time?.textContent ?? "").split(":");
    return {
      turn: plate?.dataset.turn ?? null,
      exit: plate?.dataset.exit ?? null,
      metres: plate ? Number(plate.dataset.metres) : null,
      seconds: Number(minutes) * 60 + Number(seconds),
    };
  });
}

test("the next-turn plate counts down to the turn of a lawful drive and lets go after it, with the run still going", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const drive = await startLawfulRun(page);
  const read = () => shown(page);
  await expect(page.getByTestId("hud-time")).toHaveText("0:00");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");
  const start = await read();

  const first = await drive(read, (now) => (now.metres ?? 0) > 0);
  await expect(page.getByTestId("hud-turn").locator("img")).toBeVisible();
  await expect(page.getByTestId("hud-turn")).toContainText(`${first.metres} m`);

  const sameTarget = (now: Shown) =>
    now.turn === first.turn && now.exit === first.exit;
  const nearer = await drive(
    read,
    (now) =>
      sameTarget(now) &&
      now.metres !== null &&
      now.metres < (first.metres ?? 0) &&
      now.seconds > first.seconds,
  );
  expect(nearer.seconds).toBeGreaterThan(start.seconds);

  let least = nearer.metres ?? 0;
  const past = await drive(read, (now) => {
    if (!sameTarget(now) || now.metres === null || now.metres > least + 20)
      return true;
    least = Math.min(least, now.metres);
    return false;
  });
  await drive(read, (now) => now.seconds > past.seconds + 1);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  expect(errors).toEqual([]);
});
