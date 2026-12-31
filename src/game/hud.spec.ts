import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import type { Level } from "@/game/sim/level";
import { initialState, type RunState } from "@/game/sim/run-state";
import { BONUS_SECONDS, PENALTY_SECONDS } from "@/game/sim/tuning";

import { hudOf, sameHud, secondsOf } from "./hud";
import { BLINK_TICKS } from "./signal-blink";

describe("secondsOf", () => {
  it("adds each entry at the seconds of its own code", () => {
    const seconds = { SMALL: 2, LARGE: 7 };
    expect(secondsOf([], seconds)).toBe(0);
    expect(
      secondsOf(
        [{ code: "SMALL" }, { code: "LARGE" }, { code: "SMALL" }],
        seconds,
      ),
    ).toBe(11);
    expect(secondsOf([{ code: "LARGE" }, { code: "SMALL" }], seconds)).toBe(9);
  });
});

describe("hudOf", () => {
  function start(): { level: Level; state: RunState } {
    const level = loadLevel("test-town");
    return { level, state: initialState(level) };
  }

  it("totals the bonus and penalty seconds of the run", () => {
    const { level, state } = start();
    expect(hudOf(level, state).bonusSeconds).toBe(0);

    const bonus = { code: "ROUNDABOUT_SIGNAL", tick: 1 } as const;
    const one = hudOf(level, { ...state, bonuses: [bonus] });
    expect(one.bonusSeconds).toBe(BONUS_SECONDS.ROUNDABOUT_SIGNAL);
    const three = hudOf(level, { ...state, bonuses: [bonus, bonus, bonus] });
    expect(three.bonusSeconds).toBe(3 * BONUS_SECONDS.ROUNDABOUT_SIGNAL);

    const charged = hudOf(level, {
      ...state,
      penalties: [
        { code: "RED_LIGHT", tick: 1 },
        { code: "NO_SIGNAL", tick: 2 },
      ],
    });
    expect(charged.penaltySeconds).toBe(
      PENALTY_SECONDS.RED_LIGHT + PENALTY_SECONDS.NO_SIGNAL,
    );
  });

  it("changes only when the indicator lamp flips, not on every tick of a blink", () => {
    const { level, state } = start();
    const at = (signalTicks: number) =>
      hudOf(level, {
        ...state,
        car: { ...state.car, signal: "left", signalTicks },
      });

    expect(at(0).signalLit).toBe(true);
    expect(sameHud(at(0), at(BLINK_TICKS - 1))).toBe(true);
    expect(at(BLINK_TICKS).signalLit).toBe(false);
    expect(sameHud(at(BLINK_TICKS - 1), at(BLINK_TICKS))).toBe(false);
    expect(sameHud(at(BLINK_TICKS), at(BLINK_TICKS * 2 - 1))).toBe(true);
    expect(hudOf(level, state).signalLit).toBe(false);
  });
});
