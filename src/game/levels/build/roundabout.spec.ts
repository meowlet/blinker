import { describe, expect, it } from "vitest";

import { kmh } from "@/game/sim/units";

import { loadLevel } from "../index";
import { validateLevel } from "../schema";
import { crossroads, roundabout, straightRoad } from "../src/fixtures";
import { buildLevel } from "./build";
import {
  connectorsFrom,
  everyNumberIsInteger,
  isRingSegment,
  junctionAhead,
  leaveRingConnectors,
  segmentOf,
  withRoad,
} from "./testing";

describe("roundabouts", () => {
  it("builds a roundabout as four small junctions joined by ring segments", () => {
    const ring = buildLevel(roundabout());
    expect(validateLevel(ring)).toEqual([]);
    expect(everyNumberIsInteger(ring)).toBe(true);
    expect(ring.junctions.filter((j) => j.roundabout)).toHaveLength(4);
    expect(leaveRingConnectors(ring)).toHaveLength(8);
    expect(leaveRingConnectors(ring).map((c) => c.fromLane)).toEqual([
      1, 0, 1, 0, 1, 0, 1, 0,
    ]);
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
        { from: 0, to: arc.length, safeMkmh: kmh(30) },
      ]);
      expect(arc.to).toBe((arc.from + 1) % 4);
      expect(connectorsFrom(ring, arc.id).map((c) => c.turn)).toEqual([
        "straight",
        "straight",
        "right",
        "right",
      ]);
      expect(junctionAhead(ring, arc.id).lights).toBeNull();
    }
  });

  it("makes ring entries give way to the connectors that stay on the ring", () => {
    const ring = buildLevel(roundabout());
    const entries = connectorsFrom(ring, ring.start.segmentId);
    expect(entries.map((c) => [c.fromLane, c.toLane, c.turn])).toEqual([
      [0, 0, "straight"],
      [1, 1, "straight"],
    ]);
    const junction = junctionAhead(ring, ring.start.segmentId);
    const staying = junction.connectors
      .filter((c) => isRingSegment(ring, c.from) && isRingSegment(ring, c.to))
      .map((c) => c.id);
    expect(staying).toHaveLength(2);
    for (const entry of entries) expect(entry.yieldTo).toEqual(staying);
    for (const id of staying)
      expect(junction.connectors[id]?.yieldTo).toEqual([]);
    const [ringAhead] = entries.map((c) => c.to);
    expect(junction.exits).toEqual([
      { from: ring.start.segmentId, to: [ringAhead], straight: 0 },
      { from: 11, to: [ringAhead, 1], straight: 0 },
    ]);
  });

  it("limits every connector at a roundabout junction to 30 km/h", () => {
    const ring = buildLevel(roundabout());
    const connectors = ring.junctions
      .filter((j) => j.roundabout)
      .flatMap((j) => j.connectors);
    expect(connectors).toHaveLength(24);
    expect(connectors.every((c) => c.safeMkmh === kmh(30))).toBe(true);
  });

  it("sends a single approach lane into the outer ring lane", () => {
    const ring = buildLevel(withRoad(roundabout(), "south", { lanes: [1, 1] }));
    expect(
      connectorsFrom(ring, 0).map((c) => [c.fromLane, c.toLane, c.turn]),
    ).toEqual([[0, 1, "straight"]]);
  });

  it("sends the one lane left of an approach that loses a lane into the outer ring lane", () => {
    const ring = buildLevel(
      withRoad(roundabout(), "south", {
        laneEnd: { direction: "forward", lane: 1, atM: 150 },
      }),
    );
    expect(validateLevel(ring)).toEqual([]);
    expect(
      connectorsFrom(ring, 0).map((c) => [c.fromLane, c.toLane, c.turn]),
    ).toEqual([[0, 1, "straight"]]);
  });

  it("lets the inner ring lane leave into the left lane of a road with two lanes", () => {
    const ring = buildLevel(roundabout());
    const out = leaveRingConnectors(ring).filter((c) => c.from === 11);
    expect(out.map((c) => [c.fromLane, c.to, c.toLane, c.legal])).toEqual([
      [1, 1, 1, true],
      [0, 1, 0, true],
    ]);
    const town = loadLevel("test-town");
    const highway = town.guide.find(
      (id, n) =>
        n > 0 &&
        !isRingSegment(town, id) &&
        isRingSegment(town, town.guide[n - 1] ?? id),
    );
    expect(
      leaveRingConnectors(town)
        .filter((c) => c.to === highway)
        .map((c) => [c.fromLane, c.toLane, c.legal]),
    ).toEqual([
      [1, 1, true],
      [0, 0, true],
    ]);
  });

  it("makes it give way to the outer lane that stays on the ring", () => {
    const ring = buildLevel(roundabout());
    for (const junction of ring.junctions.filter((j) => j.roundabout)) {
      const stays = junction.connectors.filter(
        (c) => isRingSegment(ring, c.from) && isRingSegment(ring, c.to),
      );
      const outer = stays.find((c) => c.fromLane === 1);
      const [fromOuter, fromInner] = junction.connectors.filter(
        (c) => isRingSegment(ring, c.from) && !isRingSegment(ring, c.to),
      );
      expect(fromInner?.fromLane).toBe(0);
      expect(fromInner?.yieldTo).toEqual([outer?.id]);
      expect(fromInner?.conflicts).toContain(outer?.id);
      expect(fromOuter?.yieldTo).toEqual([]);
      expect(outer?.yieldTo).toEqual([]);
    }
  });

  it("keeps a single exit connector for a road with one lane", () => {
    const ring = buildLevel(withRoad(roundabout(), "east", { lanes: [1, 1] }));
    expect(validateLevel(ring)).toEqual([]);
    const byRoad = new Map<number, number[]>();
    for (const c of leaveRingConnectors(ring))
      byRoad.set(c.to, [...(byRoad.get(c.to) ?? []), c.fromLane]);
    expect(
      [...byRoad.values()].toSorted((a, b) => a.length - b.length),
    ).toEqual([[1], [1, 0], [1, 0], [1, 0]]);
    const single = leaveRingConnectors(ring).find(
      (c) => byRoad.get(c.to)?.length === 1,
    );
    expect(single).toMatchObject({ fromLane: 1, toLane: 0 });
  });

  it("flags the arcs of a roundabout as ring segments", () => {
    const ring = buildLevel(roundabout());
    expect(ring.segments.map((s) => s.ring)).toEqual([
      ...Array.from({ length: 8 }, () => false),
      ...Array.from({ length: 4 }, () => true),
    ]);
    expect(buildLevel(crossroads()).segments.some((s) => s.ring)).toBe(false);
  });

  it("takes the guide all the way round the ring to turn back", () => {
    const source = roundabout();
    const level = buildLevel({
      ...source,
      roads: source.roads.map((road) =>
        road.id === "south"
          ? {
              ...road,
              kerbM: [
                { direction: "forward", from: 0, to: 60 },
                { direction: "backward", from: 100, to: 250 },
              ],
            }
          : road,
      ),
      goal: { road: "south", direction: "backward", fromM: 150, toM: 200 },
      guide: ["south", "south"],
    });
    expect(level.guide).toEqual([0, 8, 9, 10, 11, 1]);
    expect(validateLevel(level)).toEqual([]);
    const flat = buildLevel({ ...straightRoad(), guide: ["main", "main"] });
    expect(flat.guide).toEqual([0, 1, 0]);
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
});
