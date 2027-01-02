import { describe, expect, it } from "vitest";

import { MAX_SPEED } from "@/game/sim/tuning";

import {
  at,
  base,
  BUSY,
  fine,
  hud,
  result,
  rig,
  speedUp,
} from "./testing-director";

describe("the sound director over a run", () => {
  it("restart stops everything and plays only the restart cue", () => {
    const { director, calls } = rig();
    director.frame(base);
    speedUp(director, 10);
    director.frame(base);
    fine(director, 20, "RED_LIGHT");
    calls.length = 0;
    director.restarted();
    director.frame(at(0, { speed: 0 }).state);
    expect(calls).toEqual([
      ["stopAll"],
      ["beds", 0, 0],
      ["play", "uiRestart", 0],
    ]);
    speedUp(director, 0);
    director.frame(at(1, { speed: 0 }).state);
    expect(calls.at(-1)).toEqual(["play", "overLimit", 0]);
  });

  it("a lane key held through a restart does not warn of a barred lane on the first tick, a later press does", () => {
    const { director, played } = rig();
    const clear = at(0, { speed: 0 });
    const keyed = at(1, { speed: 0 });
    const pressed = {
      state: { ...keyed.state, held: ["laneRight" as const] },
      laneBusy: BUSY,
    };
    director.tick({ ...clear, laneBusy: BUSY }, pressed);
    director.frame(pressed.state);
    expect(played()).toEqual(["laneBarred"]);
    director.restarted();
    director.tick({ ...clear, laneBusy: BUSY }, pressed);
    director.frame(pressed.state);
    expect(played()).toEqual(["laneBarred", "uiRestart"]);
    const released = { ...at(2, { speed: 0 }), laneBusy: BUSY };
    director.tick(pressed, released);
    director.tick(released, {
      state: { ...at(3, { speed: 0 }).state, held: ["laneRight" as const] },
      laneBusy: BUSY,
    });
    director.frame(released.state);
    expect(played()).toEqual(["laneBarred", "uiRestart", "laneBarred"]);
  });

  it("the turn plate dings when it reaches the turn, never on the first plate of a run", () => {
    const { director, played } = rig();
    director.hud(null, hud({}));
    director.frame(base);
    expect(played()).toEqual([]);
    director.hud(hud({ metres: 20 }), hud({}));
    director.frame(base);
    expect(played()).toEqual(["turnNow"]);
    director.restarted();
    director.hud(hud({ metres: 20 }), hud({ onRoute: false }));
    director.frame(base);
    expect(played()).toEqual(["turnNow", "uiRestart"]);
  });

  it("a pause by blur is silent, a pause by the player is not", () => {
    const { director, calls } = rig();
    director.setPaused(true, false);
    director.setPaused(false, false);
    expect(calls).toEqual([
      ["held", true],
      ["held", false],
    ]);
    calls.length = 0;
    director.setPaused(true, true);
    director.setPaused(false, true);
    expect(calls).toEqual([
      ["held", true],
      ["play", "uiPause", 0],
      ["held", false],
      ["play", "uiResume", 0],
    ]);
  });

  it("an ended run stops the beds and plays the end cues", () => {
    const crashed = rig();
    crashed.director.frame(base);
    fine(crashed.director, 10, "NO_YIELD");
    crashed.director.ended(result("crashed"));
    crashed.director.frame({ ...base, status: "crashed" });
    expect(crashed.calls).toEqual([
      ["beds", 0.5, 0],
      ["stopAll"],
      ["beds", 0, 0],
      ["play", "crash", 0],
    ]);

    const delivered = rig();
    delivered.director.frame(base);
    delivered.director.ended(result("delivered", 2));
    expect(delivered.calls).toEqual([
      ["beds", 0.5, 0],
      ["beds", 0, 0],
      ["play", "delivered", 0],
      ["play", "star1", 620],
      ["play", "star2", 840],
    ]);
  });

  it("destroy destroys the output once", () => {
    const { director, calls } = rig();
    director.destroy();
    director.destroy();
    fine(director, 10, "RED_LIGHT");
    director.frame(base);
    director.restarted();
    director.setPaused(true, true);
    director.setMuted(true);
    expect(calls).toEqual([["destroy"]]);
  });

  it("beds are sent only when they change by 0.02 or more", () => {
    const { director, calls } = rig();
    const speeds = [0.5, 0.51, 0.519, 0.52, 0.53, 0.01, 0];
    for (const share of speeds)
      director.frame(at(1, { speed: MAX_SPEED * share }).state);
    director.frame(at(1, { speed: MAX_SPEED * 0.52, brakeTicks: 4 }).state);
    expect(calls).toEqual([
      ["beds", 0.5, 0],
      ["beds", 0.52, 0],
      ["beds", 0.01, 0],
      ["beds", 0, 0],
      ["beds", 0.52, 0.1],
    ]);
  });
});
