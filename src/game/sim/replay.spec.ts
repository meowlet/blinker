import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { COMMANDS, SIM_VERSION, type Command, type Replay } from "./commands";
import { ReplayError, encodeReplay, runReplay } from "./replay";
import { initialState, type RunState } from "./run-state";
import { drive, startInLane, toEvents, type ScriptEntry } from "./testing";
import { kmh } from "./units";

const level = {
  ...buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 })),
  parTicks: 300,
};
const END = level.parTicks * 4;

const script: ScriptEntry[] = [
  [0, "throttle", "press"],
  [200, "signalLeft", "press"],
  [400, "throttle", "release"],
  [400, "signalLeft", "release"],
  [700, "brake", "press"],
  [760, "brake", "release"],
];
const events = toEvents(script);
const replay = encodeReplay(level.id, events);

function withEvents(rows: number[][]): Replay {
  return Object.assign({}, replay, { events: rows });
}

function malformed(rows: unknown): Replay {
  return Object.assign({}, replay, { events: rows });
}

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

describe("encodeReplay", () => {
  it("stores each event as tick, command index and 1 for a press", () => {
    expect(replay).toEqual({
      levelId: "straight-road",
      simVersion: SIM_VERSION,
      seed: 0,
      events: [
        [0, 0, 1],
        [200, 3, 1],
        [400, 0, 0],
        [400, 3, 0],
        [700, 1, 1],
        [760, 1, 0],
      ],
    });
    expect(COMMANDS[3]).toBe("signalLeft");
  });
});

describe("runReplay", () => {
  it("ends in the same state as playing the events directly", () => {
    const direct = drive(level, script, END, initialState(level));
    const replayed = runReplay(level, replay);
    expect(replayed).toEqual(direct);
    expect(JSON.stringify(replayed)).toBe(JSON.stringify(direct));
    expect(replayed.status).toBe("timedOut");
    expect(replayed.tick).toBe(END);
    expect(replayed.car.place.pos).toBeGreaterThan(
      startInLane(level).car.place.pos,
    );
  });

  it("gives the same result when run twice", () => {
    expect(runReplay(level, replay)).toEqual(runReplay(level, replay));
  });

  it("rejects a tick that goes backwards", () => {
    expect(() =>
      runReplay(
        level,
        withEvents([
          [10, 0, 1],
          [5, 0, 0],
        ]),
      ),
    ).toThrow(ReplayError);
  });

  it("rejects an unknown command", () => {
    expect(() => runReplay(level, withEvents([[1, 99, 1]]))).toThrow(
      ReplayError,
    );
    expect(() => runReplay(level, withEvents([[1, -1, 1]]))).toThrow(
      ReplayError,
    );
    expect(() => runReplay(level, withEvents([[1, 0.5, 1]]))).toThrow(
      ReplayError,
    );
  });

  it("rejects a kind other than 0 or 1", () => {
    expect(() => runReplay(level, withEvents([[1, 0, 2]]))).toThrow(
      ReplayError,
    );
  });

  it("rejects a tick that is negative or not an integer", () => {
    expect(() => runReplay(level, withEvents([[-1, 0, 1]]))).toThrow(
      ReplayError,
    );
    expect(() => runReplay(level, withEvents([[1.5, 0, 1]]))).toThrow(
      ReplayError,
    );
    expect(() => runReplay(level, withEvents([[Number.NaN, 0, 1]]))).toThrow(
      ReplayError,
    );
  });

  it("rejects an event that is not a triple", () => {
    expect(() => runReplay(level, withEvents([[1, 0]]))).toThrow(ReplayError);
    expect(() => runReplay(level, withEvents([[1, 0, 1, 1]]))).toThrow(
      ReplayError,
    );
  });

  it("rejects another simulation version", () => {
    expect(() => runReplay(level, { ...replay, simVersion: 999 })).toThrow(
      ReplayError,
    );
  });

  it("rejects a replay of another level", () => {
    expect(() => runReplay(level, { ...replay, levelId: "elsewhere" })).toThrow(
      ReplayError,
    );
  });

  it("rejects an event after the run has ended", () => {
    expect(() => runReplay(level, withEvents([[END, 0, 1]]))).toThrow(
      ReplayError,
    );
    expect(runReplay(level, withEvents([[END - 1, 0, 1]])).status).toBe(
      "timedOut",
    );
  });

  it("ends an idle run as timed out at four times par", () => {
    const idle = runReplay(level, withEvents([]));
    expect(idle.status).toBe("timedOut");
    expect(idle.tick).toBe(END);
  });

  it("rejects events that are not a list of lists", () => {
    for (const rows of [
      null,
      undefined,
      "abc",
      { length: 1, 0: [0, 0, 1] },
      [null],
      [undefined],
      [{ 0: 0, 1: 0, 2: 1, length: 3 }],
      ["001"],
      [["0", 0, 1]],
      [[0, "0", 1]],
      [[0, 0, "1"]],
      [[0, 0, true]],
    ])
      expect(() => runReplay(level, malformed(rows))).toThrow(ReplayError);
  });

  it("rejects a huge sparse list without walking it", { timeout: 1000 }, () => {
    const sparse: number[][] = [];
    sparse.length = 4_000_000_000;
    expect(() => runReplay(level, withEvents(sparse))).toThrow(ReplayError);
  });

  it("rejects more events than a run can hold", () => {
    const most = END * COMMANDS.length * 2;
    const tooMany = Array.from({ length: most + 1 }, () => [0, 0, 1]);
    expect(() => runReplay(level, withEvents(tooMany))).toThrow(ReplayError);
    const full = Array.from({ length: most }, () => [0, 0, 1]);
    expect(runReplay(level, withEvents(full)).status).toBe("timedOut");
  });

  it("accepts the same events that a direct run ignores", () => {
    const repeated = withEvents([
      [0, 0, 1],
      [0, 0, 1],
      [5, 1, 0],
    ]);
    expect(runReplay(level, repeated)).toEqual(
      drive(level, [[0, "throttle", "press"]], END, initialState(level)),
    );
  });
});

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
