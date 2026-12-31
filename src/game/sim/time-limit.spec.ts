import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { scoreRun } from "./score";
import { step, TIMEOUT_PARS } from "./step";
import { drive, hold, startInLane } from "./testing";
import { kmh } from "./units";

const level = buildLevel(straightRoad());
const ROAD = level.start.segmentId;
const KERB_LANE = segmentOf(level, ROAD).lanes;
const { goal } = level;
const MIDDLE = Math.floor((goal.from + goal.to) / 2);
const BRAKE = hold("brake");

type Start = { lane?: number; pos: number; speed?: number; on?: Level };

function from(o: Start): RunState {
  return startInLane(o.on ?? level, {
    lane: o.lane ?? KERB_LANE,
    pos: o.pos,
    speed: o.speed ?? 0,
  });
}

describe("the time limit", () => {
  const last = level.parTicks * TIMEOUT_PARS;

  it("ends the run of a car that never moves", () => {
    const idle = drive(level, [], last, initialState(level));
    expect(idle.status).toBe("timedOut");
    expect(idle.tick).toBe(last);
    expect(scoreRun(level, idle).stars).toBe(0);
    expect(step(level, idle, [])).toBe(idle);
    expect(drive(level, [], last - 1, initialState(level)).status).toBe(
      "running",
    );
  });

  it("loses to a delivery made on the last tick", () => {
    const rolling = {
      ...from({ pos: MIDDLE, speed: kmh(0.5) }),
      tick: last - 1,
    };
    const end = drive(level, BRAKE, 1, rolling);
    expect(end.tick).toBe(last);
    expect(end.status).toBe("delivered");
    expect(scoreRun(level, end).stars).toBe(1);
  });
});
