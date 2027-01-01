import { placePose } from "@/game/render/geometry";
import { segmentOf, type Level } from "@/game/sim/level";
import { pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly, type Flight } from "@/game/sim/testing-route";

import { look, watching } from "./testing-meetings";
import { pictureAt, within, type Moment } from "./testing-view";

export const LEGS = [
  "depot",
  "avenue",
  "merge",
  "ring",
  "highway",
  "bend",
  "major-w",
  "delivery",
] as const;
export type Leg = (typeof LEGS)[number];
export type LegStats = {
  ticks: number;
  aheadTicks: number;
  nearTicks: number;
  framedTicks: number;
};
export type Density = {
  flight: Flight;
  legs: Record<Leg, LegStats>;
  longestQuietTicks: number;
  longestAloneTicks: number;
};

const ROADS: Leg[] = ["depot", "avenue", "merge", "highway", "bend", "major-w"];
const STOPS = ["red", "yellow"];

export function legOf(level: Level, segmentId: number): Leg {
  if (segmentOf(level, segmentId).ring) return "ring";
  const roads = level.guide.filter((id) => !segmentOf(level, id).ring);
  return ROADS[roads.indexOf(segmentId)] ?? "delivery";
}

export function measure(level: Level, habits: Habits): Density {
  const none = (): LegStats => ({
    ticks: 0,
    aheadTicks: 0,
    nearTicks: 0,
    framedTicks: 0,
  });
  const legs: Record<Leg, LegStats> = {
    depot: none(),
    avenue: none(),
    merge: none(),
    ring: none(),
    highway: none(),
    bend: none(),
    "major-w": none(),
    delivery: none(),
  };
  const past: Moment[] = [];
  const longest = { quiet: 0, alone: 0 };
  let quiet = 0;
  let alone = 0;
  const flight = fly(level, (state) => {
    const { car, npcs } = state;
    past.push({
      pose: placePose(level, car.place, car.laneChange),
      speed: car.speed,
    });
    const now = look(level, state);
    if (now && car.place.kind === "segment") {
      const stats = legs[legOf(level, car.place.id)];
      const picture = pictureAt(level, past);
      const framed =
        picture !== null &&
        npcs.some(
          (npc) => within(picture, placePose(level, npc.place, null)) !== null,
        );
      stats.ticks += 1;
      if (now.ahead.length > 0) stats.aheadTicks += 1;
      if (now.ahead.length + now.beside.length > 0) stats.nearTicks += 1;
      if (framed) stats.framedTicks += 1;
      alone = watching(now) ? 0 : alone + 1;
      quiet = alone > 0 && !STOPS.includes(now.light ?? "") ? quiet + 1 : 0;
      longest.alone = Math.max(longest.alone, alone);
      longest.quiet = Math.max(longest.quiet, quiet);
    }
    return pilot(level, state, habits);
  });
  return {
    flight,
    legs,
    longestQuietTicks: longest.quiet,
    longestAloneTicks: longest.alone,
  };
}
