import type { Level } from "@/game/sim/level";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly, type Flight } from "@/game/sim/testing-route";

const flights = new WeakMap<Level, Map<string, Flight>>();

export function flown(level: Level, habits: Habits = LAWFUL): Flight {
  const key = JSON.stringify(habits);
  const known = flights.get(level) ?? new Map<string, Flight>();
  flights.set(level, known);
  const kept = known.get(key);
  if (kept) return kept;
  const flight = fly(level, (state) => pilot(level, state, habits));
  known.set(key, flight);
  return flight;
}

export function codesIn({ log }: Flight): string[] {
  return [...new Set(log.map((line) => line.split(" ")[1] ?? ""))].sort();
}
