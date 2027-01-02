import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";

import type { Body } from "./collision";
import { crossingPhase } from "./crossings";
import { crossedByCommitted, mustYield } from "./gates";
import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Crossing,
  type Level,
} from "./level";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { npcOf, patchSegment, withNpcs } from "./testing";
import { BRAKE_MAX } from "./tuning";
import { brakeDistance, kmh, metres, seconds } from "./units";

const cross = buildLevel(crossroads());
const lit = buildLevel(crossroads({ lights: true }));
const ring = buildLevel(roundabout());
const SOUTH_IN = 0;
const WEST_IN = 3;
const STRAIGHT = 2;

function onRoad(
  level: Level,
  id: number,
  back: number,
  o: Partial<Body>,
): Body {
  const pos = segmentOf(level, id).length - back;
  return { place: { kind: "segment", id, lane: 0, pos }, speed: 0, ...o };
}

describe("a vehicle that can no longer stop before a junction", () => {
  const centre = junctionOf(cross, 0);
  const own = connectorOf(centre, STRAIGHT);
  const speed = kmh(50);
  const room = brakeDistance(speed, BRAKE_MAX);
  const across = (other: Body) =>
    crossedByCommitted(cross, centre, own, [undefined, other], 0, BRAKE_MAX);

  it("is committed from one position inside its braking distance", () => {
    expect(across(onRoad(cross, WEST_IN, room, { speed }))).toBe(false);
    expect(across(onRoad(cross, WEST_IN, room - 1, { speed }))).toBe(true);
  });

  it("counts only in a lane whose connectors cross the path", () => {
    const blind: Level = {
      ...cross,
      junctions: cross.junctions.map((junction) => ({
        ...junction,
        connectors: junction.connectors.map((connector) =>
          connector.id === STRAIGHT
            ? {
                ...connector,
                conflicts: connector.conflicts.filter(
                  (id) => connectorOf(centre, id).fromLane !== 1,
                ),
              }
            : connector,
        ),
      })),
    };
    const quiet = junctionOf(blind, 0);
    const judge = (lane: number, to?: number) =>
      crossedByCommitted(
        blind,
        quiet,
        connectorOf(quiet, STRAIGHT),
        [
          undefined,
          {
            ...onRoad(blind, WEST_IN, 1, { speed }),
            place: {
              kind: "segment",
              id: WEST_IN,
              lane,
              pos: segmentOf(blind, WEST_IN).length - 1,
            },
            laneChange:
              to === undefined
                ? null
                : { to, ticksLeft: 50, solidCrossed: false },
          },
        ],
        0,
        BRAKE_MAX,
      );
    expect(judge(0)).toBe(true);
    expect(judge(1)).toBe(false);
    expect(judge(1, 0)).toBe(true);
  });

  it("does not count on a road that leads to another junction", () => {
    const away = { ...onRoad(cross, 4, 1, { speed }) };
    expect(across(away)).toBe(false);
  });
});

describe("how far back a vehicle that enters a roundabout looks", () => {
  const entry = connectorOf(junctionOf(ring, 0), 0);
  const seen = (segmentId: number) =>
    mustYield(
      ring,
      junctionOf(ring, 0),
      entry,
      [
        {
          place: { kind: "segment", id: segmentId, lane: 0, pos: 0 },
          speed: kmh(30),
        },
      ],
      -1,
      100_000,
    );

  it("is three junctions: an arm three junctions round is seen, the road behind it is not", () => {
    expect(seen(8)).toBe(true);
    expect(seen(7)).toBe(true);
    expect(seen(6)).toBe(false);
    expect(seen(0)).toBe(false);
  });
});

describe("a vehicle with pedestrians before a red light", () => {
  const zebra: Crossing = {
    segmentId: SOUTH_IN,
    from: segmentOf(lit, SOUTH_IN).length - metres(7),
    to: segmentOf(lit, SOUTH_IN).length - metres(3),
    period: seconds(40),
    offset: seconds(11),
    wait: seconds(1),
    cross: seconds(10),
  };
  const level: Level = { ...lit, crossings: [zebra] };

  it("stops for the pedestrians, not at the line behind them", () => {
    const placed = withNpcs(
      level,
      { ...initialState(level), tick: seconds(11) },
      [
        {
          segmentId: SOUTH_IN,
          pos: zebra.from - metres(40),
          kmh: 40,
          exits: [STRAIGHT],
        },
      ],
    );
    let { state } = placed;
    let stood = 0;
    for (let n = 0; n < seconds(10); n++) {
      state = step(placed.level, state, []);
      const npc = npcOf(state);
      if (crossingPhase(zebra, state.tick) !== "clear")
        expect(npc.place.pos).toBeLessThanOrEqual(zebra.from);
      if (npc.speed === 0) stood++;
    }
    expect(stood).toBeGreaterThan(seconds(5));
    expect(npcOf(state).place.pos).toBeGreaterThan(zebra.from - metres(1));
  });
});

describe("a vehicle that runs out a yellow and sees a second yellow light behind it", () => {
  const YELLOW = 480;
  const beyond = patchSegment(lit, 4, { length: metres(40) });
  const twice: Level = {
    ...beyond,
    junctions: beyond.junctions.map((junction) =>
      junction.id === 3
        ? {
            ...junction,
            lights: {
              offset: 0,
              phases: [
                { segmentId: 4, offset: 0, green: 0, yellow: 600, red: 600 },
              ],
            },
          }
        : junction,
    ),
  };

  function after(level: Level, ticks: number): RunState {
    const placed = withNpcs(level, { ...initialState(level), tick: YELLOW }, [
      {
        segmentId: SOUTH_IN,
        pos: segmentOf(level, SOUTH_IN).length - metres(2),
        kmh: 60,
        exits: [STRAIGHT, 0],
      },
    ]);
    let state = placed.state;
    for (let n = 0; n < ticks; n++) state = step(placed.level, state, []);
    return state;
  }

  it("stops for the second one, which it could still stop for", () => {
    expect(npcOf(after(twice, 1)).couldStopOnYellow).toBe(false);
    const stands = (level: Level) =>
      after(level, 600).npcs.some(
        (npc) =>
          npc.speed === 0 && npc.place.kind === "segment" && npc.place.id === 4,
      );
    expect(stands(beyond)).toBe(false);
    expect(stands(twice)).toBe(true);
  });
});
