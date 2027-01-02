import { expect, test, type Page } from "@playwright/test";

const CUES = 22;
const PEAK_FLOOR = 0.02;
const PEAK_CEILING = 0.5;
const LONGEST_MS = 1300;
const MASTER_GAIN = 0.8;
const CUE_GAIN = 2.5;
const BED_CEILING = 0.2;
const UNITY_SHARE = 0.1;
const BUSY_MS = 50;
const FULL_WITHIN_DB = 3;
const PRESSES = [1, 2, 3];

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

async function numberOf(row: ReturnType<Page["locator"]>, name: string) {
  return Number(await row.getAttribute(name));
}

async function open(page: Page): Promise<void> {
  await page.goto("/dev/sounds");
  await expect(page.locator("tr[data-cue][data-peak]")).toHaveCount(CUES);
}

test("every cue renders a signal under the ceiling", async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);

  const rows = page.locator("tr[data-cue]");
  await expect(rows).toHaveCount(CUES);
  const measured = await rows.evaluateAll((found) =>
    found.map((row) => ({
      id: row.getAttribute("data-cue"),
      peak: Number(row.getAttribute("data-peak")),
      rms: Number(row.getAttribute("data-rms")),
      ms: Number(row.getAttribute("data-ms")),
    })),
  );
  for (const { id, peak, rms, ms } of measured) {
    expect([id, peak >= PEAK_FLOOR && peak <= PEAK_CEILING]).toEqual([
      id,
      true,
    ]);
    expect([id, rms > 0 && rms < peak]).toEqual([id, true]);
    expect([id, ms > 0 && ms <= LONGEST_MS]).toEqual([id, true]);
  }

  const ms = (id: string) =>
    numberOf(page.locator(`tr[data-cue="${id}"]`), "data-ms");
  expect(await ms("signalTick")).toBeLessThanOrEqual(40);
  expect(await ms("fineMedium")).toBeGreaterThan(await ms("fineSmall"));
  expect(await ms("fineLarge")).toBeGreaterThan(await ms("fineMedium"));

  const road = page.locator('tr[data-bed="road"]');
  await expect(road).toHaveAttribute("data-peak", /\d/);
  expect(await numberOf(road, "data-peak")).toBeGreaterThan(0.001);
  expect(await numberOf(road, "data-peak")).toBeLessThanOrEqual(BED_CEILING);
  expect(errors).toEqual([]);
});

test("twenty large fines at once stay under full scale after the limiter", async ({
  page,
}) => {
  await open(page);
  const peak = (selector: string) =>
    numberOf(page.locator(selector), "data-peak");
  const dry = (await peak('tr[data-cue="fineLarge"]')) * MASTER_GAIN * CUE_GAIN;
  const one = await peak('tr[data-limited="one"]');
  const stack = await peak('tr[data-limited="stack"]');

  expect(one).toBeGreaterThan(dry * (1 - UNITY_SHARE));
  expect(one).toBeLessThan(dry * (1 + UNITY_SHARE));
  expect(stack).toBeGreaterThan(one);
  expect(stack).toBeLessThanOrEqual(1);
});

test("muting silences the master", async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);

  const signal = page.getByTestId("signal");
  const plays = page.getByTestId("plays");
  const listen = page.getByRole("button", { name: "Nghe fineLarge" });
  const mute = page.getByRole("button", { name: "Tắt tiếng" });
  await page.keyboard.press("KeyQ");
  await expect(page.getByTestId("sound-status")).toHaveText("Tiếng bật");

  await listen.click();
  await expect(signal).toHaveText("có");
  await expect(plays).toHaveAttribute("data-finished", "1");

  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await listen.click();
  await expect(plays).toHaveAttribute("data-finished", "2");
  await expect(signal).toHaveText("không");

  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await listen.click();
  await expect(signal).toHaveText("có");
  await expect(plays).toHaveAttribute("data-finished", "3");
  expect(errors).toEqual([]);
});

test("the road bed is silent at rest and sounds once it is raised", async ({
  page,
}) => {
  await open(page);
  const signal = page.getByTestId("signal");
  await page.keyboard.press("KeyQ");
  await expect(page.getByTestId("sound-status")).toHaveText("Tiếng bật");
  await expect(signal).toHaveText("không");

  await page.getByLabel("nền road").fill("1");
  await expect(signal).toHaveText("có");
});

test("an indicator tick played after 50 ms of busy main thread arrives at full level", async ({
  page,
}) => {
  await open(page);
  const heard = page.getByTestId("heard");
  const plays = page.getByTestId("plays");
  const listen = page.getByRole("button", { name: "Nghe signalTick" });
  await page.keyboard.press("KeyQ");
  await expect(page.getByTestId("sound-status")).toHaveText("Tiếng bật");
  const dry =
    (await numberOf(page.locator('tr[data-cue="signalTick"]'), "data-peak")) *
    MASTER_GAIN *
    CUE_GAIN;
  await page.evaluate((busy) => {
    document.addEventListener(
      "click",
      () => {
        const from = performance.now();
        while (performance.now() - from < busy);
      },
      true,
    );
  }, BUSY_MS);

  const lostAfter = async (press: number): Promise<number> => {
    await listen.click();
    await expect(plays).toHaveAttribute("data-finished", String(press));
    return 20 * Math.log10((await numberOf(heard, "data-peak")) / dry);
  };
  const lost = await PRESSES.reduce<Promise<number[]>>(
    async (before, press) => [...(await before), await lostAfter(press)],
    Promise.resolve([]),
  );
  expect(lost.map((db) => Math.abs(db) < FULL_WITHIN_DB)).toEqual(
    PRESSES.map(() => true),
  );
});
