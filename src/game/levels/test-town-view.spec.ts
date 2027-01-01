import { describe, expect, it } from "vitest";

import {
  frameFor,
  stoppingDistancesM,
  visibleAheadM,
} from "@/game/render/camera-zoom";
import { placePose, type Pose } from "@/game/render/geometry";
import { LAWFUL, pilot } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";

const town = loadLevel("test-town");
const SCREEN = { width: 1280, height: 800 };
const BEHIND_M = 30;
const MARGIN_M = 6;
const LOOKS_BACK = [0, 30, 60];
const stops = stoppingDistancesM(town.grip);

type Moment = { pose: Pose; speed: number };

function shown(past: Moment[], target: Pose): string | null {
  const now = past.at(-1);
  if (!now) return null;
  const fastest = Math.max(...past.slice(-seconds(3)).map((m) => m.speed));
  const frame = frameFor(stops, SCREEN.height, fastest);
  const ahead = visibleAheadM(frame, SCREEN.height) + MARGIN_M;
  const half = SCREEN.width / 2 / frame.pixelsPerMetre + MARGIN_M;
  const dx = target.x - now.pose.x;
  const dy = target.y - now.pose.y;
  for (const back of LOOKS_BACK) {
    const { heading } = (past.at(-1 - back) ?? now).pose;
    const forward = dx * Math.cos(heading) + dy * Math.sin(heading);
    const aside = dy * Math.cos(heading) - dx * Math.sin(heading);
    if (forward <= ahead && forward >= -BEHIND_M && Math.abs(aside) <= half)
      return `${Math.round(forward)} m ahead, ${Math.round(aside)} m aside`;
  }
  return null;
}

describe("where the traffic of the test town appears during a lawful run", () => {
  const past: Moment[] = [];
  const known = new Set<number>();
  const popped: string[] = [];
  let appeared = 0;
  const flight = fly(town, (state) => {
    const { car, npcs, tick } = state;
    past.push({
      pose: placePose(town, car.place, car.laneChange),
      speed: car.speed,
    });
    for (const npc of npcs) {
      if (known.has(npc.spawn)) continue;
      known.add(npc.spawn);
      if (tick <= 1) continue;
      appeared++;
      const where = shown(past, placePose(town, npc.place, null));
      if (where) popped.push(`${tick}: traffic ${npc.spawn} ${where}`);
    }
    return pilot(town, state, LAWFUL);
  });

  it("is a delivered run that sees many vehicles appear", () => {
    expect(flight.end.status).toBe("delivered");
    expect(appeared).toBeGreaterThan(50);
  });

  it("is never inside the picture of a 1280 by 800 screen, nor within 30 m behind the car", () => {
    expect(popped).toEqual([]);
  });

  it("would notice a vehicle that appears 40 m ahead of the car", () => {
    const here = past.at(seconds(30));
    if (!here) throw new Error("the run is shorter than 30 seconds");
    const { x, y, heading } = here.pose;
    const ahead: Pose = {
      x: x + 40 * Math.cos(heading),
      y: y + 40 * Math.sin(heading),
      heading,
    };
    expect(shown(past.slice(0, seconds(30) + 1), ahead)).not.toBeNull();
  });
});
