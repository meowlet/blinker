import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const REPLAYS = join(process.cwd(), "src/game/sim/replays");
const SAMPLES = ["test-town-clean", "test-town-reckless"];

function stored(file: string): string {
  return readFileSync(join(REPLAYS, file), "utf8").trim();
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

for (const name of SAMPLES)
  test(`this browser replays ${name} to the final state Node reached`, async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto("/dev/parity");

    const row = page.locator(`[data-replay="${name}"]`);
    await expect(row.getByTestId("final-state")).toHaveText(
      stored(`${name}.expected.json`),
    );
    await expect(row.getByTestId("verdict")).toHaveText("Khớp với Node");
    expect(errors).toEqual([]);
  });

test("a pasted replay is run in the browser and a broken one is refused", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto("/dev/parity");

  const input = page.getByLabel("Replay (JSON)");
  const run = page.getByRole("button", { name: "Chạy replay" });
  const state = page.getByTestId("pasted-state");
  const refusal = page.getByRole("main").getByRole("alert");
  await expect(state).toHaveCount(0);
  await expect(refusal).toHaveCount(0);

  await input.fill(stored("test-town-reckless.json"));
  await run.click();
  await expect(state).toHaveText(stored("test-town-reckless.expected.json"));
  await expect(page.getByTestId("pasted-summary")).toContainText("15341");

  await input.fill('{"levelId":"test-town","simVersion":1,"seed":0}');
  await run.click();
  await expect(refusal).toContainText("not a replay");
  await expect(state).toHaveCount(0);

  await input.fill("<img src=x onerror=alert(1)>");
  await run.click();
  await expect(refusal).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  expect(errors).toEqual([]);
});
