import { describe, expect, it } from "vitest";

import { placePose, type Pose } from "@/game/render/geometry";
import { LAWFUL, pilot } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { shown, type Moment } from "./testing-view";

const town = loadLevel("test-town");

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
      const where = shown(town, past, placePose(town, npc.place, null));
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
    expect(shown(town, past.slice(0, seconds(30) + 1), ahead)).not.toBeNull();
  });
});
