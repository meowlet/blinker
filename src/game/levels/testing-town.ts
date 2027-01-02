import type { InputEvent } from "@/game/sim/commands";
import type { Level } from "@/game/sim/level";
import type { RunState } from "@/game/sim/run-state";
import { LAWFUL, PASSING, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly, type Flight } from "@/game/sim/testing-route";
import { kmh, seconds } from "@/game/sim/units";

const PEDALS = ["throttle", "brake"] as const;
const SLOWED_TO = kmh(10);

function draws(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

export type Variant = {
  delay: number;
  underKmh: number;
  brakes: { from: number; ticks: number }[];
};

export function variantOf(seed: number): Variant {
  const next = draws(seed * 7919 + 13);
  const delay = Math.floor(next() * seconds(10));
  const underKmh = 5 + Math.floor(next() * 6);
  const brakes = Array.from({ length: 6 }, () => ({
    from: delay + Math.floor(next() * seconds(150)),
    ticks: 30 + Math.floor(next() * 60),
  }));
  return { delay, underKmh, brakes };
}

function braking(state: RunState, events: InputEvent[]): InputEvent[] {
  const { tick, held } = state;
  const kept = events.filter(
    (event) => event.command !== "throttle" && event.command !== "brake",
  );
  const pedals: InputEvent[] = PEDALS.flatMap((command) => {
    const down = command === "brake";
    return down === held.includes(command)
      ? []
      : [{ tick, command, kind: down ? "press" : "release" }];
  });
  return [...kept, ...pedals];
}

export function flyVariant(
  level: Level,
  variant: Variant,
  base: Habits = LAWFUL,
): Flight {
  const habits: Habits = { ...base, overKmh: -variant.underKmh };
  return fly(level, (state) => {
    if (state.tick < variant.delay) return [];
    const events = pilot(level, state, habits);
    const early = variant.brakes.some(
      ({ from, ticks }) => state.tick >= from && state.tick < from + ticks,
    );
    return early && state.car.speed > SLOWED_TO
      ? braking(state, events)
      : events;
  });
}

export function sweepOf(level: Level, seeds: number[]): string[] {
  return seeds.flatMap((seed) => {
    const base = seed % 2 === 1 ? PASSING : LAWFUL;
    const flight = flyVariant(level, variantOf(seed), base);
    const clean = flight.end.status === "delivered" && flight.log.length === 0;
    return clean
      ? []
      : [`variant ${seed}: ${flight.end.status} ${flight.log.join("; ")}`];
  });
}
