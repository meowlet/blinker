import { describe, expect, it } from "vitest";
import { BLINK_INTERVAL_MS, INITIAL_STATE, step } from "./state";

describe("step", () => {
  it("stays lit until the first interval ends", () => {
    const state = step(INITIAL_STATE, BLINK_INTERVAL_MS - 1);
    expect(state).toMatchObject({ lit: true, blinks: 0 });
  });

  it("toggles once per interval", () => {
    const off = step(INITIAL_STATE, BLINK_INTERVAL_MS);
    const on = step(off, BLINK_INTERVAL_MS);
    expect(off).toMatchObject({ lit: false, blinks: 1 });
    expect(on).toMatchObject({ lit: true, blinks: 2 });
  });
});
