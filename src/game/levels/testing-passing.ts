import { LANES_CLEAR, laneWarning } from "@/game/lane-clear";
import type { Level } from "@/game/sim/level";
import type { RunState } from "@/game/sim/run-state";
import { passOf } from "@/game/sim/testing-pass";
import { PASSING, pilot } from "@/game/sim/testing-pilot";
import { fly, lanesToTake, type Flight } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { legOf, type Leg } from "./testing-density";
import { look } from "./testing-meetings";

export type Forced = { tick: number; leg: Leg; kind: "gap" | "yield" };
export type LaneMove = { tick: number; leg: Leg; side: "left" | "right" };
export type PassingRun = {
  flight: Flight;
  forced: Forced[];
  moves: LaneMove[];
  movesWarned: LaneMove[];
  passedOn: Leg[];
};

const BOXED_FOR = seconds(1);
const APART = seconds(2);
const STOPS = ["red", "yellow"];

type Seen = { forced: Forced | null; out: Leg | null };

function seen(level: Level, state: RunState): Seen {
  const { place } = state.car;
  if (place.kind !== "segment") return { forced: null, out: null };
  const { tick } = state;
  const leg = legOf(level, place.id);
  const lanes = lanesToTake(level, place.id);
  const pass = passOf(level, state, place, lanes);
  const out = pass.lane === place.lane && !lanes.includes(place.lane);
  const now = look(level, state);
  const gives =
    now !== null && now.givesTo.length > 0 && !STOPS.includes(now.light ?? "");
  const boxed = pass.held && pass.boxedIn;
  const kind = gives ? "yield" : boxed ? "gap" : null;
  return { forced: kind && { tick, leg, kind }, out: out ? leg : null };
}

export function passingRun(level: Level): PassingRun {
  const forced: Forced[] = [];
  const moves: LaneMove[] = [];
  const movesWarned: LaneMove[] = [];
  const passedOn = new Set<Leg>();
  let warning = LANES_CLEAR;
  let changing = false;
  let open: Forced | null = null;
  let last = -APART;
  const close = (tick: number) => {
    if (!open) return;
    const long = open.kind === "yield" || tick - open.tick >= BOXED_FOR;
    if (long && open.tick - last >= APART) forced.push(open);
    if (long) last = tick;
    open = null;
  };
  const flight = fly(level, (state) => {
    const { place, laneChange } = state.car;
    const { forced: now, out } = seen(level, state);
    if (!now || now.kind !== open?.kind || now.leg !== open.leg)
      close(state.tick);
    open ??= now;
    if (out) passedOn.add(out);
    if (place.kind === "segment" && laneChange && !changing) {
      const side = laneChange.to < place.lane ? "left" : "right";
      const leg = legOf(level, place.id);
      const move: LaneMove = { tick: state.tick, leg, side };
      moves.push(move);
      if (warning[side]) movesWarned.push(move);
    }
    changing = laneChange !== null;
    warning = laneWarning(level, state, warning);
    return pilot(level, state, PASSING);
  });
  close(flight.end.tick);
  return { flight, forced, moves, movesWarned, passedOn: [...passedOn] };
}
