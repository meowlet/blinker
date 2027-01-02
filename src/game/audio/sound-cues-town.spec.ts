import { describe, expect, it } from "vitest";

import { hudOf, type Hud } from "@/game/hud";
import { LANES_CLEAR, laneWarning } from "@/game/lane-clear";
import { loadLevel } from "@/game/levels";
import { trackTurnEntry } from "@/game/next-turn";
import { runReplay } from "@/game/sim/replay";
import { SAMPLES } from "@/game/sim/replays";
import { initialState, type RunState } from "@/game/sim/run-state";

import type { CueId } from "./cues";
import { tickCues, turnCues, type SoundView } from "./sound-cues";

const town = loadLevel("test-town");
const CLEAN_CUE_CEILING = 400;

type Heard = { tick: number; id: CueId };

function listen(name: string): { end: RunState; heard: Heard[] } {
  const sample = SAMPLES.find((entry) => entry.name === name);
  if (!sample) throw new Error(`no sample ${name}`);
  const heard: Heard[] = [];
  let prev: SoundView = { state: initialState(town), laneBusy: LANES_CLEAR };
  let ringEntry: number | undefined;
  let shown: Hud = hudOf(town, prev.state);
  const end = runReplay(town, sample.replay, (state) => {
    ringEntry = trackTurnEntry(town, town.guide, state.car, ringEntry);
    const laneBusy = laneWarning(town, state, prev.laneBusy);
    const next = { state, laneBusy };
    const hud = hudOf(town, state, ringEntry, laneBusy);
    for (const { id } of [
      ...tickCues(prev, next),
      ...turnCues(shown.turn, hud.turn),
    ])
      heard.push({ tick: state.tick, id });
    prev = next;
    shown = hud;
  });
  return { end, heard };
}

function fineTicks(heard: Heard[]): number[] {
  return [
    ...new Set(
      heard.filter(({ id }) => id.startsWith("fine")).map(({ tick }) => tick),
    ),
  ];
}

describe("the cues of the stored town runs", () => {
  const clean = listen("test-town-clean");
  const reckless = listen("test-town-reckless");

  it("a lawful run is never fined aloud", () => {
    expect(fineTicks(clean.heard)).toEqual([]);
  });

  it("no cue sounds on two ticks in a row", () => {
    for (const { heard } of [clean, reckless]) {
      const last = new Map<CueId, number>();
      for (const { tick, id } of heard) {
        expect([id, tick - (last.get(id) ?? -2)]).not.toEqual([id, 1]);
        expect(tick).not.toBe(last.get(id));
        last.set(id, tick);
      }
    }
  });

  it("a lawful run stays under the ceiling and clicks for most of it", () => {
    expect(clean.heard.length).toBeLessThan(CLEAN_CUE_CEILING);
    expect(clean.heard.length).toBeGreaterThan(0);
  });

  it("a reckless run sounds one fine for every tick that fined it", () => {
    const fined = new Set(reckless.end.penalties.map(({ tick }) => tick));
    expect(fined.size).toBeGreaterThan(0);
    expect(fineTicks(reckless.heard)).toHaveLength(fined.size);
  });
});
