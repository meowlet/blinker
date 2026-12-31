export const TICKS_PER_SECOND = 60;
export const BLINK_INTERVAL_TICKS = 30;

export type SimState = {
  readonly tick: number;
  readonly lit: boolean;
  readonly blinks: number;
};

export const INITIAL_STATE: SimState = { tick: 0, lit: true, blinks: 0 };

export function step(state: SimState): SimState {
  const tick = state.tick + 1;
  const blinks = Math.floor(tick / BLINK_INTERVAL_TICKS);
  return { tick, lit: blinks % 2 === 0, blinks };
}
