export const BLINK_INTERVAL_MS = 500;

export type SimState = {
  readonly elapsedMs: number;
  readonly lit: boolean;
  readonly blinks: number;
};

export const INITIAL_STATE: SimState = { elapsedMs: 0, lit: true, blinks: 0 };

export function step(state: SimState, stepMs: number): SimState {
  const elapsedMs = state.elapsedMs + stepMs;
  const blinks = Math.floor(elapsedMs / BLINK_INTERVAL_MS);
  return { elapsedMs, lit: blinks % 2 === 0, blinks };
}
