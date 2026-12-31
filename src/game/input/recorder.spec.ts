import { describe, expect, it } from "vitest";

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
