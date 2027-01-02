import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Car } from "./run-state";
import { codesOf, drive, startInLane, type ScriptEntry } from "./testing";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad());

function after(ticks: number, script: ScriptEntry[], speed = kmh(50)): Car {
  const from = startInLane(level, { speed, pos: metres(100) });
  return drive(level, script, ticks, from).car;
}

describe("the indicators", () => {
  it("switch on at a press and count the ticks they have been on", () => {
    expect(after(1, [[0, "signalLeft", "press"]])).toMatchObject({
      signal: "left",
      signalTicks: 1,
    });
    expect(after(10, [[0, "signalRight", "press"]])).toMatchObject({
      signal: "right",
      signalTicks: 10,
    });
  });

  it("stay off without a press", () => {
    expect(after(10, [])).toMatchObject({ signal: "off", signalTicks: 0 });
    expect(after(10, [[0, "signalLeft", "release"]])).toMatchObject({
      signal: "off",
      signalTicks: 0,
    });
  });

  it("switch off at a second press of the same side", () => {
    const car = after(8, [
      [0, "signalLeft", "press"],
      [2, "signalLeft", "release"],
      [5, "signalLeft", "press"],
    ]);
    expect(car).toMatchObject({ signal: "off", signalTicks: 0 });
  });

  it("change side at a press of the other side and count from 0 again", () => {
    const car = after(8, [
      [0, "signalLeft", "press"],
      [5, "signalRight", "press"],
    ]);
    expect(car).toMatchObject({ signal: "right", signalTicks: 3 });
  });

  it("work while the car stands still", () => {
    expect(after(4, [[0, "signalRight", "press"]], 0)).toMatchObject({
      signal: "right",
      signalTicks: 4,
    });
  });
});

describe("a press", () => {
  it("counts once while the key stays held", () => {
    expect(after(30, [[0, "signalLeft", "press"]])).toMatchObject({
      signal: "left",
      signalTicks: 30,
    });
  });

  it("counts when the key is released in the same tick", () => {
    const car = after(3, [
      [0, "signalLeft", "press"],
      [0, "signalLeft", "release"],
    ]);
    expect(car).toMatchObject({ signal: "left", signalTicks: 3 });
  });

  it("does not count again when a held key repeats", () => {
    const car = after(10, [
      [0, "signalLeft", "press"],
      [0, "signalLeft", "press"],
      [5, "signalLeft", "press"],
    ]);
    expect(car).toMatchObject({ signal: "left", signalTicks: 10 });
  });

  it("counts again when a held key is released and pressed in one tick", () => {
    const car = after(10, [
      [0, "signalLeft", "press"],
      [5, "signalLeft", "release"],
      [5, "signalLeft", "press"],
    ]);
    expect(car).toMatchObject({ signal: "off", signalTicks: 0 });
  });

  it("is applied in the order of the events of the tick", () => {
    const leftLast = after(1, [
      [0, "signalRight", "press"],
      [0, "signalLeft", "press"],
    ]);
    expect(leftLast.signal).toBe("left");
    const signalFirst = drive(
      level,
      [
        [0, "signalRight", "press"],
        [0, "laneRight", "press"],
      ],
      1,
      startInLane(level, { speed: kmh(50), pos: metres(100) }),
    );
    expect(codesOf(signalFirst)).toEqual(["LATE_SIGNAL"]);
    const laneFirst = drive(
      level,
      [
        [0, "laneRight", "press"],
        [0, "signalRight", "press"],
      ],
      1,
      startInLane(level, { speed: kmh(50), pos: metres(100) }),
    );
    expect(codesOf(laneFirst)).toEqual(["NO_SIGNAL"]);
  });
});
