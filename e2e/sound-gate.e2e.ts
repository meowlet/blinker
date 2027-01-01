import { expect, test } from "@playwright/test";

const BOARD_MOUNTED = "sound board mounted";
const GATE_SETTLE_MS = 500;

test.use({ trace: "off" });

test("Escape alone leaves the sound locked, a letter key turns it on and a cue reaches the master", async ({
  page,
}) => {
  await page.addInitScript((mounted) => {
    window.addEventListener(
      "keydown",
      (event) => console.info(`key ${event.code}`),
      true,
    );
    new MutationObserver((_, observer) => {
      if (document.querySelector("tr[data-peak]") === null) return;
      observer.disconnect();
      console.info(mounted);
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-peak"],
    });
  }, BOARD_MOUNTED);
  const said = (text: string) =>
    page.waitForEvent("console", {
      predicate: (message) => message.text() === text,
    });
  const mounted = said(BOARD_MOUNTED);
  await page.goto("/dev/sounds");
  await mounted;

  const escaped = said("key Escape");
  await page.keyboard.press("Escape");
  await escaped;
  await page.waitForTimeout(GATE_SETTLE_MS);
  const status = page.getByTestId("sound-status");
  const signal = page.getByTestId("signal");
  await expect(status).toHaveAttribute("data-sound", "locked");
  await expect(status).toHaveText("Tiếng: bấm phím bất kỳ để bật");
  await expect(signal).toHaveText("không");

  await page.keyboard.press("KeyQ");
  await expect(status).toHaveAttribute("data-sound", "on");
  await expect(status).toHaveText("Tiếng bật");
  await expect(signal).toHaveText("không");

  await page.getByRole("button", { name: "Nghe signalTick" }).click();
  await expect(signal).toHaveText("có");
});
