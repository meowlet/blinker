import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { KEYMAP } from "../src/game/input/keymap";
import { COMMANDS } from "../src/game/sim/commands";

type Shown = {
  turn: string | null;
  exit: string | null;
  metres: number | null;
  seconds: number;
  ended: boolean;
};

const REPLAYS = join(process.cwd(), "src/game/sim/replays");
const FRAME_MS = [17, 17, 16];
const READ_EVERY = 6;

function lawfulRun(): { keys: Map<number, [string, boolean][]>; last: number } {
  const stored: { events: [number, number, number][] } = JSON.parse(
    readFileSync(join(REPLAYS, "test-town-clean.json"), "utf8"),
  );
  const keys = new Map<number, [string, boolean][]>();
  let last = 0;
  for (const [tick, index, down] of stored.events) {
    const command = COMMANDS[index];
    const code = Object.keys(KEYMAP).find((key) => KEYMAP[key] === command);
    if (code === undefined) throw new Error(`no key for command ${index}`);
    keys.set(tick, [...(keys.get(tick) ?? []), [code, down === 1]]);
    last = Math.max(last, tick);
  }
  return { keys, last };
}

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
      ended: document.querySelector("dialog.result") !== null,
    };
  });
}

test("the next-turn plate counts down to the turn of a lawful drive and lets go after it, with the run still going", async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const { keys, last } = lawfulRun();

  await page.clock.install();
  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
  await page.clock.pauseAt(Date.now() + 2_000);
  await page.clock.fastForward(200);
  await page.clock.fastForward(8);
  await page.keyboard.press("KeyR");
  await page.clock.fastForward(16);

  await expect(page.getByTestId("hud-time")).toHaveText("0:00");
  await expect(page.getByTestId("hud-speed")).toHaveText("0");
  const start = await shown(page);
  expect(start.ended).toBe(false);

  let tick = 0;
  async function drive(until: (now: Shown) => boolean): Promise<Shown> {
    if (tick > last)
      throw new Error("the lawful run ran out before the plate changed");
    await (keys.get(tick) ?? []).reduce(
      (sent, [code, down]) =>
        sent.then(() =>
          down ? page.keyboard.down(code) : page.keyboard.up(code),
        ),
      Promise.resolve(),
    );
    await page.clock.fastForward(FRAME_MS[tick % 3] ?? 16);
    tick += 1;
    if (tick % READ_EVERY !== 0) return drive(until);
    const now = await shown(page);
    expect(now.ended, `the run ended at tick ${tick}`).toBe(false);
    return until(now) ? now : drive(until);
  }

  const first = await drive((now) => now.metres !== null && now.metres > 0);
  await expect(page.getByTestId("hud-turn").locator("img")).toBeVisible();
  await expect(page.getByTestId("hud-turn")).toContainText(`${first.metres} m`);

  const sameTarget = (now: Shown) =>
    now.turn === first.turn && now.exit === first.exit;
  const nearer = await drive(
    (now) =>
      sameTarget(now) &&
      now.metres !== null &&
      now.metres < (first.metres ?? 0) &&
      now.seconds > first.seconds,
  );
  expect(nearer.seconds).toBeGreaterThan(start.seconds);

  let least = nearer.metres ?? 0;
  const past = await drive((now) => {
    if (!sameTarget(now) || now.metres === null || now.metres > least + 20)
      return true;
    least = Math.min(least, now.metres);
    return false;
  });
  const later = await drive((now) => now.seconds > past.seconds + 1);
  expect(later.ended).toBe(false);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  expect(errors).toEqual([]);
});
