import { describe, expect, it } from "vitest";

import { CUE_GAP_TICKS, CUE_PRIORITY } from "./cues";
import type { SoundDirector } from "./sound-director";
import { at, base, fine, hud, result, rig, speedUp } from "./testing-director";

function reachTurn(director: SoundDirector, onRoute = true): void {
  director.hud(hud({ metres: 20 }), hud({ onRoute }));
  director.frame(base);
}

function passTo(director: SoundDirector, tick: number): void {
  director.tick(at(tick - 1), at(tick));
}

describe("the limits of the sound director", () => {
  it("the turn ding is not repeated inside 120 ticks", () => {
    const { director, played } = rig();
    director.hud(null, hud({ metres: 20 }));
    passTo(director, 10);
    reachTurn(director);
    passTo(director, 129);
    reachTurn(director);
    expect(played()).toEqual(["turnNow"]);
    passTo(director, 130);
    reachTurn(director);
    expect(played()).toEqual(["turnNow", "turnNow"]);
    expect(CUE_GAP_TICKS.turnNow).toBe(120);
  });

  it("the unset ding keeps its own 120 ticks", () => {
    const { director, played } = rig();
    director.hud(null, hud({ metres: 20 }));
    passTo(director, 10);
    reachTurn(director);
    passTo(director, 60);
    reachTurn(director, false);
    passTo(director, 179);
    reachTurn(director, false);
    expect(played()).toEqual(["turnNow", "turnUnset"]);
    passTo(director, 180);
    reachTurn(director, false);
    expect(played()).toEqual(["turnNow", "turnUnset", "turnUnset"]);
  });

  it("a larger fine is ranked above a smaller one", () => {
    expect(CUE_PRIORITY.fineLarge).toBeLessThan(CUE_PRIORITY.fineMedium);
    expect(CUE_PRIORITY.fineMedium).toBeLessThan(CUE_PRIORITY.fineSmall);
    const { director, played } = rig();
    fine(director, 10, "NO_SIGNAL");
    fine(director, 11, "SPEEDING");
    fine(director, 12, "RED_LIGHT");
    director.tick(at(13), {
      ...at(14),
      state: {
        ...at(14).state,
        bonuses: [{ code: "ROUNDABOUT_SIGNAL", tick: 14 }],
      },
    });
    director.frame(base);
    expect(played()).toEqual(["fineLarge", "fineMedium", "fineSmall"]);
  });

  it("a cue dropped by the frame limit has not used its gap", () => {
    const { director, played } = rig();
    director.tick(
      at(10),
      at(11, { speedingTicks: 1 }, ["CARGO_CURVE", "RED_LIGHT"]),
    );
    fine(director, 11, "NO_SIGNAL");
    director.frame(base);
    expect(played()).toEqual(["fineLarge", "fineSmall", "cargoShift"]);
    speedUp(director, 60);
    director.frame(base);
    expect(played().at(-1)).toBe("overLimit");
    speedUp(director, 100);
    director.frame(base);
    expect(played().filter((id) => id === "overLimit")).toEqual(["overLimit"]);
  });

  it("a restart starts the gaps from tick zero", () => {
    const { director, played } = rig();
    passTo(director, 5000);
    director.restarted();
    director.hud(null, hud({ metres: 20 }));
    reachTurn(director);
    passTo(director, 119);
    reachTurn(director);
    expect(played()).toEqual(["uiRestart", "turnNow"]);
    passTo(director, 120);
    reachTurn(director);
    expect(played()).toEqual(["uiRestart", "turnNow", "turnNow"]);
  });

  it("nothing reaches the output after destroy", () => {
    const { director, calls } = rig();
    fine(director, 10, "RED_LIGHT");
    director.destroy();
    calls.length = 0;
    director.ended(result("crashed"));
    director.ended(result("delivered", 3));
    director.setPaused(true, true);
    director.setPaused(false, true);
    director.restarted();
    director.setMuted(true);
    director.setMuted(false);
    director.hud(hud({ metres: 20 }), hud({}));
    director.frame(base);
    director.destroy();
    expect(calls).toEqual([]);
  });
});
