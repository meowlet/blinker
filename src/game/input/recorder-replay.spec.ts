import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import { encodeReplay, runReplay } from "@/game/sim/replay";
import { initialState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";

import { createRecorder } from "./recorder";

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
