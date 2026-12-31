import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Command } from "./commands";
import { initialState, type RunState } from "./run-state";
import { drive } from "./testing";
import { kmh } from "./units";

const level = {
  ...buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 })),
  parTicks: 300,
};
const END = level.parTicks * 4;

function pressOnce(command: Command): RunState {
  return drive(level, [[0, command, "press"]], 100);
}

function pressTwice(command: Command): RunState {
  return drive(
    level,
    [
      [0, command, "press"],
      [0, command, "press"],
      [1, command, "press"],
    ],
    100,
  );
}

describe("repeated and stray events", () => {
  it("ignores a second press of a held command", () => {
    expect(pressTwice("throttle")).toEqual(pressOnce("throttle"));
    expect(pressTwice("throttle").held).toEqual(["throttle"]);
  });

  it("ignores a release of a command that is not held", () => {
    const state = drive(level, [[0, "brake", "release"]], 10);
    expect(state.car.speed).toBe(0);
    expect(state.held).toEqual([]);
    expect(state).toEqual(drive(level, [], 10));
  });

  it("holds nothing after a press and a release in one tick", () => {
    const state = drive(
      level,
      [
        [0, "throttle", "press"],
        [0, "throttle", "release"],
      ],
      1,
    );
    expect(state.held).toEqual([]);
    expect(state.car.speed).toBe(0);
  });

  it("applies the events of one tick in the order given", () => {
    const state = drive(
      level,
      [
        [0, "throttle", "release"],
        [0, "throttle", "press"],
      ],
      1,
    );
    expect(state.held).toEqual(["throttle"]);
  });
});

describe("a finished run", () => {
  it("times out at four times par and then stays as it is", () => {
    const before = drive(level, [], END - 1, initialState(level));
    expect(before.status).toBe("running");
    const ended = drive(level, [], 1, before);
    expect(ended.status).toBe("timedOut");
    expect(ended.tick).toBe(END);
    const from = { ...ended, car: { ...ended.car, speed: kmh(50) } };
    expect(drive(level, [[END, "throttle", "press"]], 1, from)).toBe(from);
  });
});
