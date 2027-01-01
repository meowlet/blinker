import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { BRAKE_MAX } from "@/game/sim/tuning";
import { kmh, metres } from "@/game/sim/units";

import { loadLevel } from "../index";
import { approachErrors } from "./approach";
import { broken, pick } from "./testing";

const NEEDED =
  Math.floor((kmh(50) * kmh(50) - kmh(30) * kmh(30)) / (2 * BRAKE_MAX)) +
  kmh(50) * 120;
const ERROR =
  "segment 0: the limit drops too close before a curve to brake for it";

function dropping(room: number, change: (level: Level) => void = () => {}) {
  return broken((level) => {
    const road = pick(level.segments, 0);
    const drop = metres(100);
    road.limits = [
      { from: 0, mkmh: kmh(50) },
      { from: drop, mkmh: kmh(30) },
    ];
    road.curves.push({
      from: drop + room,
      to: drop + room + metres(20),
      safeMkmh: kmh(30),
    });
    change(level);
  });
}

describe("the room between a lower limit and the curve it is for", () => {
  it("must hold the braking from the old limit and two seconds at it", () => {
    expect(NEEDED).toBeGreaterThan(metres(35));
    expect(approachErrors(dropping(NEEDED))).toEqual([]);
    expect(approachErrors(dropping(NEEDED - 1))).toEqual([ERROR]);
    expect(approachErrors(dropping(0))).toEqual([ERROR]);
  });

  it("grows on a slippery road", () => {
    const wet = dropping(NEEDED, (level) => {
      level.grip = 700;
    });
    expect(approachErrors(wet)).toEqual([ERROR]);
  });

  it("is not asked where every way onto the road is a turn no faster than the curve", () => {
    const slow = (turnKmh: number) =>
      broken((level) => {
        const road = pick(level.segments, 1);
        road.limits = [{ from: 0, mkmh: kmh(30) }];
        road.curves.push({ from: 0, to: metres(20), safeMkmh: kmh(30) });
        for (const connector of level.junctions.flatMap((j) => j.connectors))
          if (connector.to === 1) connector.safeMkmh = kmh(turnKmh);
      });
    expect(approachErrors(slow(30))).toEqual([]);
    expect(approachErrors(slow(31))).toHaveLength(1);
  });

  it("counts the road before, when the curve begins right after a junction", () => {
    const after = (room: number) =>
      broken((level) => {
        const connector = level.junctions
          .flatMap((junction) => junction.connectors)
          .find((one) => one.turn === "straight");
        if (!connector) throw new Error("no way straight on");
        const before = pick(level.segments, connector.from);
        const road = pick(level.segments, connector.to);
        connector.safeMkmh = kmh(50);
        before.limits = [
          { from: 0, mkmh: kmh(50) },
          { from: before.length - room, mkmh: kmh(30) },
        ];
        road.limits = [{ from: 0, mkmh: kmh(30) }];
        road.curves.push({ from: 0, to: metres(20), safeMkmh: kmh(30) });
        for (const other of level.junctions.flatMap((j) => j.connectors))
          if (other.to === connector.to && other !== connector)
            other.safeMkmh = kmh(30);
        return connector.length;
      });
    const length =
      broken(() => {})
        .junctions.flatMap((junction) => junction.connectors)
        .find((one) => one.turn === "straight")?.length ?? 0;
    expect(approachErrors(after(NEEDED - length))).toEqual([]);
    expect(approachErrors(after(NEEDED - length - 1))).toHaveLength(1);
    expect(approachErrors(after(0))).toHaveLength(1);
  });

  it("is kept by the test town", () => {
    expect(approachErrors(loadLevel("test-town"))).toEqual([]);
  });
});
