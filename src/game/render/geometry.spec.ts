import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { segmentOf } from "@/game/sim/level";
import { initialState, type Car } from "@/game/sim/run-state";
import { LANE_CHANGE_TICKS } from "@/game/sim/tuning";
import { kmh, metres } from "@/game/sim/units";

import {
  blendPoses,
  carPose,
  placePose,
  laneOffsetM,
  pointAt,
  shapeLengthM,
  turnBetween,
} from "./geometry";

const line: [number, number][] = [
  [0, 0],
  [0, 100_000],
];
const town = loadLevel("test-town");

function carOn(id: number, lane: number, posM: number): Car {
  return {
    ...initialState(town).car,
    place: { kind: "segment", id, lane, pos: metres(posM) },
  };
}

describe("pointAt", () => {
  it("walks a shape given in millimetres by a distance in metres", () => {
    expect(pointAt(line, 25)).toMatchObject({ x: 0, y: 25 });
    expect(pointAt(line, 25).heading).toBeCloseTo(Math.PI / 2);
  });

  it("clamps at both ends", () => {
    expect(pointAt(line, 500)).toMatchObject({ x: 0, y: 100 });
    expect(pointAt(line, -3)).toMatchObject({ x: 0, y: 0 });
  });

  it("follows a bend and turns its heading through each corner", () => {
    const bend: [number, number][] = [
      [0, 0],
      [10_000, 0],
      [10_000, 10_000],
    ];
    expect(shapeLengthM(bend)).toBeCloseTo(20);
    const pose = pointAt(bend, 15);
    expect(pose.x).toBeCloseTo(10);
    expect(pose.y).toBeCloseTo(5);
    expect(pose.heading).toBeCloseTo(Math.PI / 2);
    expect(pointAt(bend, 5).heading).toBeCloseTo(0);
  });
});

describe("laneOffsetM", () => {
  it("puts lane l to the right of the centreline, past a median", () => {
    expect(laneOffsetM(segmentOf(town, 0), 0)).toBeCloseTo(1.75);
    expect(laneOffsetM(segmentOf(town, 4), 1)).toBeCloseTo(6.25);
  });

  it("mirrors lane -1 onto the oncoming side and puts the kerb outside", () => {
    expect(laneOffsetM(segmentOf(town, 0), -1)).toBeCloseTo(-1.75);
    expect(laneOffsetM(segmentOf(town, 0), 1)).toBeCloseTo(5.25);
  });
});

describe("carPose", () => {
  it("starts the car on the kerb of the depot road, heading north", () => {
    const pose = carPose(town, initialState(town).car);
    expect(pose.x).toBeCloseTo(5.25);
    expect(pose.y).toBeCloseTo(-121);
    expect(pose.heading).toBeCloseTo(Math.PI / 2);
  });

  it("offsets to the right of travel on a road heading east", () => {
    const pose = carPose(town, carOn(4, 0, 100));
    expect(pose.x).toBeCloseTo(112);
    expect(pose.y).toBeCloseTo(-17.75);
    expect(pose.heading).toBeCloseTo(0);
  });

  it("slides from the lane it leaves to the lane it changes to", () => {
    const leaving = carOn(4, 1, 100);
    const third = {
      ...leaving,
      laneChange: {
        to: 0,
        ticksLeft: (LANE_CHANGE_TICKS * 2) / 3,
        solidCrossed: false,
      },
    };
    expect(carPose(town, third).y).toBeCloseTo(-21.25 + 3.5 / 3);
    const almost = {
      ...leaving,
      laneChange: { to: 0, ticksLeft: 0, solidCrossed: false },
    };
    expect(carPose(town, almost).y).toBeCloseTo(-17.75);
  });

  it("follows the connector shape inside a junction", () => {
    const connector = town.junctions[1]?.connectors[2];
    if (!connector) throw new Error("no connector");
    const car: Car = {
      ...initialState(town).car,
      place: { kind: "connector", id: 2, junctionId: 1, pos: connector.length },
    };
    const pose = carPose(town, car);
    expect(pose.x).toBeCloseTo(12);
    expect(pose.y).toBeCloseTo(-21.25);
  });

  it("ends a curved segment at the end of its shape", () => {
    const bend = segmentOf(town, 18);
    const car: Car = {
      ...initialState(town).car,
      place: { kind: "segment", id: 18, lane: 0, pos: bend.length },
    };
    const pose = carPose(town, car);
    expect(pose.y).toBeCloseTo(42, 1);
    expect(pose.x).toBeCloseTo(-325 - 1.75, 1);
  });
});

describe("a pose moving at 30 km/h", () => {
  const step = kmh(30);
  const stepM = step / metres(1);
  const degrees = (radians: number) => (Math.abs(radians) * 180) / Math.PI;

  function worstSteps(poses: { x: number; y: number; heading: number }[]) {
    let move = 0;
    let turn = 0;
    for (let n = 1; n < poses.length; n++) {
      const a = poses[n - 1];
      const b = poses[n];
      if (!a || !b) continue;
      move = Math.max(move, Math.hypot(b.x - a.x, b.y - a.y));
      turn = Math.max(turn, degrees(turnBetween(a.heading, b.heading)));
    }
    return { move, turn };
  }

  it("moves and turns evenly along the outer lane of the ring", () => {
    const ring = segmentOf(town, 32);
    const poses = [];
    for (let pos = 0; pos <= ring.length; pos += step)
      poses.push(placePose(town, { kind: "segment", id: 32, lane: 1, pos }));
    const worst = worstSteps(poses);
    expect(worst.move).toBeLessThan(stepM * 1.3);
    expect(worst.turn).toBeLessThan(1);
  });

  function through(junctionId: number, id: number) {
    const connector = town.junctions[junctionId]?.connectors[id];
    if (!connector) throw new Error("no connector");
    const poses = [];
    for (let pos = 0; pos <= connector.length; pos += step)
      poses.push(placePose(town, { kind: "connector", id, junctionId, pos }));
    return worstSteps(poses);
  }

  it("moves and turns evenly through a left turn", () => {
    const worst = through(1, 1);
    expect(worst.move).toBeLessThan(stepM * 1.3);
    expect(worst.turn).toBeLessThan(2);
  });

  it("does not jump sideways through a U-turn", () => {
    expect(through(0, 0).move).toBeLessThan(stepM * 1.3);
  });

  it("keeps its heading where a segment meets a turn", () => {
    const road = segmentOf(town, 0);
    const leaving = placePose(town, {
      kind: "segment",
      id: 0,
      lane: 0,
      pos: road.length,
    });
    const entering = placePose(town, {
      kind: "connector",
      id: 1,
      junctionId: 1,
      pos: 0,
    });
    expect(
      degrees(turnBetween(leaving.heading, entering.heading)),
    ).toBeLessThan(2);
    expect(
      Math.hypot(entering.x - leaving.x, entering.y - leaving.y),
    ).toBeLessThan(0.05);
  });
});

describe("turnBetween", () => {
  it("takes the short way across the ±π seam", () => {
    expect(turnBetween(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(turnBetween(-3, 3)).toBeCloseTo(6 - 2 * Math.PI);
    expect(turnBetween(0.2, 0.5)).toBeCloseTo(0.3);
  });
});

describe("blendPoses", () => {
  it("interpolates position and heading across the seam", () => {
    const pose = blendPoses(
      { x: 0, y: 0, heading: 3 },
      { x: 2, y: 4, heading: -3 },
      0.5,
    );
    expect(pose.x).toBeCloseTo(1);
    expect(pose.y).toBeCloseTo(2);
    expect(Math.abs(pose.heading)).toBeGreaterThan(3);
  });
});
