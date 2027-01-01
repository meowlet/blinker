import { describe, expect, it } from "vitest";

import { LANES_CLEAR, type LaneWarning } from "@/game/lane-clear";
import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import type { TurnHint } from "@/game/next-turn";
import { BLINK_TICKS } from "@/game/signal-blink";
import type { Car, RunState } from "@/game/sim/run-state";
import { initialState } from "@/game/sim/run-state";
import type { RunResult } from "@/game/sim/score";
import { drive, startInLane } from "@/game/sim/testing";
import {
  BRAKE_RAMP_TICKS,
  MAX_SPEED,
  SIGNAL_MIN_TICKS,
  type PenaltyCode,
} from "@/game/sim/tuning";
import { kmh } from "@/game/sim/units";

import { CUE_IDS, type Cue, type CueId } from "./cues";
import {
  bedLevels,
  endCues,
  tickCues,
  turnCues,
  type SoundView,
} from "./sound-cues";

const level = buildLevel(straightRoad({ lanes: 3 }));
const base: RunState = {
  ...startInLane(level, { lane: 1, speed: kmh(40) }),
  tick: 100,
};
const seen = new Set<CueId>();

function view(state: RunState, laneBusy: LaneWarning = LANES_CLEAR): SoundView {
  return { state, laneBusy };
}

function later(
  from: RunState,
  car: Partial<Car> = {},
  rest: Partial<RunState> = {},
): RunState {
  return {
    ...from,
    ...rest,
    tick: from.tick + 1,
    car: { ...from.car, ...car },
  };
}

function note(cues: Cue[]): Cue[] {
  for (const { id } of cues) seen.add(id);
  return cues;
}

function ids(cues: Cue[]): CueId[] {
  return note(cues).map(({ id }) => id);
}

function heard(
  car: Partial<Car> = {},
  rest: Partial<RunState> = {},
  busy: [LaneWarning, LaneWarning] = [LANES_CLEAR, LANES_CLEAR],
  from: RunState = base,
): CueId[] {
  return ids(
    tickCues(view(from, busy[0]), view(later(from, car, rest), busy[1])),
  );
}

function fined(...codes: PenaltyCode[]): Cue[] {
  const penalties = codes.map((code) => ({ code, tick: base.tick }));
  return note(tickCues(view(base), view(later(base, {}, { penalties }))));
}

function hint(patch: Partial<TurnHint> = {}): TurnHint {
  return {
    turn: "left",
    exit: null,
    ordinal: null,
    metres: 0,
    onRoute: true,
    press: null,
    rejoin: false,
    ...patch,
  };
}

function result(status: RunResult["status"], stars: RunResult["stars"] = 0) {
  return {
    status,
    stars,
    ticks: 0,
    timeMs: 0,
    penaltyMs: 0,
    bonusMs: 0,
    totalMs: 0,
  };
}

describe("tickCues", () => {
  it("ticks when the lamp lights and tocks when it goes dark", () => {
    let state = startInLane(level, { speed: kmh(30) });
    const clicks: { id: CueId; signalTicks: number }[] = [];
    for (let n = 0; n < 70; n++) {
      const next = drive(level, [[0, "signalLeft", "press"]], 1, state);
      for (const id of ids(tickCues(view(state), view(next))))
        clicks.push({ id, signalTicks: next.car.signalTicks });
      state = next;
    }
    expect(clicks.map(({ id }) => id)).toEqual([
      "signalTick",
      "signalTock",
      "signalTick",
      "signalTock",
    ]);
    expect(clicks[3]?.signalTicks).toBe(SIGNAL_MIN_TICKS);
  });

  it("the fourth click is the legal moment", () => {
    expect(SIGNAL_MIN_TICKS).toBe(3 * BLINK_TICKS);
  });

  it("is silent while the lamp holds its state", () => {
    const lit: Partial<Car> = { signal: "left", signalTicks: 5 };
    expect(heard({ signalTicks: 6 }, {}, undefined, later(base, lit))).toEqual(
      [],
    );
    expect(heard()).toEqual([]);
  });

  it("swishes when the car starts across, not while it is crossing or done", () => {
    const crossing = { to: 2, ticksLeft: 60, solidCrossed: false };
    expect(heard({ laneChange: crossing })).toEqual(["laneStart"]);
    const under = later(base, { laneChange: crossing });
    expect(
      heard(
        { laneChange: { ...crossing, ticksLeft: 59 } },
        {},
        undefined,
        under,
      ),
    ).toEqual([]);
    expect(heard({ laneChange: null }, {}, undefined, under)).toEqual([]);
  });

  it("a new fine plays the tier of its seconds", () => {
    expect(fined("NO_SIGNAL")).toEqual([{ id: "fineSmall", delayMs: 0 }]);
    expect(fined("SPEEDING")).toEqual([{ id: "fineMedium", delayMs: 0 }]);
    expect(fined("NO_ENTRY")).toEqual([{ id: "fineMedium", delayMs: 0 }]);
    expect(fined("RED_LIGHT")).toEqual([{ id: "fineLarge", delayMs: 0 }]);
    expect(fined("NO_SIGNAL", "RED_LIGHT")).toEqual([
      { id: "fineLarge", delayMs: 0 },
    ]);
    expect(fined("SOLID_LINE", "WRONG_LANE")).toEqual([
      { id: "fineMedium", delayMs: 0 },
    ]);
    expect(fined()).toEqual([]);
  });

  it("an old fine is not played again", () => {
    const penalties = [{ code: "RED_LIGHT" as const, tick: 3 }];
    const from = later(base, {}, { penalties });
    expect(heard({}, { penalties }, undefined, from)).toEqual([]);
  });

  it("cargo fines play their cause first", () => {
    expect(fined("CARGO_EMERGENCY")).toEqual([
      { id: "screech", delayMs: 0 },
      { id: "fineSmall", delayMs: 150 },
    ]);
    expect(fined("CARGO_CURVE")).toEqual([
      { id: "cargoShift", delayMs: 0 },
      { id: "fineMedium", delayMs: 150 },
    ]);
  });

  it("a bonus chimes once when it is given", () => {
    const bonuses = [{ code: "ROUNDABOUT_SIGNAL" as const, tick: base.tick }];
    expect(heard({}, { bonuses })).toEqual(["bonus"]);
    expect(
      heard({}, { bonuses }, undefined, later(base, {}, { bonuses })),
    ).toEqual([]);
  });

  it("warns once when the speed passes the margin", () => {
    expect(heard({ speedingTicks: 1 })).toEqual(["overLimit"]);
    const over = later(base, { speedingTicks: 1 });
    expect(heard({ speedingTicks: 2 }, {}, undefined, over)).toEqual([]);
    expect(heard({ speedingTicks: 0 }, {}, undefined, over)).toEqual([]);
  });

  it("says nothing while a lane is barred and the player shows no intent", () => {
    const busy = { left: true, right: false };
    expect(heard({}, {}, [LANES_CLEAR, busy])).toEqual([]);
    const right = later(base, { signal: "right", signalTicks: 45 });
    expect(heard({ signalTicks: 46 }, {}, [LANES_CLEAR, busy], right)).toEqual(
      [],
    );
    expect(heard({}, { held: ["laneRight"] }, [busy, busy])).toEqual([]);
  });

  it("a lane closing on the signalled side warns once", () => {
    const busy = { left: true, right: false };
    const signalling = later(base, { signal: "left", signalTicks: 45 });
    const still: Partial<Car> = { signalTicks: 46 };
    expect(heard(still, {}, [LANES_CLEAR, busy], signalling)).toEqual([
      "laneBarred",
    ]);
    expect(heard(still, {}, [busy, busy], signalling)).toEqual([]);
  });

  it("a lane key toward a barred lane warns", () => {
    const busy = { left: false, right: true };
    expect(heard({}, { held: ["laneRight"] }, [busy, busy])).toEqual([
      "laneBarred",
    ]);
    const holding = later(base, {}, { held: ["laneRight"] });
    expect(heard({}, { held: ["laneRight"] }, [busy, busy], holding)).toEqual(
      [],
    );
    expect(heard({}, { held: ["laneRight"] })).toEqual([]);
  });

  it("a shorter penalty list plays nothing", () => {
    const end: RunState = {
      ...base,
      status: "crashed",
      car: { ...base.car, signal: "left", signalTicks: 5, speedingTicks: 9 },
      penalties: [{ code: "RED_LIGHT", tick: 90 }],
    };
    expect(tickCues(view(end), view(initialState(level)))).toEqual([]);
    const running: RunState = { ...end, status: "running" };
    expect(tickCues(view(running), view(initialState(level)))).toEqual([]);
  });
});

describe("turnCues", () => {
  it("the turn plate reaching Ngay dings once", () => {
    expect(ids(turnCues(hint({ metres: 20 }), hint()))).toEqual(["turnNow"]);
    expect(ids(turnCues(hint(), hint()))).toEqual([]);
    expect(ids(turnCues(hint({ metres: 30 }), hint({ metres: 20 })))).toEqual(
      [],
    );
    expect(ids(turnCues(hint(), null))).toEqual([]);
  });

  it("dings twice when the exit is not the chosen one", () => {
    const unset = hint({ onRoute: false, press: "left" });
    expect(ids(turnCues(hint({ metres: 20 }), unset))).toEqual(["turnUnset"]);
    expect(ids(turnCues(unset, unset))).toEqual([]);
    expect(
      ids(turnCues(null, hint({ turn: "straight", onRoute: false }))),
    ).toEqual(["turnUnset"]);
  });

  it("a straight turn on route is silent", () => {
    expect(
      ids(turnCues(hint({ metres: 20 }), hint({ turn: "straight" }))),
    ).toEqual([]);
  });
});

describe("endCues", () => {
  it("end cues", () => {
    expect(note(endCues(result("crashed")))).toEqual([
      { id: "crash", delayMs: 0 },
    ]);
    expect(note(endCues(result("timedOut")))).toEqual([
      { id: "runFailed", delayMs: 0 },
    ]);
    expect(endCues(result("voided"))).toEqual([
      { id: "runFailed", delayMs: 0 },
    ]);
    expect(endCues(result("delivered", 2))).toEqual([
      { id: "delivered", delayMs: 0 },
      { id: "star1", delayMs: 620 },
      { id: "star2", delayMs: 840 },
    ]);
    expect(ids(endCues(result("delivered", 3)))).toEqual([
      "delivered",
      "star1",
      "star2",
      "star3",
    ]);
    expect(endCues(result("delivered", 0))).toEqual([
      { id: "delivered", delayMs: 0 },
    ]);
    expect(endCues(result("running"))).toEqual([]);
  });
});

describe("bedLevels", () => {
  it("is silent at rest and after the run ended", () => {
    const still = later(base, { speed: 0, brakeTicks: 20 });
    expect(bedLevels(still)).toEqual({ road: 0, brake: 0 });
    expect(bedLevels({ ...base, status: "delivered" })).toEqual({
      road: 0,
      brake: 0,
    });
  });

  it("follows the speed and the brake ramp", () => {
    const half = later(base, { speed: MAX_SPEED / 2 });
    expect(bedLevels(half)).toEqual({ road: 0.5, brake: 0 });
    expect(kmh(45)).toBe(MAX_SPEED / 2);
    expect(bedLevels(later(half, { brakeTicks: 20 })).brake).toBe(0.5);
    expect(
      bedLevels(later(half, { brakeTicks: BRAKE_RAMP_TICKS + 30 })).brake,
    ).toBe(1);
  });
});

describe("the cue table", () => {
  it("every cue id is produced by some case", () => {
    const made = [...seen, "uiPause", "uiResume", "uiRestart"];
    expect(made.toSorted()).toEqual([...CUE_IDS].toSorted());
  });
});
