import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import { encodeReplay, runReplay } from "@/game/sim/replay";
import { initialState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";

import { KEYMAP } from "./keymap";
import { createRecorder } from "./recorder";

describe("KEYMAP", () => {
  it("binds the keys of the design", () => {
    expect(KEYMAP).toEqual({
      KeyW: "throttle",
      KeyS: "brake",
      Space: "emergencyBrake",
      KeyQ: "signalLeft",
      KeyE: "signalRight",
      KeyA: "laneLeft",
      KeyD: "laneRight",
      ArrowLeft: "exitLeft",
      ArrowRight: "exitRight",
    });
  });
});

describe("createRecorder", () => {
  it("follows the plan's sequence of press, repeat, unused key and blur", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    expect(r.drain(7)).toEqual([
      { tick: 7, command: "throttle", kind: "press" },
    ]);
    r.keyDown("KeyW");
    expect(r.drain(8)).toEqual([]);
    r.keyDown("KeyZ");
    expect(r.drain(9)).toEqual([]);
    r.keyDown("KeyS");
    r.releaseAll();
    expect(
      r
        .drain(10)
        .filter((e) => e.kind === "release")
        .map((e) => e.command),
    ).toEqual(["throttle", "brake"]);
    expect(r.recorded()).toHaveLength(4);
  });

  it("ignores a key that repeats before the first drain", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.keyDown("KeyW");
    expect(r.drain(0)).toEqual([
      { tick: 0, command: "throttle", kind: "press" },
    ]);
  });

  it("ignores the release of a key that is not down", () => {
    const r = createRecorder();
    r.keyUp("KeyW");
    r.keyUp("KeyZ");
    expect(r.drain(0)).toEqual([]);
  });

  it("ignores names that are not keys of the map", () => {
    const r = createRecorder();
    r.keyDown("toString");
    r.keyDown("constructor");
    r.keyUp("toString");
    expect(r.drain(0)).toEqual([]);
  });

  it("keeps a tap as press then release in one drain", () => {
    const r = createRecorder();
    r.keyDown("KeyA");
    r.keyUp("KeyA");
    expect(r.drain(3)).toEqual([
      { tick: 3, command: "laneLeft", kind: "press" },
      { tick: 3, command: "laneLeft", kind: "release" },
    ]);
  });

  it("keeps a release followed by a press in that order", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.drain(0);
    r.keyUp("KeyW");
    r.keyDown("KeyW");
    expect(r.drain(1)).toEqual([
      { tick: 1, command: "throttle", kind: "release" },
      { tick: 1, command: "throttle", kind: "press" },
    ]);
  });

  it("keeps the order of arrival across keys", () => {
    const r = createRecorder();
    r.keyDown("KeyE");
    r.keyDown("KeyW");
    r.keyUp("KeyE");
    r.keyDown("KeyD");
    expect(r.drain(5).map((e) => [e.command, e.kind])).toEqual([
      ["signalRight", "press"],
      ["throttle", "press"],
      ["signalRight", "release"],
      ["laneRight", "press"],
    ]);
  });

  it("records only what has been drained, in order", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    expect(r.recorded()).toEqual([]);
    r.drain(2);
    r.keyUp("KeyW");
    expect(r.recorded()).toEqual([
      { tick: 2, command: "throttle", kind: "press" },
    ]);
    r.drain(2);
    r.drain(9);
    expect(r.recorded()).toEqual([
      { tick: 2, command: "throttle", kind: "press" },
      { tick: 2, command: "throttle", kind: "release" },
    ]);
  });

  it("returns each event from one drain only", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.drain(0);
    expect(r.drain(1)).toEqual([]);
  });

  it("releases held commands in command order when focus is lost", () => {
    const r = createRecorder();
    r.keyDown("ArrowRight");
    r.keyDown("KeyE");
    r.keyDown("KeyW");
    r.drain(0);
    r.releaseAll();
    expect(r.drain(1)).toEqual([
      { tick: 1, command: "throttle", kind: "release" },
      { tick: 1, command: "signalRight", kind: "release" },
      { tick: 1, command: "exitRight", kind: "release" },
    ]);
  });

  it("releases nothing when no key is down", () => {
    const r = createRecorder();
    r.releaseAll();
    expect(r.drain(0)).toEqual([]);
  });

  it("forgets the keys it released on focus loss", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.releaseAll();
    r.drain(0);
    r.keyUp("KeyW");
    r.releaseAll();
    expect(r.drain(1)).toEqual([]);
    r.keyDown("KeyW");
    expect(r.drain(2)).toEqual([
      { tick: 2, command: "throttle", kind: "press" },
    ]);
  });

  it("ignores a repeat that follows a release of another key", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.keyDown("KeyS");
    r.keyUp("KeyS");
    r.keyDown("KeyW");
    r.drain(0);
    expect(r.recorded().map((e) => [e.command, e.kind])).toEqual([
      ["throttle", "press"],
      ["brake", "press"],
      ["brake", "release"],
    ]);
  });

  it("ignores a second release of the same key", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.keyUp("KeyW");
    r.keyUp("KeyW");
    expect(r.drain(0).map((e) => e.kind)).toEqual(["press", "release"]);
  });

  it("presses the held commands again after a reset, in command order", () => {
    const r = createRecorder();
    r.keyDown("KeyE");
    r.keyDown("KeyW");
    r.drain(40);
    r.reset();
    expect(r.recorded()).toEqual([]);
    expect(r.drain(0)).toEqual([
      { tick: 0, command: "throttle", kind: "press" },
      { tick: 0, command: "signalRight", kind: "press" },
    ]);
    r.keyDown("KeyW");
    r.keyUp("KeyW");
    expect(r.drain(1)).toEqual([
      { tick: 1, command: "throttle", kind: "release" },
    ]);
    expect(r.recorded()).toHaveLength(3);
  });

  it("drops undrained events on a reset", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.keyDown("KeyA");
    r.keyUp("KeyA");
    r.reset();
    expect(r.drain(0)).toEqual([
      { tick: 0, command: "throttle", kind: "press" },
    ]);
  });

  it("leaves an earlier recording as it was after a reset", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.drain(5);
    const before = r.recorded();
    r.reset();
    r.drain(0);
    expect(before).toEqual([{ tick: 5, command: "throttle", kind: "press" }]);
  });

  it("queues nothing on a reset with no key down", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.keyUp("KeyW");
    r.drain(0);
    r.reset();
    expect(r.drain(0)).toEqual([]);
    expect(r.recorded()).toEqual([]);
  });

  it("queues nothing on a reset after focus was lost", () => {
    const r = createRecorder();
    r.keyDown("KeyW");
    r.drain(0);
    r.releaseAll();
    r.reset();
    expect(r.drain(0)).toEqual([]);
  });

  it("starts each recorder empty", () => {
    const first = createRecorder();
    first.keyDown("KeyW");
    first.drain(0);
    const second = createRecorder();
    expect(second.recorded()).toEqual([]);
    second.keyUp("KeyW");
    expect(second.drain(0)).toEqual([]);
  });
});

describe("a run recorded through the recorder", () => {
  const level = {
    ...buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 })),
    parTicks: 100,
  };

  const keys: Record<number, (r: ReturnType<typeof createRecorder>) => void> = {
    0: (r) => r.keyDown("KeyQ"),
    130: (r) => {
      r.keyDown("KeyA");
      r.keyUp("KeyA");
    },
    131: (r) => r.keyDown("KeyW"),
    132: (r) => r.keyDown("KeyW"),
    250: (r) => {
      r.keyUp("KeyQ");
      r.keyDown("KeyS");
    },
    260: (r) => r.releaseAll(),
    261: (r) => r.keyUp("KeyW"),
    300: (r) => {
      r.keyDown("KeyW");
      r.keyUp("KeyW");
      r.keyDown("KeyW");
    },
  };

  it("replays to the state the live run reached", () => {
    const r = createRecorder();
    let state = initialState(level);
    while (state.status === "running") {
      keys[state.tick]?.(r);
      state = step(level, state, r.drain(state.tick));
    }
    r.keyDown("KeyD");

    expect(state.tick).toBe(level.parTicks * 4);
    expect(state.car).not.toEqual(initialState(level).car);
    expect(r.recorded().map((e) => [e.tick, e.command, e.kind])).toEqual([
      [0, "signalLeft", "press"],
      [130, "laneLeft", "press"],
      [130, "laneLeft", "release"],
      [131, "throttle", "press"],
      [250, "signalLeft", "release"],
      [250, "brake", "press"],
      [260, "throttle", "release"],
      [260, "brake", "release"],
      [300, "throttle", "press"],
      [300, "throttle", "release"],
      [300, "throttle", "press"],
    ]);
    expect(runReplay(level, encodeReplay(level.id, r.recorded()))).toEqual(
      state,
    );
  });
});
