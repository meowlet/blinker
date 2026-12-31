import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";

import { junctionOf, type Junction, type Level } from "./level";
import { lightAt } from "./lights";
import type { Car, RunState } from "./run-state";
import { scoreRun } from "./score";
import {
  codesOf,
  drive,
  driveUntil,
  nearEndOf,
  onSegment,
  type ScriptEntry,
} from "./testing";
import { kmh, metres, seconds } from "./units";

const lit = buildLevel(crossroads({ lights: true }));
const junction = junctionOf(lit, 0);
const SOUTH = 0;
const EAST = 3;
const EXITS = { uturn: 0, left: 1, straight: 2, right: 3 };
const TICK = { green: 0, yellow: seconds(9), red: seconds(12) };
const CYCLE = seconds(22);

type Approach = {
  tick: number;
  on?: Level;
  lane?: number;
  back?: number;
  kmh?: number;
  exit?: keyof typeof EXITS;
} & Omit<Partial<Car>, "exit">;

function approach(o: Approach): RunState {
  const { tick, on = lit, lane = 0, back = 1, exit = "straight", ...car } = o;
  const state = nearEndOf(on, SOUTH, {
    ...car,
    lane,
    back,
    speed: kmh(o.kmh ?? 25),
    exit: EXITS[exit],
  });
  return { ...state, tick };
}

function cross(o: Approach): RunState {
  const entered = drive(o.on ?? lit, [], 1, approach(o));
  expect(entered.car.place.kind).toBe("connector");
  return entered;
}

function lightCodes(state: RunState): string[] {
  return codesOf(state).filter((code) => code.endsWith("_LIGHT"));
}

function withLights(lights: Junction["lights"]): Junction {
  return { ...junction, lights };
}

describe("lightAt", () => {
  it("runs green, yellow, red for 8, 3 and 11 seconds and starts over", () => {
    expect(lightAt(junction, SOUTH, 0)).toBe("green");
    expect(lightAt(junction, SOUTH, seconds(8) - 1)).toBe("green");
    expect(lightAt(junction, SOUTH, seconds(8))).toBe("yellow");
    expect(lightAt(junction, SOUTH, seconds(11) - 1)).toBe("yellow");
    expect(lightAt(junction, SOUTH, seconds(11))).toBe("red");
    expect(lightAt(junction, SOUTH, seconds(22) - 1)).toBe("red");
    expect(lightAt(junction, SOUTH, seconds(22))).toBe("green");
    const shown = { green: 0, yellow: 0, red: 0 };
    for (let tick = 5 * CYCLE; tick < 6 * CYCLE; tick++) {
      const light = lightAt(junction, SOUTH, tick);
      if (light !== null) shown[light] += 1;
    }
    expect(shown).toEqual({
      green: seconds(8),
      yellow: seconds(3),
      red: seconds(11),
    });
  });

  it("gives the crossing road its green while this one is red", () => {
    expect(lightAt(junction, EAST, 0)).toBe("red");
    expect(lightAt(junction, EAST, seconds(11) - 1)).toBe("red");
    expect(lightAt(junction, EAST, seconds(11))).toBe("green");
    expect(lightAt(junction, EAST, seconds(19))).toBe("yellow");
    expect(lightAt(junction, EAST, seconds(22))).toBe("red");
  });

  it("is null without lights and for a segment that has no phase", () => {
    const unlit = junctionOf(buildLevel(crossroads()), 0);
    expect(lightAt(unlit, SOUTH, 0)).toBeNull();
    expect(lightAt(junction, 1, 0)).toBeNull();
    expect(lightAt(withLights({ offset: 0, phases: [] }), SOUTH, 0)).toBeNull();
  });

  it("shifts the whole junction by its offset and wraps before tick 0", () => {
    const phases = junction.lights?.phases ?? [];
    const late = withLights({ offset: 100, phases });
    expect(lightAt(late, SOUTH, 0)).toBe("red");
    expect(lightAt(late, SOUTH, 99)).toBe("red");
    expect(lightAt(late, SOUTH, 100)).toBe("green");
    expect(lightAt(late, SOUTH, 100 + seconds(8))).toBe("yellow");
    expect(lightAt(late, EAST, 100 - seconds(3))).toBe("yellow");
    expect(lightAt(junction, SOUTH, -1)).toBe("red");
    expect(lightAt(junction, SOUTH, -seconds(11) - 1)).toBe("yellow");
    expect(lightAt(junction, SOUTH, -7 * CYCLE)).toBe("green");
    const far = withLights({ offset: 10 * CYCLE + 5, phases });
    expect(lightAt(far, SOUTH, 4)).toBe("red");
    expect(lightAt(far, SOUTH, 5)).toBe("green");
  });
});

describe("crossing the stop line of a lit junction", () => {
  it("is free on green", () => {
    expect(codesOf(cross({ tick: TICK.green }))).toEqual([]);
    expect(codesOf(cross({ tick: TICK.green + 3 * CYCLE }))).toEqual([]);
  });

  it("on red is RED_LIGHT, once, whichever way the car goes", () => {
    const entered = cross({ tick: TICK.red });
    expect(codesOf(entered)).toEqual(["RED_LIGHT"]);
    expect(entered.penalties).toEqual([{ code: "RED_LIGHT", tick: TICK.red }]);
    const through = driveUntil(lit, entered, (s) => onSegment(s));
    expect(codesOf(through)).toEqual(["RED_LIGHT"]);
    for (const exit of ["uturn", "left", "right"] as const) {
      const turned = cross({
        tick: TICK.red,
        exit,
        lane: exit === "right" ? 1 : 0,
      });
      expect(lightCodes(turned)).toEqual(["RED_LIGHT"]);
    }
    expect(codesOf(cross({ tick: seconds(11) }))).toEqual(["RED_LIGHT"]);
    expect(codesOf(cross({ tick: seconds(22) - 1 }))).toEqual(["RED_LIGHT"]);
  });

  it("on yellow is YELLOW_LIGHT only when the car could have stopped", () => {
    const able = cross({ tick: TICK.yellow, couldStopOnYellow: true });
    expect(codesOf(able)).toEqual(["YELLOW_LIGHT"]);
    expect(able.penalties).toEqual([
      { code: "YELLOW_LIGHT", tick: TICK.yellow },
    ]);
    const through = driveUntil(lit, able, (s) => onSegment(s));
    expect(codesOf(through)).toEqual(["YELLOW_LIGHT"]);
    expect(
      codesOf(cross({ tick: TICK.yellow, couldStopOnYellow: false })),
    ).toEqual([]);
    expect(
      lightCodes(
        cross({ tick: TICK.yellow, couldStopOnYellow: true, exit: "left" }),
      ),
    ).toEqual(["YELLOW_LIGHT"]);
  });

  it("costs nothing at a junction without lights or at a roundabout", () => {
    const unlit = buildLevel(crossroads());
    const ring = buildLevel(roundabout());
    for (const tick of [TICK.green, TICK.yellow, TICK.red]) {
      const plain = cross({ tick, on: unlit, couldStopOnYellow: true });
      expect(lightCodes(plain)).toEqual([]);
      const round = cross({ tick, on: ring, couldStopOnYellow: true, lane: 1 });
      expect(lightCodes(round)).toEqual([]);
    }
  });

  it("does not hold the car back on red", () => {
    const fast = approach({ tick: TICK.red, back: metres(30), kmh: 50 });
    const entered = driveUntil(lit, fast, (s) => !onSegment(s));
    expect(entered.car.speed).toBe(kmh(50));
    expect(codesOf(entered)).toEqual(["RED_LIGHT"]);
  });
});

describe("waiting at a red light", () => {
  const GREEN_AGAIN = seconds(22);

  it("on the stop line itself is not a crossing", () => {
    const waiting = approach({ tick: TICK.red, back: 0, kmh: 0 });
    const still = drive(lit, [], GREEN_AGAIN - TICK.red, waiting);
    expect(still.car.place).toEqual(waiting.car.place);
    expect(still.tick).toBe(GREEN_AGAIN);
    const go: ScriptEntry[] = [[GREEN_AGAIN, "throttle", "press"]];
    const entered = drive(lit, go, 1, still);
    expect(entered.car.place.kind).toBe("connector");
    expect(entered.penalties).toEqual([]);
  });

  it("is broken by creeping over the line one tick before green", () => {
    const waiting = approach({ tick: GREEN_AGAIN - 1, back: 0, kmh: 0 });
    const go: ScriptEntry[] = [[GREEN_AGAIN - 1, "throttle", "press"]];
    const crept = drive(lit, go, 1, waiting);
    expect(crept.car.place).toMatchObject({ kind: "connector" });
    expect(crept.car.speed).toBeLessThan(kmh(1));
    expect(codesOf(crept)).toEqual(["RED_LIGHT"]);
  });
});

describe("a red light reached at its first tick", () => {
  const START = seconds(6);
  const RED = seconds(11);
  const from = approach({
    tick: START,
    back: (RED - START) * kmh(50),
    kmh: 50,
  });
  const finished = (state: RunState) => {
    const { place } = state.car;
    return (
      place.kind === "segment" && place.id !== SOUTH && place.pos >= metres(100)
    );
  };
  const GO = seconds(22);
  const waiting: ScriptEntry[] = [
    [seconds(9.5), "brake", "press"],
    [GO, "brake", "release"],
    [GO, "throttle", "press"],
    [GO + 250, "throttle", "release"],
  ];

  it("costs RED_LIGHT when run", () => {
    const line = drive(lit, [], RED - START, from);
    expect(onSegment(line, SOUTH)).toBe(true);
    expect(line.penalties).toEqual([]);
    expect(codesOf(drive(lit, [], 1, line))).toEqual(["RED_LIGHT"]);
  });

  it("costs nothing when the driver brakes and waits for green", () => {
    const stopped = drive(lit, waiting, GO - START, from);
    const { place } = stopped.car;
    expect(place).toMatchObject({ kind: "segment", id: SOUTH });
    expect(place.pos).toBeLessThanOrEqual(lit.segments[SOUTH]?.length ?? 0);
    expect(stopped.car.speed).toBe(0);
    const done = driveUntil(lit, stopped, finished, waiting);
    expect(done.penalties).toEqual([]);
    expect(done.car.speed).toBe(kmh(50));
  });

  it("scores worse run than waited for", () => {
    const ran = driveUntil(lit, from, finished);
    const waited = driveUntil(lit, from, finished, waiting);
    expect(codesOf(ran)).toEqual(["RED_LIGHT"]);
    expect(waited.tick).toBeGreaterThan(ran.tick + seconds(11));
    expect(scoreRun(lit, ran).totalMs).toBeGreaterThan(
      scoreRun(lit, waited).totalMs,
    );
  });
});
