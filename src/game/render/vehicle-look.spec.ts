import { describe, expect, it } from "vitest";

import { ASSETS } from "@/game/assets/asset-ids";
import { loadLevel } from "@/game/levels/index";
import { BLINK_TICKS } from "@/game/signal-blink";
import {
  BRAKE_MAX,
  BRAKE_MIN,
  CAR_CLEARANCE_MM,
  CAR_LENGTH,
  EMERGENCY_BRAKE,
  LANE_CHANGE_TICKS,
} from "@/game/sim/tuning";
import { POS_PER_METRE } from "@/game/sim/units";

import { textureResolution } from "./asset-needs";
import { WORLD_PER_M } from "./palette";
import {
  BRAKE_HOLD_MS,
  blinkGlow,
  brakeDip,
  BUS_UP_TO_MKMH,
  LORRY_UP_TO_MKMH,
  brakeLampMs,
  eased,
  lampOffset,
  laneChangeYaw,
  MAX_DIP,
  MAX_YAW,
  npcLook,
  STOPPED_LAMP_MS,
  turned,
  VEHICLE_LOOKS,
} from "./vehicle-look";

const town = loadLevel("test-town");

describe("npcLook", () => {
  const FAST = 50_000;

  it("gives a spawn the same car every time", () => {
    for (let spawn = 0; spawn < 40; spawn++)
      expect(npcLook(spawn, FAST)).toBe(npcLook(spawn, FAST));
    expect(npcLook(0, FAST)).toBe("car-npc");
    expect(npcLook(8, FAST)).toBe(npcLook(0, FAST));
    expect(npcLook(-3, FAST)).toMatch(/^car-npc/);
  });

  it("draws ordinary traffic as the four cars only", () => {
    for (const mkmh of [46_000, 50_000, 80_000, Infinity]) {
      const used = new Set(
        Array.from({ length: 40 }, (_, n) => npcLook(n, mkmh)),
      );
      expect([...used].toSorted()).toEqual([
        "car-npc",
        "car-npc-green",
        "car-npc-red",
        "car-npc-sand",
      ]);
    }
  });

  it("gives neighbouring cars different colours", () => {
    for (let spawn = 0; spawn < 40; spawn++)
      expect(npcLook(spawn, FAST)).not.toBe(npcLook(spawn + 1, FAST));
  });

  it("draws a vehicle that cruises at 45 km/h or less as a lorry", () => {
    for (let spawn = 0; spawn < 12; spawn++) {
      expect(npcLook(spawn, LORRY_UP_TO_MKMH)).toBe("truck-short");
      expect(npcLook(spawn, 30_000)).toBe("truck-short");
      expect(npcLook(spawn, LORRY_UP_TO_MKMH + 1)).not.toBe("truck-short");
    }
    expect(LORRY_UP_TO_MKMH).toBe(45_000);
  });

  it("draws a vehicle that cruises at 25 km/h or less as the bus", () => {
    for (let spawn = 0; spawn < 12; spawn++) {
      expect(npcLook(spawn, BUS_UP_TO_MKMH)).toBe("bus-short");
      expect(npcLook(spawn, BUS_UP_TO_MKMH + 1)).toBe("truck-short");
    }
    expect(BUS_UP_TO_MKMH).toBe(25_000);
  });

  it("finds the lorry stream and the one bus of the test town", () => {
    const looks = town.traffic.map((spawn, n) => npcLook(n, spawn.mkmh));
    const count = (look: string) => looks.filter((l) => l === look).length;
    expect(count("bus-short")).toBe(1);
    expect(count("truck-short")).toBeGreaterThan(10);
    expect(count("truck-short")).toBeLessThan(looks.length / 2);
    for (const [n, spawn] of town.traffic.entries())
      expect(looks[n] === "truck-short").toBe(spawn.mkmh === 45_000);
  });

  it("keeps the lorry and the bus loaded though no table lists them", () => {
    expect(VEHICLE_LOOKS).toContain("truck-short");
    expect(VEHICLE_LOOKS).toContain("bus-short");
    expect(new Set(VEHICLE_LOOKS).size).toBe(VEHICLE_LOOKS.length);
  });

  it("draws the lorry at most 6 cm a side wider than the collision width", () => {
    const spare = ASSETS["truck-short"].widthM - CAR_CLEARANCE_MM / 1000;
    expect(spare / 2).toBeGreaterThan(0);
    expect(spare / 2).toBeLessThanOrEqual(0.06);
  });

  it("only picks assets as long as the collision body, anchored at the nose", () => {
    for (const look of VEHICLE_LOOKS) {
      expect(ASSETS[look].lengthM).toBe(CAR_LENGTH / POS_PER_METRE);
      expect(ASSETS[look].anchor).toEqual([0.5, 0]);
      expect(ASSETS[look].lamps).toBeDefined();
    }
  });
});

describe("lampOffset", () => {
  it("measures a lamp from the nose centre in world units", () => {
    expect(lampOffset("car-player", [107, 0])).toEqual({ x: 0, y: 0 });
    const rearLeft = lampOffset("car-player", [30, 422]);
    expect(rearLeft.x).toBeCloseTo(-0.77 * WORLD_PER_M);
    expect(rearLeft.y).toBeCloseTo(4.22 * WORLD_PER_M);
  });

  it("mirrors the left and right lamps of every vehicle", () => {
    for (const look of VEHICLE_LOOKS) {
      const points = ASSETS[look].lamps?.indicators;
      if (!points) continue;
      const left = lampOffset(look, points.rearLeft);
      const right = lampOffset(look, points.rearRight);
      expect(left.x).toBeCloseTo(-right.x);
      expect(left.y).toBeCloseTo(right.y);
      expect(left.y).toBeGreaterThan(4 * WORLD_PER_M);
    }
  });
});

describe("turned", () => {
  it("puts the tail behind a car that faces along +x", () => {
    const tail = turned({ x: 0, y: 45 }, Math.PI / 2);
    expect(tail.x).toBeCloseTo(-45);
    expect(tail.y).toBeCloseTo(0);
  });

  it("puts the right side below a car that faces along +x on screen", () => {
    const side = turned({ x: 9, y: 0 }, Math.PI / 2);
    expect(side.x).toBeCloseTo(0);
    expect(side.y).toBeCloseTo(9);
  });
});

describe("blinkGlow", () => {
  it("is lit only in the half the simulation counts as on", () => {
    for (let tick = 1; tick < BLINK_TICKS; tick++)
      expect(blinkGlow(tick, false)).toBeGreaterThan(0);
    for (let tick = BLINK_TICKS; tick < BLINK_TICKS * 2; tick++)
      expect(blinkGlow(tick, false)).toBe(0);
    expect(blinkGlow(BLINK_TICKS * 2 + 5, false)).toBe(blinkGlow(5, false));
  });

  it("swells to full in the middle of the on half", () => {
    expect(blinkGlow(BLINK_TICKS / 2, false)).toBeCloseTo(1);
    expect(blinkGlow(2, false)).toBeLessThan(blinkGlow(6, false));
  });

  it("switches fully on and off when motion is reduced", () => {
    expect(blinkGlow(0, true)).toBe(1);
    expect(blinkGlow(BLINK_TICKS - 1, true)).toBe(1);
    expect(blinkGlow(BLINK_TICKS, true)).toBe(0);
  });
});

describe("laneChangeYaw", () => {
  it("starts and ends straight and peaks half way", () => {
    expect(laneChangeYaw(LANE_CHANGE_TICKS, true)).toBeCloseTo(0);
    expect(laneChangeYaw(0, true)).toBeCloseTo(0);
    expect(laneChangeYaw(LANE_CHANGE_TICKS / 2, true)).toBeCloseTo(MAX_YAW);
  });

  it("turns the other way for a change to the left", () => {
    expect(laneChangeYaw(30, false)).toBeCloseTo(-laneChangeYaw(30, true));
  });
});

describe("brakeDip", () => {
  it("stays flat for gentle braking and is bounded for the hardest", () => {
    expect(brakeDip(0)).toBe(0);
    expect(brakeDip(-200)).toBe(0);
    expect(brakeDip(BRAKE_MIN)).toBe(0);
    expect(brakeDip(BRAKE_MAX)).toBeGreaterThan(0);
    expect(brakeDip(EMERGENCY_BRAKE)).toBe(MAX_DIP);
    expect(brakeDip(EMERGENCY_BRAKE * 4)).toBe(MAX_DIP);
  });
});

describe("eased", () => {
  it("moves towards the target without passing it and holds with no time", () => {
    expect(eased(0, 1, 0, 100)).toBe(0);
    expect(eased(0, 1, 100, 100)).toBeGreaterThan(0.6);
    expect(eased(0, 1, 10_000, 100)).toBeLessThanOrEqual(1);
  });
});

describe("textureResolution", () => {
  it("gives two texels a screen pixel at the closest zoom", () => {
    expect(textureResolution(14, 1)).toBeCloseTo(0.28);
    expect(textureResolution(14, 2)).toBeCloseTo(0.56);
  });

  it("stops growing past a device ratio of three", () => {
    expect(textureResolution(14, 8)).toBe(textureResolution(14, 3));
    expect(textureResolution(14, 0.5)).toBe(textureResolution(14, 1));
  });
});

describe("brakeLampMs", () => {
  it("lights while slowing and holds a quarter second after", () => {
    let left = brakeLampMs(0, 200, 5000, 16);
    expect(left).toBe(BRAKE_HOLD_MS);
    expect(BRAKE_HOLD_MS).toBe(250);
    left = brakeLampMs(left, 0, 5000, 100);
    expect(left).toBe(150);
    left = brakeLampMs(left, 0, 5000, 100);
    expect(left).toBeGreaterThan(0);
    left = brakeLampMs(left, 0, 5000, 100);
    expect(left).toBe(0);
  });

  it("stays dark while cruising or pulling away", () => {
    expect(brakeLampMs(0, 0, 5000, 16)).toBe(0);
    expect(brakeLampMs(0, -120, 5000, 16)).toBe(0);
  });

  it("goes dark two seconds after the vehicle has stopped", () => {
    let left = brakeLampMs(0, 300, 0, 16);
    expect(left).toBe(STOPPED_LAMP_MS);
    expect(STOPPED_LAMP_MS).toBe(2000);
    for (let ms = 0; ms < 1900; ms += 100) left = brakeLampMs(left, 0, 0, 100);
    expect(left).toBeGreaterThan(0);
    left = brakeLampMs(left, 0, 0, 100);
    expect(left).toBe(0);
    expect(brakeLampMs(left, 0, 0, 100)).toBe(0);
  });

  it("does not shorten a lamp that is already lit for longer", () => {
    expect(brakeLampMs(1500, 100, 3000, 16)).toBe(1500);
  });
});
