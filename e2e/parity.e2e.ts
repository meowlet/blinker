import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const REPLAYS = join(process.cwd(), "src/game/sim/replays");
const SAMPLES = ["test-town-clean", "test-town-reckless", "test-town-red"];

function stored(file: string): string {
  return readFileSync(join(REPLAYS, file), "utf8").trim();
}

function ticksIn(expected: string): number {
  const parsed: { score: { ticks: number } } = JSON.parse(expected);
  return parsed.score.ticks;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

const RUN = { timeout: 45_000 };
const TOO_LONG = 2_000_001;

test.describe.configure({ timeout: 90_000 });

for (const name of SAMPLES)
  test(`this browser replays ${name} to the end, trace and score Node reached`, async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto("/dev/parity");

    const row = page.locator(`[data-replay="${name}"]`);
    await expect(row.getByTestId("outcome")).toHaveText(
      stored(`${name}.expected.json`),
      RUN,
    );
    await expect(row.getByTestId("verdict")).toHaveText("Khớp với Node", RUN);
    expect(errors).toEqual([]);
  });

test("a pasted replay is run in the browser and broken ones are refused, each for its own reason", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto("/dev/parity");

  const input = page.getByLabel("Replay (JSON)");
  const run = page.getByRole("button", { name: "Chạy replay" });
  const outcome = page.getByTestId("pasted-outcome");
  const refusal = page.getByRole("main").getByRole("alert");
  await expect(outcome).toHaveCount(0);
  await expect(refusal).toHaveCount(0);

  await input.fill(stored("test-town-reckless.json"));
  await run.click();
  await expect(outcome).toHaveText(
    stored("test-town-reckless.expected.json"),
    RUN,
  );
  await expect(page.getByTestId("pasted-summary")).toContainText(
    `${ticksIn(stored("test-town-reckless.expected.json"))} bước`,
  );
  await expect(refusal).toHaveCount(0);

  await input.fill('{"levelId":"test-town","simVersion":1,"seed":0}');
  await run.click();
  await expect(refusal).toContainText("not a replay");
  await expect(outcome).toHaveCount(0);

  await input.fill("<img src=x onerror=alert(1)>");
  await run.click();
  await expect(refusal).not.toContainText("not a replay");
  await expect(refusal).toContainText("Không chạy được");
  await expect(page.locator("img")).toHaveCount(0);

  await input.fill("x".repeat(TOO_LONG));
  await run.click();
  await expect(refusal).toContainText("replay quá dài");
  expect(errors).toEqual([]);
});
