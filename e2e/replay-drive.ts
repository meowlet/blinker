import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";

import { KEYMAP } from "../src/game/input/keymap";
import { COMMANDS } from "../src/game/sim/commands";

const REPLAYS = join(process.cwd(), "src/game/sim/replays");
const FRAME_MS = [17, 17, 16];
const READ_EVERY = 12;

type Keys = Map<number, [string, boolean][]>;

function lawfulRun(): { keys: Keys; last: number } {
  const stored: { events: [number, number, number][] } = JSON.parse(
    readFileSync(join(REPLAYS, "test-town-clean.json"), "utf8"),
  );
  const keys: Keys = new Map();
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

export type Drive = <Shown>(
  read: () => Promise<Shown>,
  until: (now: Shown) => boolean,
) => Promise<Shown>;

export async function startLawfulRun(page: Page): Promise<Drive> {
  const { keys, last } = lawfulRun();
  await page.clock.install();
  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
  await page.clock.pauseAt(Date.now() + 2_000);
  await page.clock.fastForward(200);
  await page.clock.fastForward(8);
  await page.keyboard.press("KeyR");
  await page.clock.fastForward(16);

  let tick = 0;
  return async function drive<Shown>(
    read: () => Promise<Shown>,
    until: (now: Shown) => boolean,
  ): Promise<Shown> {
    if (tick > last)
      throw new Error("the lawful run ran out before the wanted change");
    await (keys.get(tick) ?? []).reduce(
      (sent, [code, down]) =>
        sent.then(() =>
          down ? page.keyboard.down(code) : page.keyboard.up(code),
        ),
      Promise.resolve(),
    );
    await page.clock.fastForward(FRAME_MS[tick % 3] ?? 16);
    tick += 1;
    if (tick % READ_EVERY !== 0) return drive(read, until);
    expect(
      await page.locator("dialog.result").count(),
      `the run ended at tick ${tick}`,
    ).toBe(0);
    const now = await read();
    return until(now) ? now : drive(read, until);
  };
}
