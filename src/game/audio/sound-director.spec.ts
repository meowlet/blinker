import { describe, expect, it } from "vitest";

import {
  base,
  at,
  BUSY,
  CROSSING,
  fine,
  hud,
  result,
  rig,
  speedUp,
} from "./testing-director";

describe("the sound director", () => {
  it("plays nothing until a frame is drawn", () => {
    const { director, played } = rig();
    fine(director, 10, "NO_SIGNAL");
    expect(played()).toEqual([]);
    director.frame(base);
    expect(played()).toEqual(["fineSmall"]);
  });

  it("flushes each cue id once per frame", () => {
    const { director, played } = rig();
    for (let n = 0; n < 5; n++) fine(director, 10 + n, "NO_SIGNAL");
    director.frame(base);
    expect(played()).toEqual(["fineSmall"]);
    director.frame(base);
    expect(played()).toEqual(["fineSmall"]);
  });

  it("keeps the three highest priorities", () => {
    const { director, played } = rig();
    director.tick(at(10), at(11, { speedingTicks: 1, laneChange: CROSSING }));
    director.tick(at(11), {
      ...at(12, {}, ["CARGO_EMERGENCY"]),
      state: {
        ...at(12, {}, ["CARGO_EMERGENCY"]).state,
        bonuses: [{ code: "ROUNDABOUT_SIGNAL", tick: 11 }],
      },
    });
    director.frame(base);
    expect(played()).toEqual(["fineSmall", "bonus", "screech"]);
  });

  it("never drops the indicator click", () => {
    const { director, played } = rig();
    director.tick(
      at(10, { signal: "left", signalTicks: 19 }),
      at(11, { signal: "left", signalTicks: 20, speedingTicks: 1 }, [
        "CARGO_CURVE",
        "RED_LIGHT",
      ]),
    );
    director.tick(at(11), at(12, { laneChange: CROSSING }));
    director.frame(base);
    expect(played()).toEqual([
      "fineLarge",
      "cargoShift",
      "overLimit",
      "signalTock",
    ]);
  });

  it("drops a cue inside its gap", () => {
    const { director, played } = rig();
    speedUp(director, 10);
    director.frame(base);
    speedUp(director, 110);
    director.frame(base);
    expect(played()).toEqual(["overLimit"]);
    speedUp(director, 191);
    director.frame(base);
    expect(played()).toEqual(["overLimit", "overLimit"]);
  });

  it("a barred lane beats the lane start", () => {
    const { director, played } = rig();
    const pressed = at(11, { laneChange: CROSSING });
    director.tick(
      { ...at(10), laneBusy: BUSY },
      {
        state: { ...pressed.state, held: ["laneRight"] },
        laneBusy: BUSY,
      },
    );
    director.frame(base);
    expect(played()).toEqual(["laneBarred"]);
  });

  it("a large fine ducks the beds", () => {
    const { director, calls } = rig();
    fine(director, 10, "SPEEDING");
    director.frame(at(11, { speed: 0 }).state);
    expect(calls).toEqual([["play", "fineMedium", 0]]);
    fine(director, 20, "RED_LIGHT");
    director.frame(at(21, { speed: 0 }).state);
    expect(calls.slice(1)).toEqual([
      ["play", "fineLarge", 0],
      ["duck", 600],
    ]);
  });

  it("plays nothing while muted and updates the beds", () => {
    const { director, calls } = rig();
    director.setMuted(true);
    fine(director, 10, "RED_LIGHT");
    director.hud(null, hud({ metres: 20 }));
    director.hud(hud({ metres: 20 }), hud({}));
    director.frame(base);
    director.ended(result("crashed"));
    director.setPaused(true, true);
    director.restarted();
    expect(calls).toEqual([
      ["muted", true],
      ["beds", 0.5, 0],
      ["stopAll"],
      ["beds", 0, 0],
      ["held", true],
      ["stopAll"],
    ]);
  });

  it("a fine from before the mute is not played after it", () => {
    const { director, played } = rig();
    fine(director, 10, "RED_LIGHT");
    director.setMuted(true);
    director.setMuted(false);
    director.frame(base);
    expect(played()).toEqual(["uiResume"]);
  });
});
