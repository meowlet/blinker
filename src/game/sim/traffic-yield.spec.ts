import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf } from "./level";
import { initialState, type Place, type RunState } from "./run-state";
import { drive, npcOf, withNpcs } from "./testing";
import { mustYield } from "./traffic";
import { YIELD_GAP_TICKS } from "./tuning";
import { kmh, metres, seconds } from "./units";

const ring = buildLevel(roundabout());
const ENTRY = 0;
const RING_IN = 11;
const RING_OUT = 8;
const junction = junctionOf(ring, 0);
const entering = connectorOf(junction, 0);
const circling = connectorOf(junction, 2);
const ENTRY_LINE = segmentOf(ring, ENTRY).length;
const RING_LINE = segmentOf(ring, RING_IN).length;

function onRing(back: number, speed: number, lane = 0) {
  const place: Place = {
    kind: "segment",
    id: RING_IN,
    lane,
    pos: RING_LINE - back,
  };
  return { place, speed };
}

function yields(other: { place: Place; speed: number }): boolean {
  return mustYield(ring, junction, entering, [other]);
}

describe("mustYield", () => {
  const speed = kmh(30);

  it("holds while a vehicle is on a connector to give way to", () => {
    const place: Place = { kind: "connector", junctionId: 0, id: 2, pos: 5 };
    expect(yields({ place, speed: 0 })).toBe(true);
  });

  it("does not hold for a vehicle on another connector or at another junction", () => {
    const exiting: Place = { kind: "connector", junctionId: 0, id: 4, pos: 5 };
    const elsewhere: Place = {
      kind: "connector",
      junctionId: 1,
      id: 2,
      pos: 5,
    };
    expect(yields({ place: exiting, speed })).toBe(false);
    expect(yields({ place: elsewhere, speed })).toBe(false);
  });

  it("holds for a vehicle that reaches such a connector within the gap at its speed", () => {
    expect(yields(onRing(speed * YIELD_GAP_TICKS, speed))).toBe(true);
    expect(yields(onRing(speed * YIELD_GAP_TICKS, speed, 1))).toBe(true);
  });

  it("does not hold for a vehicle that is further away", () => {
    expect(yields(onRing(speed * YIELD_GAP_TICKS + 1, speed))).toBe(false);
  });

  it("does not hold for a vehicle that stands", () => {
    expect(yields(onRing(0, 0))).toBe(false);
    expect(yields(onRing(metres(2), 0))).toBe(false);
  });

  it("does not hold for a vehicle that drives away from the junction", () => {
    const place: Place = { kind: "segment", id: RING_OUT, lane: 0, pos: 5 };
    expect(yields({ place, speed })).toBe(false);
  });

  it("does not hold on a connector that gives way to nothing", () => {
    expect(mustYield(ring, junction, circling, [onRing(0, speed)])).toBe(false);
  });

  it("counts a car that is changing into the lane of such a connector", () => {
    const only = { ...entering, yieldTo: [3] };
    const changing = {
      ...onRing(metres(1), speed),
      laneChange: { to: 1, ticksLeft: 50, solidCrossed: false },
    };
    expect(mustYield(ring, junction, only, [onRing(metres(1), speed)])).toBe(
      false,
    );
    expect(mustYield(ring, junction, only, [changing])).toBe(true);
  });

  it("leaves out the vehicle that asks", () => {
    const others = [onRing(0, speed), onRing(metres(900), speed)];
    expect(mustYield(ring, junction, entering, others, 0)).toBe(false);
    expect(mustYield(ring, junction, entering, others, 1)).toBe(true);
  });
});

function enterRing(circulating: boolean): RunState[] {
  const { level, state } = withNpcs(ring, initialState(ring), [
    { segmentId: ENTRY, pos: ENTRY_LINE - metres(25), kmh: 30, exits: [0] },
    ...(circulating
      ? [{ segmentId: RING_IN, pos: metres(3), kmh: 30, exits: [0] }]
      : []),
  ]);
  const states = [state];
  for (let n = 0; n < seconds(12); n++)
    states.push(drive(level, [], 1, states[n] ?? state));
  return states;
}

describe("a vehicle that enters a roundabout", () => {
  it("drives in without stopping when nothing is coming", () => {
    const states = enterRing(false);
    const slowest = Math.min(...states.map((s) => s.npcs[0]?.speed ?? kmh(30)));
    expect(slowest).toBe(kmh(30));
  });

  it("slows down and lets a vehicle on the ring pass first", () => {
    const states = enterRing(true);
    const slowest = Math.min(...states.map((s) => s.npcs[0]?.speed ?? kmh(30)));
    expect(slowest).toBeLessThan(kmh(30));
    const entered = states.findIndex(
      (s) => s.npcs[0]?.place.kind === "connector",
    );
    const passed = states.findIndex(
      (s) => s.npcs[1]?.place.kind === "segment" && s.npcs[1].place.id === 8,
    );
    expect(passed).toBeGreaterThan(0);
    expect(entered).toBeGreaterThan(passed);
  });

  it("stands at the line for as long as it must yield, and no longer", () => {
    const from = initialState(ring);
    const onTheRing: Place = {
      kind: "connector",
      junctionId: 0,
      id: 2,
      pos: 5,
    };
    const { level, state } = withNpcs(
      ring,
      { ...from, car: { ...from.car, place: onTheRing } },
      [
        {
          segmentId: ENTRY,
          lane: 1,
          pos: ENTRY_LINE - metres(25),
          kmh: 30,
          exits: [0],
        },
      ],
    );
    expect(connectorOf(junction, 1).conflicts).not.toContain(2);
    const waiting = drive(level, [], seconds(10), state);
    expect(waiting.status).toBe("running");
    expect(npcOf(waiting)).toMatchObject({
      speed: 0,
      place: { kind: "segment", id: ENTRY, pos: ENTRY_LINE },
    });
    const gone = drive(level, [], seconds(3), { ...waiting, car: from.car });
    expect(npcOf(gone).place).not.toMatchObject({ id: ENTRY });
  });
});

describe("a vehicle at a junction that another one is crossing", () => {
  const cross = buildLevel(crossroads());
  const EAST_IN = 3;
  const line = segmentOf(cross, EAST_IN).length;
  const blocking: Place = {
    kind: "connector",
    junctionId: 0,
    id: 2,
    pos: metres(12),
  };

  function eastbound(car: Place) {
    const from = initialState(cross);
    return withNpcs(cross, { ...from, car: { ...from.car, place: car } }, [
      { segmentId: EAST_IN, pos: line - metres(40), kmh: 50, exits: [2] },
    ]);
  }

  it("waits at its line while the car is on a conflicting connector", () => {
    const { level, state } = eastbound(blocking);
    const waiting = drive(level, [], seconds(10), state);
    expect(waiting.status).toBe("running");
    expect(npcOf(waiting).place).toMatchObject({ kind: "segment", pos: line });
  });

  it("drives on once the junction is clear", () => {
    const { level, state } = eastbound(blocking);
    const waiting = drive(level, [], seconds(10), state);
    const cleared = { ...waiting, car: initialState(cross).car };
    const gone = drive(level, [], seconds(4), cleared);
    expect(npcOf(gone).place).not.toMatchObject({ id: EAST_IN, pos: line });
  });

  it("waits behind a car that turns another way out of its lane", () => {
    const turningLeft: Place = {
      kind: "connector",
      junctionId: 0,
      id: 9,
      pos: metres(10),
    };
    expect(connectorOf(junctionOf(cross, 0), 10).conflicts).not.toContain(9);
    const { level, state } = eastbound(turningLeft);
    const waiting = drive(level, [], seconds(10), state);
    expect(npcOf(waiting).place).toMatchObject({ kind: "segment", pos: line });
  });

  it("does not wait for a car on a connector that does not conflict", () => {
    const beside: Place = { kind: "connector", junctionId: 0, id: 7, pos: 5 };
    const { level, state } = eastbound(beside);
    const through = drive(level, [], seconds(6), state);
    expect(npcOf(through).speed).toBe(kmh(50));
  });
});
