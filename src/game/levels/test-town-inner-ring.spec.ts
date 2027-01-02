import { beforeAll, describe, expect, it } from "vitest";

import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { shiftedBy } from "./testing-meetings";

const town = loadLevel("test-town");
const ARCS = [30, 31, 32];
const LAST_ARC = 32;
const HIGHWAY = 16;
const INNER = 0;
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);
const INNER_LANE: Habits = {
  ...LAWFUL,
  jumpsQueueOn: Object.fromEntries(ARCS.map((arc) => [arc, INNER])),
};

type Round = {
  by: number;
  status: string;
  log: string[];
  leftRingIn: number | null;
  joinedIn: number | null;
};

function round(by: number): Round {
  const level = shiftedBy(town, seconds(by));
  let leftRingIn: number | null = null;
  let joinedIn: number | null = null;
  const flight = fly(level, (state) => {
    const { place } = state.car;
    if (place.kind === "segment" && place.id === LAST_ARC)
      leftRingIn = place.lane;
    if (place.kind === "segment" && place.id === HIGHWAY)
      joinedIn ??= place.lane;
    return pilot(level, state, INNER_LANE);
  });
  const { status } = flight.end;
  return { by, status, log: flight.log, leftRingIn, joinedIn };
}

describe("a lawful run of the test town that takes the inner lane of the ring", () => {
  const rounds: Round[] = [];

  beforeAll(() => {
    for (const by of SHIFTS) rounds.push(round(by));
  }, 240_000);

  it("is delivered without a penalty, with the traffic up to 10 seconds early or late", () => {
    expect(rounds).toHaveLength(SHIFTS.length);
    expect(
      rounds.filter(({ status, log }) => status !== "delivered" || log.length),
    ).toEqual([]);
  });

  it("leaves the ring from the inner lane into the left lane of the highway", () => {
    expect(rounds.filter(({ leftRingIn }) => leftRingIn !== INNER)).toEqual([]);
    expect(rounds.filter(({ joinedIn }) => joinedIn !== INNER)).toEqual([]);
  });
});
