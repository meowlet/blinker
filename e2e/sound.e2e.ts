import { expect, test, type Page } from "@playwright/test";

const HEARD = 0.05;
const SILENT = 0.001;
const MUTED_FOR_MS = 800;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

async function open(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
}

function control(page: Page) {
  return page.getByRole("button", { name: /tiếng/i });
}

async function peak(page: Page): Promise<number> {
  return Number(
    await page.locator(".stage-canvas").getAttribute("data-sound-peak"),
  );
}

test("the sound control waits for a key, then the indicator it switched on ticks at the master", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  const sound = control(page);
  await expect(sound).toHaveAttribute("data-sound", "locked");
  await expect(sound).toHaveText(/Tiếng: bấm phím bất kỳ để bật/);
  expect(await peak(page)).toBe(0);

  await page.keyboard.press("KeyQ");
  await expect(sound).toHaveAttribute("data-sound", "on");
  await expect(sound).toHaveText(/Tiếng bật/);
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => peak(page)).toBeGreaterThan(HEARD);
  expect(errors).toEqual([]);
});

test("M mutes and unmutes, the master goes silent, and the choice survives a reload", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  const sound = control(page);
  await page.keyboard.press("KeyQ");
  await expect(sound).toHaveAttribute("data-sound", "on");
  await expect.poll(() => peak(page)).toBeGreaterThan(HEARD);

  await page.keyboard.press("KeyM");
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await expect(sound).toHaveText(/Tiếng tắt/);
  await expect.poll(() => peak(page)).toBeLessThan(SILENT);

  await page.reload();
  await expect(page.locator(".stage")).toHaveAttribute("data-ready", "true");
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await expect(sound).toHaveText(/Tiếng tắt/);
  await page.keyboard.press("KeyQ");
  await expect(sound).toHaveAttribute("data-sound", "on");
  await expect(page.getByTestId("hud-lamp-left")).toHaveAttribute(
    "data-on",
    "true",
  );
  await page.waitForTimeout(MUTED_FOR_MS);
  expect(await peak(page)).toBeLessThan(SILENT);

  await page.keyboard.press("KeyM");
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await expect(sound).toHaveText(/Tiếng bật/);
  await expect.poll(() => peak(page)).toBeGreaterThan(HEARD);
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await expect(sound).not.toBeFocused();
  expect(errors).toEqual([]);
});

test("a pause holds the road sound and the indicator, and running again brings them back", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  const sound = control(page);
  await page.keyboard.press("KeyQ");
  await expect(sound).toHaveAttribute("data-sound", "on");
  await page.keyboard.down("KeyW");
  await expect(page.getByTestId("hud-speed")).not.toHaveText("0");
  await expect.poll(() => peak(page)).toBeGreaterThan(HEARD);

  await page.keyboard.press("Escape");
  await expect(page.locator(".stage-paused")).toBeVisible();
  await expect.poll(() => peak(page)).toBeLessThan(SILENT);

  await page.keyboard.press("Escape");
  await expect(page.locator(".stage-paused")).toBeHidden();
  await expect.poll(() => peak(page)).toBeGreaterThan(HEARD);
  await page.keyboard.up("KeyW");
  expect(errors).toEqual([]);
});

test("the game runs when audio cannot start", async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", {
      value: function AudioContext() {
        throw new Error("no audio here");
      },
    });
  });
  await open(page);
  const sound = control(page);
  const speed = page.getByTestId("hud-speed");
  await expect(speed).toHaveText("0");

  await page.keyboard.down("KeyW");
  await expect(speed).not.toHaveText("0");
  await page.keyboard.up("KeyW");
  await expect(sound).toHaveAttribute("data-sound", "failed");
  await expect(sound).toHaveText(/Không có tiếng/);
  await expect(sound).toBeDisabled();
  expect(await peak(page)).toBe(0);
  expect(errors).toEqual([]);
});

test("a run and three restarts leave one open audio context", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const counts = { made: 0, closed: 0 };
    const Real = window.AudioContext;
    class Counted extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        counts.made += 1;
      }
      override close(): Promise<void> {
        counts.closed += 1;
        return super.close();
      }
    }
    Object.defineProperty(window, "AudioContext", { value: Counted });
    Object.defineProperty(window, "audioContexts", { value: counts });
  });
  const counts = () =>
    page.evaluate(() =>
      "audioContexts" in window ? window.audioContexts : null,
    );
  await open(page);
  expect(await counts()).toEqual({ made: 0, closed: 0 });

  await page.keyboard.press("KeyQ");
  await expect(control(page)).toHaveAttribute("data-sound", "on");
  expect(await counts()).toEqual({ made: 1, closed: 0 });

  const time = page.getByTestId("hud-time");
  const again = async () => {
    await expect(time).not.toHaveText("0:00");
    await page.keyboard.press("KeyR");
    await expect(time).toHaveText("0:00");
  };
  await again();
  await again();
  await again();
  await expect(control(page)).toHaveAttribute("data-sound", "on");
  expect(await counts()).toEqual({ made: 1, closed: 0 });
});
