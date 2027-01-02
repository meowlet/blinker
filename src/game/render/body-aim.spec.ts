import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels/index";
import { segmentOf, type Connector, type Junction } from "@/game/sim/level";
import type { Place } from "@/game/sim/run-state";

import { AIM_BACK_M, aimedPose } from "./body-aim";
import {
  laneOffsetM,
  offsetRight,
  placePose,
  pointAt,
  shapeLengthM,
  turnBetween,
  type Point,
  type Pose,
} from "./geometry";
import { lengthM } from "./road-shapes";

const town = loadLevel("test-town");

function tightest(turn: Connector["turn"]) {
  let found: { junction: Junction; connector: Connector } | null = null;
  for (const junction of town.junctions)
    for (const connector of junction.connectors)
      if (
        connector.turn === turn &&
        !junction.roundabout &&
        (!found || connector.length < found.connector.length)
      )
        found = { junction, connector };
  if (!found) throw new Error(`no ${turn}`);
  return found;
}

function pathOf({ connector }: { connector: Connector }): Point[] {
  const from = segmentOf(town, connector.from);
  const to = segmentOf(town, connector.to);
  const path: Point[] = [];
  for (let at = lengthM(from) - 8; at <= lengthM(from); at += 0.05)
    path.push(
      offsetRight(
        pointAt(from.shape, at),
        laneOffsetM(from, connector.fromLane),
      ),
    );
  for (let at = 0; at <= shapeLengthM(connector.shape); at += 0.05)
    path.push(pointAt(connector.shape, at));
  for (let at = 0; at <= 8; at += 0.05)
    path.push(
      offsetRight(pointAt(to.shape, at), laneOffsetM(to, connector.toLane)),
    );
  return path;
}

function offPath(pose: Pose, path: readonly Point[]): number {
  const axle = {
    x: pose.x - AIM_BACK_M * Math.cos(pose.heading),
    y: pose.y - AIM_BACK_M * Math.sin(pose.heading),
  };
  return Math.min(
    ...path.map((point) => Math.hypot(point.x - axle.x, point.y - axle.y)),
  );
}

function drive(turn: Connector["turn"]) {
  const way = tightest(turn);
  const { junction, connector } = way;
  const path = pathOf(way);
  const to = segmentOf(town, connector.to);
  const places: { place: Place; via: number | null }[] = [];
  for (let part = 0; part <= 1; part += 0.02)
    places.push({
      via: null,
      place: {
        kind: "connector",
        id: connector.id,
        junctionId: junction.id,
        pos: Math.floor(connector.length * part),
      },
    });
  for (let part = 0; part <= 1; part += 0.05)
    places.push({
      via: connector.id,
      place: {
        kind: "segment",
        id: to.id,
        lane: connector.toLane,
        pos: Math.floor((to.length * part * 6) / lengthM(to)),
      },
    });
  let pivoted = 0;
  let aimed = 0;
  let jump = 0;
  let last: Pose | null = null;
  for (const vehicle of places) {
    const nose = placePose(town, vehicle.place);
    const pose = aimedPose(town, vehicle);
    expect(pose.x).toBe(nose.x);
    expect(pose.y).toBe(nose.y);
    pivoted = Math.max(pivoted, offPath(nose, path));
    aimed = Math.max(aimed, offPath(pose, path));
    if (last)
      jump = Math.max(jump, Math.abs(turnBetween(last.heading, pose.heading)));
    last = pose;
  }
  return { pivoted, aimed, jump };
}

describe("aimedPose", () => {
  it("keeps the nose on the path and the heading on a straight road", () => {
    const segment = town.segments.find((s) => !s.ring && s.shape.length === 2);
    if (!segment) throw new Error("no straight segment");
    const place: Place = {
      kind: "segment",
      id: segment.id,
      lane: 0,
      pos: Math.floor(segment.length / 2),
    };
    const pose = aimedPose(town, { place, via: null });
    const nose = placePose(town, place);
    expect(pose.x).toBe(nose.x);
    expect(pose.y).toBe(nose.y);
    expect(turnBetween(pose.heading, nose.heading)).toBeCloseTo(0, 6);
  });

  it("keeps the heading through a lane change", () => {
    const segment = town.segments.find((s) => s.lanes > 1 && !s.ring);
    if (!segment) throw new Error("no wide segment");
    const place: Place = {
      kind: "segment",
      id: segment.id,
      lane: 0,
      pos: Math.floor(segment.length / 2),
    };
    const laneChange = { to: 1, ticksLeft: 40, solidCrossed: false };
    const pose = aimedPose(town, { place, via: null, laneChange });
    const nose = placePose(town, place, laneChange);
    expect(pose.x).toBe(nose.x);
    expect(turnBetween(pose.heading, nose.heading)).toBeCloseTo(0, 6);
  });

  it.each(["uturn", "right", "left"] as const)(
    "trails the rear along the path through the tightest %s",
    (turn) => {
      const { pivoted, aimed, jump } = drive(turn);
      expect(aimed).toBeLessThan(pivoted / 2);
      expect(jump).toBeLessThan(0.35);
      if (turn !== "uturn") expect(aimed).toBeLessThan(0.1);
      if (turn === "right") expect(pivoted).toBeGreaterThan(0.8);
      if (turn === "uturn") expect(pivoted).toBeGreaterThan(2);
    },
  );

  it("falls back to the path heading where nothing lies behind", () => {
    const place: Place = { kind: "segment", id: 0, lane: 0, pos: 0 };
    const nose = placePose(town, place);
    expect(aimedPose(town, { place, via: null })).toEqual(nose);
  });
});
