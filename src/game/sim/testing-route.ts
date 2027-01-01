import type { InputEvent } from "./commands";
import { segmentOf, type Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { step, TIMEOUT_PARS } from "./step";

export function nextOnGuide(level: Level, segmentId: number): number | null {
  const at = level.guide.indexOf(segmentId);
  return at === -1 ? null : (level.guide[at + 1] ?? null);
}

export function lanesToTake(level: Level, segmentId: number): number[] {
  const road = segmentOf(level, segmentId);
  const next = nextOnGuide(level, segmentId);
  const all = Array.from({ length: road.lanes }, (_, lane) => lane);
  if (next === null) return all;
  const onward = lanesToTake(level, next);
  const legal = (level.junctions[road.to]?.connectors ?? []).filter(
    (connector) =>
      connector.from === segmentId &&
      connector.to === next &&
      connector.legal &&
      road.laneEnds.every((end) => end.lane !== connector.fromLane),
  );
  const leading = legal.filter((connector) =>
    onward.includes(connector.toLane),
  );
  return (leading.length > 0 && !road.ring ? leading : legal).map(
    (connector) => connector.fromLane,
  );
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
