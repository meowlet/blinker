import { describe, expect, it } from "vitest";

import { createRecorder } from "./recorder";

describe("a recorder that is reset", () => {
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
});
