import type { InputEvent } from "./commands";
import { segmentOf, type Level, type Segment } from "./level";
import { initialState, type RunState } from "./run-state";
import { step, TIMEOUT_PARS } from "./step";
import type { Habits } from "./testing-gate";
import { metres } from "./units";

export function nextOnGuide(level: Level, segmentId: number): number | null {
  const at = level.guide.indexOf(segmentId);
  return at === -1 ? null : (level.guide[at + 1] ?? null);
}

function turnsTo(level: Level, segmentId: number, next: number) {
  const road = segmentOf(level, segmentId);
  return (level.junctions[road.to]?.connectors ?? []).filter(
    (connector) =>
      connector.from === segmentId &&
      connector.to === next &&
      connector.legal &&
      road.laneEnds.every((end) => end.lane !== connector.fromLane),
  );
}

export function lanesOfTurn(level: Level, segmentId: number): number[] {
  const road = segmentOf(level, segmentId);
  const next = nextOnGuide(level, segmentId);
  if (next === null) return Array.from({ length: road.lanes }, (_, n) => n);
  return turnsTo(level, segmentId, next).map((connector) => connector.fromLane);
}

export function solidBefore(road: Segment, lane: number, turn: number): number {
  const crossed = road.solid.filter(
    (line) =>
      line.boundary > Math.min(lane, turn) &&
      line.boundary <= Math.max(lane, turn),
  );
  return Math.min(road.length, ...crossed.map((line) => line.from));
}

export function lanesToTake(level: Level, segmentId: number): number[] {
  const road = segmentOf(level, segmentId);
  const next = nextOnGuide(level, segmentId);
  if (next === null) return lanesOfTurn(level, segmentId);
  const onward = lanesToTake(level, next);
  const legal = turnsTo(level, segmentId, next);
  const leading = legal.filter((connector) =>
    onward.includes(connector.toLane),
  );
  return (leading.length > 0 && !road.ring ? leading : legal).map(
    (connector) => connector.fromLane,
  );
}

export function lanesFor(
  level: Level,
  segmentId: number,
  pos: number,
  habits: Pick<Habits, "keepsLeftUntilM">,
): number[] {
  const road = segmentOf(level, segmentId);
  const staysFor = habits.keepsLeftUntilM;
  const turn = lanesOfTurn(level, segmentId);
  if (staysFor === undefined || road.ring || road.lanes < 2 || turn.length < 1)
    return lanesToTake(level, segmentId);
  if (turn.includes(0)) return [0];
  const line = solidBefore(road, 0, Math.min(...turn));
  return pos < line - metres(staysFor) ? [0] : lanesToTake(level, segmentId);
}

export type Flight = { end: RunState; events: InputEvent[]; log: string[] };

export function fly(
  level: Level,
  decide: (state: RunState) => InputEvent[],
): Flight {
  const events: InputEvent[] = [];
  const log: string[] = [];
  const cap = level.parTicks * TIMEOUT_PARS + 1;
  let state = initialState(level);
  while (state.status === "running") {
    if (state.tick > cap) throw new Error(`still running after ${cap} ticks`);
    const now = decide(state);
    const next = step(level, state, now);
    events.push(...now);
    for (const { code } of next.penalties.slice(state.penalties.length)) {
      const { place } = state.car;
      const where =
        place.kind === "segment"
          ? `segment ${place.id} lane ${place.lane}`
          : `junction ${place.junctionId} connector ${place.id}`;
      log.push(`${state.tick} ${code} on ${where} at ${place.pos}`);
    }
    state = next;
  }
  return { end: state, events, log };
}
