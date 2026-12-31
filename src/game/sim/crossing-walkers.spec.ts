import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { watchCrossing } from "./crossings";
import type { RunState } from "./run-state";
import { stopDistance } from "./speed";
import { step } from "./step";
import { codesOf, drive, driveUntil, startInLane } from "./testing";
import type { ScriptEntry } from "./testing";
import { CAR_LENGTH, CROSSING_REACTION_TICKS } from "./tuning";
import { kmh, metres, seconds } from "./units";

const PERIOD = seconds(20);
const WAIT = seconds(3);
const CROSS = seconds(6);
const FROM = metres(300);
const TO = metres(304);

const road = buildLevel({
  ...straightRoad(),
  crossings: [
    {
      road: "main",
      atM: 300,
      widthM: 4,
      periodS: 20,
      offsetS: 0,
      waitS: 3,
      crossS: 6,
    },
  ],
});

type Approach = {
  tick: number;
  back: number;
  speed: number;
  lane?: number;
  could?: boolean | null;
};

function approach(o: Approach): RunState {
  const from = startInLane(road, {
    lane: o.lane ?? 0,
    speed: o.speed,
    pos: FROM - o.back,
  });
  return {
    ...from,
    tick: o.tick,
    car: { ...from.car, couldStopForCrossing: o.could ?? null },
  };
}

function cruise(from: RunState, ticks: number): RunState {
  return drive(road, [], ticks, from);
}

function toStop(speed: number): number {
  return stopDistance(speed, road.grip) + speed * CROSSING_REACTION_TICKS;
}

describe("a car that drives over a pedestrian crossing", () => {
  const speed = kmh(30);

  it("is not penalised while the crossing is clear", () => {
    const end = cruise(
      approach({ tick: WAIT + CROSS, back: metres(20), speed }),
      seconds(5),
    );
    expect(end.car.place.pos).toBeGreaterThan(TO + CAR_LENGTH);
    expect(end.penalties).toEqual([]);
    expect(end.status).toBe("running");
  });

  it("gets NO_YIELD when it drives on while pedestrians wait, having had room to stop", () => {
    const from = approach({ tick: 0, back: metres(20), speed });
    expect(toStop(speed)).toBeLessThan(metres(20));
    const end = cruise(from, seconds(5));
    expect(end.car.place.pos).toBeGreaterThan(TO + CAR_LENGTH);
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
    expect(end.status).toBe("running");
    const [penalty] = end.penalties;
    expect(penalty && penalty.tick < WAIT).toBe(true);
  });

  it("crashes when its front enters while pedestrians cross", () => {
    const end = cruise(approach({ tick: 0, back: metres(40), speed }), 400);
    expect(end.status).toBe("crashed");
    expect(end.tick).toBeGreaterThan(WAIT);
    expect(end.tick).toBeLessThanOrEqual(WAIT + CROSS);
    expect(end.car.place.pos).toBeGreaterThan(FROM);
    expect(end.car.place.pos).toBeLessThan(FROM + speed + 1);
  });

  it("is not penalised when it stops before the crossing, waits and drives on", () => {
    const script: ScriptEntry[] = [
      [seconds(1), "brake", "press"],
      [seconds(5), "brake", "release"],
      [WAIT + CROSS, "throttle", "press"],
    ];
    const from = approach({ tick: 0, back: metres(40), speed });
    const stopped = drive(road, script, WAIT + CROSS, from);
    expect(stopped.car.speed).toBe(0);
    expect(stopped.car.place.pos).toBeLessThanOrEqual(FROM);
    const end = driveUntil(
      road,
      stopped,
      (state) => state.car.place.pos > TO + CAR_LENGTH,
      script,
    );
    expect(end.tick).toBeLessThan(PERIOD);
    expect(end.penalties).toEqual([]);
    expect(end.status).toBe("running");
  });

  it("may stand with its front exactly on the edge for a whole cycle", () => {
    const end = cruise(approach({ tick: 0, back: 0, speed: 0 }), PERIOD);
    expect(end.penalties).toEqual([]);
    expect(end.status).toBe("running");
  });

  it("is judged the same in the kerb-side lane and in the oncoming lane", () => {
    for (const lane of [1, -1]) {
      const from = approach({ tick: 0, back: metres(20), speed, lane });
      expect(codesOf(cruise(from, seconds(3)))).toEqual(["NO_YIELD"]);
    }
  });
});

describe("the edges of the pedestrian phases", () => {
  const speed = kmh(10);
  const enterAt = (tick: number, could: boolean | null = true) =>
    step(road, approach({ tick, back: 1, speed, could }), []);

  it("takes the phase of the tick in which the front crosses the edge", () => {
    expect(enterAt(PERIOD - 1).penalties).toEqual([]);
    expect(codesOf(enterAt(PERIOD))).toEqual(["NO_YIELD"]);
    expect(codesOf(enterAt(WAIT - 1))).toEqual(["NO_YIELD"]);
    expect(enterAt(WAIT - 1).status).toBe("running");
    expect(enterAt(WAIT).status).toBe("crashed");
    expect(enterAt(WAIT).penalties).toEqual([]);
    expect(enterAt(WAIT + CROSS - 1).status).toBe("crashed");
    expect(enterAt(WAIT + CROSS).status).toBe("running");
    expect(enterAt(WAIT + CROSS).penalties).toEqual([]);
  });

  it("has not entered while the front is exactly on the edge", () => {
    const from = approach({ tick: WAIT, back: speed, speed, could: true });
    const onEdge = step(road, from, []);
    expect(onEdge.car.place.pos).toBe(FROM);
    expect(onEdge.status).toBe("running");
    expect(step(road, onEdge, []).status).toBe("crashed");
  });

  it("gives one NO_YIELD for one pass, however long the car is on the crossing", () => {
    const end = cruise(enterAt(0), WAIT - 2);
    expect(end.tick).toBeLessThan(WAIT);
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
  });

  it("does not crash a car that stands on the crossing when the pedestrians step out", () => {
    const from = approach({ tick: WAIT - 1, back: -metres(1), speed: 0 });
    const end = cruise(from, CROSS + 1);
    expect(end.status).toBe("running");
    expect(end.penalties).toEqual([]);
  });

  it("does not crash a car whose tail is still on the crossing", () => {
    const from = approach({ tick: WAIT, back: FROM - TO - 1, speed: 0 });
    expect(cruise(from, CROSS).status).toBe("running");
  });
});

describe("a car that could not stop when the pedestrians appeared", () => {
  const speed = kmh(40);
  const limit = toStop(speed);

  it("is not penalised for driving on", () => {
    const end = cruise(approach({ tick: 0, back: limit - 1, speed }), WAIT);
    expect(end.car.place.pos).toBeGreaterThan(FROM);
    expect(end.penalties).toEqual([]);
    expect(end.status).toBe("running");
  });

  it("is penalised from the distance at which it could", () => {
    const end = cruise(approach({ tick: 0, back: limit, speed }), WAIT);
    expect(end.car.place.pos).toBeGreaterThan(FROM);
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
  });

  it("is past the edge before the pedestrians step out when it keeps a legal speed", () => {
    for (const kmhSpeed of [10, 20, 30, 40]) {
      const v = kmh(kmhSpeed);
      const end = cruise(
        approach({ tick: 0, back: toStop(v) - 1, speed: v }),
        WAIT,
      );
      expect(end.status).toBe("running");
      expect(end.penalties).toEqual([]);
      expect(end.car.place.pos).toBeGreaterThan(FROM);
    }
  });

  it("is decided on the first tick of waiting and kept until the crossing is clear", () => {
    const near = approach({ tick: 0, back: limit - 1, speed }).car;
    const far = approach({ tick: 0, back: limit, speed }).car;
    expect(watchCrossing(road, near, 0).couldStopForCrossing).toBe(false);
    expect(watchCrossing(road, far, 0).couldStopForCrossing).toBe(true);
    const kept = { ...far, couldStopForCrossing: false };
    expect(watchCrossing(road, kept, 1)).toBe(kept);
    expect(watchCrossing(road, kept, WAIT)).toBe(kept);
    expect(watchCrossing(road, kept, WAIT + CROSS).couldStopForCrossing).toBe(
      null,
    );
  });

  it("is not decided for a crossing the front has already entered", () => {
    const past = approach({ tick: 0, back: -1, speed }).car;
    expect(watchCrossing(road, past, 0)).toBe(past);
  });

  it("forgets the decision once the car has entered", () => {
    const end = step(
      road,
      approach({ tick: 0, back: 1, speed, could: false }),
      [],
    );
    expect(end.penalties).toEqual([]);
    expect(end.car.couldStopForCrossing).toBe(null);
  });

  it("cannot be used by a car that stood at the edge and then drives on", () => {
    const stood = cruise(
      approach({ tick: PERIOD - 10, back: 0, speed: 0 }),
      20,
    );
    const end = drive(road, [[stood.tick, "throttle", "press"]], 30, stood);
    expect(end.car.place.pos).toBeGreaterThan(FROM);
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
  });
});
