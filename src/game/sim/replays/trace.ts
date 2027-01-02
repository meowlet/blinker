import type { Replay } from "../commands";
import type { Level } from "../level";
import { runReplay } from "../replay";
import type { RunState } from "../run-state";
import { scoreRun, type RunResult } from "../score";

export type Outcome = { end: RunState; trace: number; score: RunResult };

export const TRACE_START = 0x811c9dc5;
const TRACE_PRIME = 0x01000193;

export function fold(hash: number, text: string): number {
  let next = hash;
  for (let index = 0; index < text.length; index++)
    next = Math.imul(next ^ text.charCodeAt(index), TRACE_PRIME);
  return next >>> 0;
}

export function traceReplay(
  level: Level,
  replay: Replay,
): { end: RunState; trace: number } {
  let trace = TRACE_START;
  const end = runReplay(level, replay, (state) => {
    trace = fold(trace, JSON.stringify(state));
  });
  return { end, trace };
}

export function replayOutcome(level: Level, replay: Replay): Outcome {
  const { end, trace } = traceReplay(level, replay);
  return { end, trace, score: scoreRun(level, end) };
}

export function outcomeOf(level: Level, replay: Replay): string {
  return JSON.stringify(replayOutcome(level, replay));
}
