import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";
import type { Level } from "@/game/sim/level";
import { initialState, type RunState } from "@/game/sim/run-state";
import { BONUS_SECONDS, PENALTY_SECONDS } from "@/game/sim/tuning";
import { metres } from "@/game/sim/units";

import { hudOf, sameHud, secondsOf } from "./hud";
import { exitIndex, lengthOf, ringRoute, turning } from "./testing-turns";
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

  it("carries the turn hint and changes only when something it shows does", () => {
    const built = buildLevel(crossroads());
    const from = built.start.segmentId;
    const left = turning(built, from, "left").to;
    const right = turning(built, from, "right").to;
    const level = { ...built, guide: [from, left] };
    const state = initialState(level);
    const road = lengthOf(level, from);
    const at = (fromEndM: number, exit = state.car.exit, id = from) =>
      hudOf(level, {
        ...state,
        car: {
          ...state.car,
          exit,
          place: { kind: "segment", id, lane: 0, pos: road - metres(fromEndM) },
        },
      });

    expect(at(48).turn).toEqual({
      turn: "left",
      exit: null,
      ordinal: null,
      metres: 50,
      onRoute: false,
      press: "left",
      rejoin: false,
    });
    expect(sameHud(at(48), at(46))).toBe(true);
    expect(sameHud(at(46), at(44))).toBe(false);
    const chosen = at(48, exitIndex(level, from, left));
    expect(chosen.turn?.onRoute).toBe(true);
    expect(sameHud(at(48), chosen)).toBe(false);
    expect(at(48, 0, right).turn).toMatchObject({
      turn: "uturn",
      rejoin: true,
    });
    expect(at(150).turn?.metres).toBe(150);
    expect(at(151).turn).toBeNull();
    expect(hudOf({ ...level, guide: [from] }, state).turn).toBeNull();
  });

  it("numbers a ring's exit from the entry it is given", () => {
    const built = buildLevel(roundabout());
    const level = { ...built, guide: ringRoute(built, 3) };
    const [first = -1, second = -1] = level.guide.slice(1);
    const state = initialState(level);
    const onRing: RunState = {
      ...state,
      car: {
        ...state.car,
        place: { kind: "segment", id: second, lane: 0, pos: 0 },
      },
    };
    expect(hudOf(level, onRing, first).turn?.exit).toBe(3);
    expect(hudOf(level, onRing, second).turn?.exit).toBe(2);
    expect(
      sameHud(hudOf(level, onRing, first), hudOf(level, onRing, second)),
    ).toBe(false);
  });

  it("carries the lane warning and changes when either side does", () => {
    const { level, state } = start();
    const clear = hudOf(level, state);
    expect(clear.laneBusy).toEqual({ left: false, right: false });
    const right = { left: false, right: true };
    const busy = hudOf(level, state, undefined, right);
    expect(busy.laneBusy).toBe(right);
    expect(sameHud(clear, busy)).toBe(false);
    const both = hudOf(level, state, undefined, { left: true, right: true });
    expect(sameHud(busy, both)).toBe(false);
    expect(sameHud(busy, hudOf(level, state, undefined, { ...right }))).toBe(
      true,
    );
  });
});
