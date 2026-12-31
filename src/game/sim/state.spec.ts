import { describe, expect, it } from "vitest";
import { BLINK_INTERVAL_TICKS, INITIAL_STATE, step } from "./state";

function run(ticks: number) {
  let state = INITIAL_STATE;
  for (let i = 0; i < ticks; i += 1) state = step(state);
  return state;
}

describe("step", () => {
  it("advances one tick at a time", () => {
    expect(run(3).tick).toBe(3);
  });

  it("stays lit until the first interval ends", () => {
    expect(run(BLINK_INTERVAL_TICKS - 1)).toMatchObject({
      lit: true,
      blinks: 0,
    });
  });

  it("toggles once per interval", () => {
    expect(run(BLINK_INTERVAL_TICKS)).toMatchObject({ lit: false, blinks: 1 });
    expect(run(BLINK_INTERVAL_TICKS * 2)).toMatchObject({
      lit: true,
      blinks: 2,
    });
  });
});
