import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";

import type { RunState } from "./run-state";
import {
  codesOf,
  drive,
  driveUntil,
  nearEndOf,
  onSegment,
  type ScriptEntry,
} from "./testing";
import {
  CARGO_CURVE_GRACE_TICKS,
  CARGO_CURVE_REPEAT_TICKS,
  PENALTY_SECONDS,
} from "./tuning";
import { kmh } from "./units";

describe("CARGO_CURVE at a junction", () => {
  const cross = buildLevel(crossroads());
  const take = (
    exit: number,
    speed: number,
    signal: "off" | "left",
  ): RunState => {
    const from = nearEndOf(cross, 0, { speed, exit, signal, signalTicks: 80 });
    return driveUntil(cross, drive(cross, [], 1, from), (s) => onSegment(s));
  };

  it("is given once to a car above the safe speed of the turn and its margin", () => {
    expect(take(1, kmh(40), "left").penalties).toEqual([
      { code: "CARGO_CURVE", tick: CARGO_CURVE_GRACE_TICKS - 1 },
    ]);
    expect(codesOf(take(1, kmh(34) + 1, "left"))).toEqual(["CARGO_CURVE"]);
  });

  it("is not given within the margin", () => {
    expect(codesOf(take(1, kmh(34), "left"))).toEqual([]);
    expect(codesOf(take(1, kmh(30), "left"))).toEqual([]);
  });

  it("lets a car go straight on at any speed the limit allows", () => {
    expect(codesOf(take(2, kmh(54), "off"))).toEqual([]);
    expect(codesOf(take(2, kmh(54) + 1, "off"))).toEqual(["CARGO_CURVE"]);
  });
});

describe("CARGO_CURVE on a roundabout", () => {
  const ring = buildLevel(roundabout());
  const SECOND_ARC = 9;
  const round = (script: ScriptEntry[], speedKmh: number): RunState => {
    const from = nearEndOf(ring, 0, { speed: kmh(speedKmh), exit: 0 });
    return driveUntil(ring, from, (s) => onSegment(s, SECOND_ARC), script);
  };

  const cargo = (state: RunState) =>
    state.penalties
      .filter((penalty) => penalty.code === "CARGO_CURVE")
      .map((penalty) => penalty.tick);

  it("is given after the grace and then every 120 ticks of a steady pass above the safe speed", () => {
    const ticks = cargo(round([], 40));
    expect(ticks.length).toBeGreaterThan(1);
    ticks.slice(1).forEach((tick, n) => {
      expect(tick - (ticks[n] ?? 0)).toBe(CARGO_CURVE_REPEAT_TICKS);
    });
  });

  it("costs more in cargo fines alone to round the ring at 54 km/h than the time it saves over 30 km/h", () => {
    const fast = round([], 54);
    const safe = round([], 30);
    const savedMs = ((safe.tick - fast.tick) * 1000) / 60;
    const finedMs = cargo(fast).length * PENALTY_SECONDS.CARGO_CURVE * 1000;
    expect(codesOf(safe)).toEqual([]);
    expect(savedMs).toBeGreaterThan(0);
    expect(finedMs).toBeGreaterThan(savedMs);
  });

  it("is not given at the speed the ring is signed for, nor within the margin above it", () => {
    expect(codesOf(round([], 30))).toEqual([]);
    expect(cargo(round([], 34))).toEqual([]);
    expect(cargo(round([], 34.001))).not.toEqual([]);
  });

  it("is given again after the car has slowed to a safe speed in between", () => {
    const script: ScriptEntry[] = [
      [20, "brake", "press"],
      [70, "brake", "release"],
      [70, "throttle", "press"],
      [170, "throttle", "release"],
    ];
    const [first, second] = cargo(round(script, 40));
    expect(second).toBeGreaterThan(70);
    expect(((second ?? 0) - (first ?? 0)) % CARGO_CURVE_REPEAT_TICKS).not.toBe(
      0,
    );
  });
});
