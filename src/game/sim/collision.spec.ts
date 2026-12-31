import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import { initialState, type Car, type RunState } from "./run-state";
import { step } from "./step";
import {
  drive,
  startInLane,
  withNpcs,
  type NpcSeed,
  type ScriptEntry,
} from "./testing";
import { CAR_LENGTH } from "./tuning";
import { kmh, metres } from "./units";

const road = buildLevel(straightRoad());
const LENGTH = segmentOf(road, 0).length;
const AT = metres(300);

function parked(pos: number, o: Partial<NpcSeed> = {}): NpcSeed {
  return { segmentId: 0, pos, kmh: 0, ...o };
}

function meet(car: Partial<Car>, npcs: NpcSeed[], on: Level = road): RunState {
  const from = startInLane(on, { pos: AT });
  const placed = withNpcs(on, { ...from, car: { ...from.car, ...car } }, npcs);
  return drive(placed.level, [], 1, placed.state);
}

describe("a car and a vehicle in the same lane", () => {
  it("crash when they overlap", () => {
    expect(meet({}, [parked(AT + CAR_LENGTH - 1)]).status).toBe("crashed");
    expect(meet({}, [parked(AT - CAR_LENGTH + 1)]).status).toBe("crashed");
  });

  it("do not crash bumper to bumper", () => {
    expect(meet({}, [parked(AT + CAR_LENGTH)]).status).toBe("running");
    expect(meet({}, [parked(AT - CAR_LENGTH)]).status).toBe("running");
  });

  it("do not crash side by side in two lanes", () => {
    expect(meet({}, [parked(AT, { lane: 1 })]).status).toBe("running");
  });

  it("do not crash when the car is on the kerb", () => {
    const beside = [parked(metres(20), { lane: 1 })];
    const { level, state } = withNpcs(road, initialState(road), beside);
    expect(drive(level, [], 1, state).status).toBe("running");
  });

  it("are compared where the vehicle is after its move of that tick", () => {
    const leaving = { segmentId: 0, pos: AT + CAR_LENGTH - 50, kmh: 30 };
    expect(meet({}, [leaving]).status).toBe("running");
  });

  it("end the run where it is", () => {
    const crashed = meet({}, [parked(AT + 1)]);
    expect(crashed.tick).toBe(1);
    expect(step(road, crashed, [])).toBe(crashed);
  });
});

describe("two vehicles that overlap", () => {
  it("do not end the run", () => {
    const state = meet({}, [parked(metres(600)), parked(metres(601))]);
    expect(state.status).toBe("running");
  });
});

function changeLane(npcAt: number): RunState {
  const script: ScriptEntry[] = [
    [0, "signalRight", "press"],
    [60, "laneRight", "press"],
  ];
  const { level, state } = withNpcs(
    road,
    startInLane(road, { pos: AT, speed: kmh(30) }),
    [{ segmentId: 0, lane: 1, pos: npcAt, kmh: 30 }],
  );
  const before = drive(level, script, 60, state);
  expect(before.status).toBe("running");
  return drive(level, script, 1, before);
}

describe("a lane change", () => {
  const half = { to: 1, ticksLeft: 50, solidCrossed: false };

  it("crashes at once into a vehicle beside the car", () => {
    const state = changeLane(AT + metres(1));
    expect(state.car.laneChange).not.toBeNull();
    expect(state.status).toBe("crashed");
    expect(state.penalties).toEqual([]);
  });

  it("goes on when the other lane is free there", () => {
    expect(changeLane(AT + metres(40)).status).toBe("running");
  });

  it("keeps the car in both lanes until it is done", () => {
    expect(meet({ laneChange: half }, [parked(AT + 1)]).status).toBe("crashed");
    const inNext = [parked(AT + 1, { lane: 1 })];
    expect(meet({ laneChange: half }, inNext).status).toBe("crashed");
    expect(meet({}, inNext).status).toBe("running");
  });
});

describe("a car in the oncoming lane", () => {
  const facing = LENGTH - AT;
  const wrongWay: Partial<Car> = {
    place: { kind: "segment", id: 0, lane: -1, pos: AT },
  };
  const oncoming = (pos: number, lane = 0) => [
    parked(pos, { segmentId: 1, lane }),
  ];

  it("crashes into a vehicle of the opposite segment that overlaps it", () => {
    expect(meet(wrongWay, oncoming(facing + 1)).status).toBe("crashed");
    expect(meet(wrongWay, oncoming(facing + 2 * CAR_LENGTH - 1)).status).toBe(
      "crashed",
    );
  });

  it("does not crash before they touch or after they passed", () => {
    expect(meet(wrongWay, oncoming(facing)).status).toBe("running");
    expect(meet(wrongWay, oncoming(facing + 2 * CAR_LENGTH)).status).toBe(
      "running",
    );
  });

  it("does not crash into a vehicle in the outer lane of the opposite segment", () => {
    expect(meet(wrongWay, oncoming(facing + 1, 1)).status).toBe("running");
  });

  it("is where the crash is: a car in its own lane passes the same vehicle", () => {
    expect(meet({}, oncoming(facing + 1)).status).toBe("running");
  });

  it("counts from the moment the car starts to move into it", () => {
    const leaving = { to: -1, ticksLeft: 50, solidCrossed: false };
    const state = meet({ laneChange: leaving }, oncoming(facing + 1));
    expect(state.status).toBe("crashed");
  });

  it("makes an oncoming vehicle stop 5 m short of the car when the car stands", () => {
    const placed = withNpcs(road, startInLane(road, { pos: AT }), [
      { segmentId: 1, pos: facing - metres(100), kmh: 50 },
    ]);
    const from = { ...placed.state.car, ...wrongWay };
    const state = drive(placed.level, [], 1200, { ...placed.state, car: from });
    expect(state.status).toBe("running");
    expect(state.npcs[0]).toMatchObject({
      speed: 0,
      place: { pos: facing - metres(5) },
    });
  });
});
