import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import type { Car, Place, RunState } from "./run-state";
import { drive, npcOf, startInLane, withNpcs, type NpcSeed } from "./testing";
import { CAR_LENGTH } from "./tuning";
import { metres, seconds } from "./units";

const ring = buildLevel(roundabout());
const cross = buildLevel(crossroads());

const onConnector = (id: number, pos: number): Place => ({
  kind: "connector",
  junctionId: 0,
  id,
  pos,
});
const onRoad = (id: number, pos: number, lane = 0): Place => ({
  kind: "segment",
  id,
  lane,
  pos,
});

function parked(place: Place, via?: number): NpcSeed {
  return {
    segmentId: 0,
    pos: 0,
    kmh: 0,
    place,
    ...(via === undefined ? {} : { via }),
  };
}

function meet(level: Level, car: Partial<Car>, npc: NpcSeed): RunState {
  const from = startInLane(level);
  const placed = withNpcs(level, { ...from, car: { ...from.car, ...car } }, [
    npc,
  ]);
  return drive(placed.level, [], 1, placed.state);
}

describe("a vehicle that has just left a roundabout", () => {
  const EXIT = 4;
  const ROUND = 3;
  const OUT = 1;
  const car = { place: onConnector(ROUND, metres(1)) };

  it("is hit in the tail by a car that goes on round the ring", () => {
    const leaving = parked(onRoad(OUT, metres(1), 1), EXIT);
    expect(meet(ring, car, leaving).status).toBe("crashed");
  });

  it("is clear once its tail is out of the junction", () => {
    const left = parked(onRoad(OUT, CAR_LENGTH, 1), EXIT);
    expect(meet(ring, car, left).status).toBe("running");
  });

  it("is not in the junction when it did not come through it", () => {
    const placed = parked(onRoad(OUT, metres(1), 1));
    expect(meet(ring, car, placed).status).toBe("running");
  });

  it("is hit by a car behind it in the ring lane it came out of", () => {
    const length = segmentOf(ring, 11).length;
    const leaving = parked(onRoad(OUT, metres(0.5), 1), EXIT);
    const behind = { place: onRoad(11, length - metres(0.5), 1) };
    expect(connectorOf(junctionOf(ring, 0), EXIT).length).toBeLessThan(
      CAR_LENGTH - metres(1),
    );
    expect(meet(ring, behind, leaving).status).toBe("crashed");
    const inner = { place: onRoad(11, length - metres(0.5), 0) };
    expect(meet(ring, inner, leaving).status).toBe("running");
  });
});

describe("a vehicle that has just come round in the outer lane of a roundabout", () => {
  const ENTRY = 0;
  const OUTER = 3;
  const car = { place: onConnector(ENTRY, metres(2.5)) };

  it("still has its tail where a car that enters for the inner lane crosses", () => {
    const passed = parked(onRoad(8, metres(0.5), 1), OUTER);
    expect(meet(ring, car, passed).status).toBe("crashed");
  });

  it("is out of the way when the tail has left the connector", () => {
    const passed = parked(onRoad(8, CAR_LENGTH, 1), OUTER);
    expect(meet(ring, car, passed).status).toBe("running");
  });

  it("is hit just the same when the car is the one on the ring", () => {
    const passed = { place: onRoad(8, metres(0.5), 1), via: OUTER };
    const entering = parked(onConnector(ENTRY, metres(2.5)));
    expect(meet(ring, passed, entering).status).toBe("crashed");
  });
});

describe("a car whose tail is still in a junction", () => {
  const EAST_IN = 3;
  const line = segmentOf(cross, EAST_IN).length;

  function crossingBehind(car: Partial<Car>): RunState {
    const from = startInLane(cross);
    const { level, state } = withNpcs(
      cross,
      { ...from, car: { ...from.car, ...car } },
      [{ segmentId: EAST_IN, pos: line - metres(40), kmh: 50, exits: [2] }],
    );
    return drive(level, [], seconds(10), state);
  }

  it("keeps a crossing vehicle at its line", () => {
    const end = crossingBehind({ place: onRoad(4, metres(2)), via: 2 });
    expect(end.status).toBe("running");
    expect(npcOf(end)).toMatchObject({ speed: 0, place: { pos: line } });
  });

  it("lets it go once the tail is out", () => {
    const end = crossingBehind({ place: onRoad(4, CAR_LENGTH), via: 2 });
    expect(end.status).toBe("running");
    expect(npcOf(end).place).not.toMatchObject({ id: EAST_IN, pos: line });
  });
});

describe("the outline of a car on a connector", () => {
  const junction = junctionOf(cross, 0);
  const AHEAD = 2;
  const RIGHT = 3;
  const WESTBOUND = 10;
  const CROSS_AT = { ahead: metres(10.25), westbound: metres(13.75) };

  it("ends at its bumpers where two connectors fork", () => {
    const car = { place: onConnector(AHEAD, metres(1)) };
    const clear = parked(
      onConnector(RIGHT, metres(1) + CAR_LENGTH + metres(2)),
    );
    expect(meet(cross, car, clear).status).toBe("running");
    const touching = parked(onConnector(RIGHT, CAR_LENGTH));
    expect(meet(cross, car, touching).status).toBe("crashed");
  });

  it("is where the two paths cross", () => {
    const [ax, ay] = pointAt(AHEAD, CROSS_AT.ahead);
    const [bx, by] = pointAt(WESTBOUND, CROSS_AT.westbound);
    expect(Math.abs(ax - bx) + Math.abs(ay - by)).toBeLessThan(300);
  });

  it("is about a car wide: a nose 0.6 m short of the other car's middle line hits it", () => {
    const car = { place: onConnector(AHEAD, CROSS_AT.ahead + CAR_LENGTH / 2) };
    const nose = parked(
      onConnector(WESTBOUND, CROSS_AT.westbound - metres(0.6)),
    );
    expect(meet(cross, car, nose).status).toBe("crashed");
  });

  it("is no wider: a nose 1.5 m short of the middle line does not", () => {
    const car = { place: onConnector(AHEAD, CROSS_AT.ahead + CAR_LENGTH / 2) };
    const nose = parked(
      onConnector(WESTBOUND, CROSS_AT.westbound - metres(1.5)),
    );
    expect(meet(cross, car, nose).status).toBe("running");
  });

  it("ends at the rear bumper: a car 1.5 m past the crossing point is clear", () => {
    const car = {
      place: onConnector(AHEAD, CROSS_AT.ahead + CAR_LENGTH + metres(1.5)),
    };
    const nose = parked(onConnector(WESTBOUND, CROSS_AT.westbound));
    expect(meet(cross, car, nose).status).toBe("running");
  });

  function pointAt(id: number, pos: number): readonly [number, number] {
    const { shape, length } = connectorOf(junction, id);
    const part = (pos / length) * (shape.length - 1);
    const from = shape[Math.floor(part)] ?? [0, 0];
    const to = shape[Math.ceil(part)] ?? from;
    const along = part - Math.floor(part);
    return [
      from[0] + (to[0] - from[0]) * along,
      from[1] + (to[1] - from[1]) * along,
    ];
  }
});

describe("a lane change beside a junction", () => {
  it("crashes into a vehicle that is half out of the lane the car moves into", () => {
    const line = segmentOf(cross, 0).length;
    const turning = parked(onConnector(2, metres(2)));
    const changing: Partial<Car> = {
      place: onRoad(0, line - metres(1), 1),
      laneChange: { to: 0, ticksLeft: 80, solidCrossed: false },
    };
    expect(meet(cross, changing, turning).status).toBe("crashed");
    const staying = { place: onRoad(0, line - metres(1), 1) };
    expect(meet(cross, staying, turning).status).toBe("running");
  });
});

describe("the connector a vehicle came off", () => {
  it("is remembered when it drives onto the next road", () => {
    const from = startInLane(cross);
    const line = segmentOf(cross, 0).length;
    const placed = withNpcs(cross, from, [
      { segmentId: 3, pos: line - metres(1), kmh: 30, exits: [2] },
    ]);
    let state = placed.state;
    expect(npcOf(state).via).toBeNull();
    for (let n = 0; n < 600 && npcOf(state).place.kind !== "segment"; n++)
      state = drive(placed.level, [], 1, state);
    for (let n = 0; n < 600 && npcOf(state).place.id !== 6; n++)
      state = drive(placed.level, [], 1, state);
    expect(npcOf(state)).toMatchObject({ via: 10, place: { id: 6 } });
  });
});
