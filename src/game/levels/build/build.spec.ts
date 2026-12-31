import { describe, expect, it } from "vitest";

import { kmh, metres, seconds } from "@/game/sim/units";

import { levelSchema, validateLevel } from "../schema";
import {
  crossroads,
  roundabout,
  straightRoad,
  teeJunction,
} from "../src/fixtures";
import { buildLevel } from "./build";
import {
  connectorsFrom,
  everyNumberIsInteger,
  exitsFromStart,
  isRingSegment,
  junctionAhead,
  leaveRingConnectors,
  segmentOf,
} from "./testing";

describe("buildLevel", () => {
  it("builds a crossroads with lights", () => {
    const cross = buildLevel(crossroads({ lights: true }));
    expect(validateLevel(cross)).toEqual([]);
    expect(cross.segments).toHaveLength(8);
    const fromSouth = cross.junctions[0]?.exits.find(
      (e) => e.from === cross.start.segmentId,
    );
    expect(fromSouth?.to).toHaveLength(4);
    const turns = connectorsFrom(cross, cross.start.segmentId, 0).map(
      (c) => c.turn,
    );
    expect(turns).toEqual(["uturn", "left", "straight", "right"]);
    expect(everyNumberIsInteger(cross)).toBe(true);
    expect(levelSchema.safeParse(cross).success).toBe(true);
  });

  it("gives the same output every time", () => {
    for (const source of [crossroads, teeJunction, roundabout, straightRoad])
      expect(JSON.stringify(buildLevel(source()))).toBe(
        JSON.stringify(buildLevel(source())),
      );
  });

  it("builds a roundabout as four small junctions joined by ring segments", () => {
    const ring = buildLevel(roundabout());
    expect(validateLevel(ring)).toEqual([]);
    expect(everyNumberIsInteger(ring)).toBe(true);
    expect(ring.junctions.filter((j) => j.roundabout)).toHaveLength(4);
    expect(leaveRingConnectors(ring)).toHaveLength(4);
    expect(leaveRingConnectors(ring).every((c) => c.fromLane === 1)).toBe(true);
    expect(leaveRingConnectors(ring).every((c) => c.turn === "right")).toBe(
      true,
    );

    const arcs = ring.segments.filter((s) => isRingSegment(ring, s.id));
    expect(arcs).toHaveLength(4);
    for (const arc of arcs) {
      expect(arc.lanes).toBe(2);
      expect(arc.oppositeId).toBeNull();
      expect(arc.solid).toEqual([]);
      expect(arc.curves).toEqual([
        { from: 0, to: arc.length, safeMkmh: kmh(25) },
      ]);
      expect(arc.to).toBe((arc.from + 1) % 4);
      expect(connectorsFrom(ring, arc.id).map((c) => c.turn)).toEqual([
        "straight",
        "straight",
        "right",
      ]);
      expect(junctionAhead(ring, arc.id).lights).toBeNull();
    }
  });

  it("makes ring entries give way to the connectors that stay on the ring", () => {
    const ring = buildLevel(roundabout());
    const entries = connectorsFrom(ring, ring.start.segmentId);
    expect(entries.map((c) => [c.fromLane, c.toLane, c.turn])).toEqual([
      [0, 0, "right"],
      [1, 1, "right"],
    ]);
    const junction = junctionAhead(ring, ring.start.segmentId);
    const staying = junction.connectors
      .filter((c) => isRingSegment(ring, c.from) && isRingSegment(ring, c.to))
      .map((c) => c.id);
    expect(staying).toHaveLength(2);
    for (const entry of entries) expect(entry.yieldTo).toEqual(staying);
    for (const id of staying)
      expect(junction.connectors[id]?.yieldTo).toEqual([]);
    expect(
      junctionAhead(ring, ring.start.segmentId).exits.find(
        (e) => e.from === ring.start.segmentId,
      )?.to,
    ).toHaveLength(1);
  });

  it("routes the guide round the ring", () => {
    const ring = buildLevel(roundabout());
    expect(ring.guide).toHaveLength(4);
    expect(ring.guide[0]).toBe(ring.start.segmentId);
    expect(ring.guide.at(-1)).toBe(ring.goal.segmentId);
    expect(ring.guide.slice(1, 3).every((id) => isRingSegment(ring, id))).toBe(
      true,
    );
    ring.guide.slice(1).forEach((id, index) => {
      const previous = segmentOf(ring, ring.guide[index] ?? -1);
      expect(segmentOf(ring, id).from).toBe(previous.to);
    });
  });

  it("orders the exits of a tee from left to right", () => {
    const tee = buildLevel(teeJunction());
    expect(validateLevel(tee)).toEqual([]);
    expect(exitsFromStart(tee).map((e) => e.turn)).toEqual([
      "uturn",
      "left",
      "right",
    ]);
  });

  it("builds a straight road between two turnaround nodes", () => {
    const level = buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 }));
    expect(validateLevel(level)).toEqual([]);
    expect(level.segments).toHaveLength(2);
    const [forward, backward] = level.segments;
    expect(forward?.length).toBe(metres(1976));
    expect(backward?.length).toBe(metres(1976));
    expect(forward?.oppositeId).toBe(1);
    expect(backward?.oppositeId).toBe(0);
    expect(forward?.limits).toEqual([{ from: 0, mkmh: kmh(90) }]);
    expect(forward?.shape).toEqual([
      [0, 12_000],
      [0, 1_988_000],
    ]);
    expect(backward?.shape).toEqual([
      [0, 1_988_000],
      [0, 12_000],
    ]);
    expect(level.parTicks).toBe(seconds(120));
    expect(level.grip).toBe(1000);
    expect(level.start).toEqual({ segmentId: 0, pos: metres(20) });
    expect(level.guide).toEqual([0]);
    expect(level.junctions.map((j) => j.roundabout)).toEqual([false, false]);
  });

  it("gives a turnaround node only u-turn connectors, one per lane", () => {
    const level = buildLevel(straightRoad());
    const turns = connectorsFrom(level, 0);
    expect(turns.map((c) => [c.fromLane, c.toLane, c.turn])).toEqual([
      [0, 0, "uturn"],
      [1, 1, "uturn"],
    ]);
    expect(turns.every((c) => c.to === 1 && c.safeMkmh === kmh(15))).toBe(true);
    expect(junctionAhead(level, 0).exits).toEqual([{ from: 0, to: [1] }]);
  });

  it("sets the safe speed of a connector from its turn", () => {
    const cross = buildLevel(crossroads());
    const safe = connectorsFrom(cross, cross.start.segmentId, 0).map(
      (c) => c.safeMkmh,
    );
    expect(safe).toEqual([kmh(15), kmh(30), kmh(50), kmh(30)]);
  });
});
