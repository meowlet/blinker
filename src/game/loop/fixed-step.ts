export const STEP_MS = 1000 / 60;
const MAX_STEPS_PER_FRAME = 5;

export type FixedStep = {
  advance(frameMs: number, step: (stepMs: number) => void): number;
};

export function createFixedStep(stepMs: number = STEP_MS): FixedStep {
  let accumulatorMs = 0;

  return {
    advance(frameMs, step) {
      accumulatorMs = Math.min(
        accumulatorMs + frameMs,
        stepMs * MAX_STEPS_PER_FRAME,
      );
      while (accumulatorMs >= stepMs) {
        step(stepMs);
        accumulatorMs -= stepMs;
      }
      return accumulatorMs / stepMs;
    },
  };
}
