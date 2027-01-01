import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";

import { defaultExit } from "./exits";
import { segmentOf, type Level } from "./level";
import { limitAt } from "./rules";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { codesOf } from "./testing";
import { LAWFUL, pilot } from "./testing-pilot";
import { SPEEDING_MARGIN, YELLOW_REACTION_TICKS } from "./tuning";
import { kmh, metres, seconds } from "./units";

const town = loadLevel("test-town");
const quiet: Level = { ...town, traffic: [], crossings: [] };

function coastFrom(
  segmentId: number,
  onset: number,
  away: number,
  speed: number,
  brakeAfter = -1,
): { latched: boolean | null; codes: string[] } {
  const road = segmentOf(quiet, segmentId);
  const base = initialState(quiet);
  let state: RunState = {
    ...base,
    tick: onset,
    car: {
      ...base.car,
      speed,
      exit: defaultExit(quiet, segmentId) ?? 1,
      place: {
        kind: "segment",
        id: segmentId,
        lane: 0,
        pos: road.length - away,
      },
    },
  };
  let latched: boolean | null = null;
  for (let n = 0; n < 600 && state.car.place.kind === "segment"; n++) {
    state = step(
      quiet,
      state,
      n === brakeAfter
        ? [{ tick: state.tick, command: "brake", kind: "press" }]
        : [],
    );
    if (n === 0) latched = state.car.couldStopOnYellow;
    if (state.car.speed === 0) break;
  }
  return { latched, codes: codesOf(state) };
}

describe("a yellow light of the test town", { timeout: 30_000 }, () => {
  const approaches = quiet.junctions.flatMap((junction) =>
    (junction.lights?.phases ?? []).map((phase) => ({
      segmentId: phase.segmentId,
      onset: (junction.lights?.offset ?? 0) + phase.offset + phase.green,
    })),
  );

  it("is found on every lit approach", () => {
    expect(approaches.length).toBeGreaterThanOrEqual(4);
  });

  it.each(approaches)(
    "never turns red on a coasting car too close to stop on segment $segmentId",
    ({ segmentId, onset }) => {
      const road = segmentOf(quiet, segmentId);
      const top = limitAt(road, road.length) + SPEEDING_MARGIN;
      const fined: string[] = [];
      let free = 0;
      const speeds = [top];
      for (let speed = kmh(6); speed < top; speed += kmh(1.5))
        speeds.push(speed);
      for (const speed of speeds)
        for (let m = 1; m <= 55 && metres(m) <= road.length; m += 0.5) {
          const { latched, codes } = coastFrom(
            segmentId,
            onset,
            metres(m),
            speed,
          );
          if (latched !== false) continue;
          free++;
          if (codes.includes("RED_LIGHT") || codes.includes("YELLOW_LIGHT"))
            fined.push(`${speed / 1000} km/h at ${m} m: ${codes.join(" ")}`);
        }
      expect(free).toBeGreaterThan(100);
      expect(fined).toEqual([]);
    },
  );

  it.each(approaches)(
    "can still be stopped for after 45 ticks of coasting, wherever it says so on segment $segmentId",
    ({ segmentId, onset }) => {
      const road = segmentOf(quiet, segmentId);
      const top = limitAt(road, road.length) + SPEEDING_MARGIN;
      const fined: string[] = [];
      let held = 0;
      for (let speed = kmh(10); speed <= top; speed += kmh(0.5))
        for (let m = 1; m <= 55 && metres(m) <= road.length; m += 0.5) {
          const { latched, codes } = coastFrom(
            segmentId,
            onset,
            metres(m),
            speed,
            YELLOW_REACTION_TICKS,
          );
          if (latched !== true) continue;
          held++;
          if (codes.length > 0)
            fined.push(`${speed / 1000} km/h at ${m} m: ${codes.join(" ")}`);
        }
      expect(held).toBeGreaterThan(100);
      expect(fined).toEqual([]);
    },
  );
});

describe("a driver by the rules who turns left where the yellow says too close to stop", () => {
  const AVENUE = quiet.guide[1] ?? -1;
  const road = segmentOf(quiet, AVENUE);
  const junction = quiet.junctions[road.to];
  const phase = junction?.lights?.phases.find((p) => p.segmentId === AVENUE);
  const onset = (junction?.lights?.offset ?? 0) + (phase?.green ?? 0);
  const habits = { ...LAWFUL, overKmh: 4 };

  function turned(speed: number, away: number) {
    const base = initialState(quiet);
    let state: RunState = {
      ...base,
      tick: onset + (phase?.offset ?? 0),
      car: {
        ...base.car,
        speed,
        signal: "left",
        signalTicks: seconds(2),
        place: {
          kind: "segment",
          id: AVENUE,
          lane: 0,
          pos: road.length - away,
        },
      },
    };
    let latched: boolean | null = null;
    let stood = false;
    for (let n = 0; n < seconds(25); n++) {
      state = step(quiet, state, pilot(quiet, state, habits));
      if (n === 0) latched = state.car.couldStopOnYellow;
      const { place } = state.car;
      stood ||=
        place.kind === "segment" &&
        place.id === AVENUE &&
        state.car.speed === 0;
      if (place.kind === "segment" && place.id !== AVENUE) break;
    }
    return { latched, stood, codes: codesOf(state), place: state.car.place };
  }

  it("never crosses the line on red, from 56 to 64 km/h and 45 to 52 m", () => {
    const fined: string[] = [];
    let cells = 0;
    let stops = 0;
    for (let speed = 56; speed <= 64; speed += 1)
      for (let m = 45; m <= 52; m += 0.5) {
        const { latched, stood, codes, place } = turned(kmh(speed), metres(m));
        if (latched !== false) continue;
        cells++;
        if (stood) stops++;
        if (codes.length > 0 || place.kind !== "segment" || place.id === AVENUE)
          fined.push(`${speed} km/h at ${m} m: ${codes.join(" ")}`);
      }
    expect(cells).toBeGreaterThanOrEqual(22);
    expect(stops).toBeGreaterThan(0);
    expect(fined).toEqual([]);
  }, 30_000);
});
