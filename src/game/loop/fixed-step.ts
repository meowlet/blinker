const MAX_STEPS_PER_FRAME = 5;

export type FixedStep = {
  advance(frameMs: number, step: () => void): number;
};

export function createFixedStep(stepsPerSecond: number): FixedStep {
  const stepMs = 1000 / stepsPerSecond;
  let accumulatorMs = 0;

  return {
    advance(frameMs, step) {
      accumulatorMs = Math.min(
        accumulatorMs + frameMs,
        stepMs * MAX_STEPS_PER_FRAME,
      );
      while (accumulatorMs >= stepMs) {
        step();
        accumulatorMs -= stepMs;
      }
      return accumulatorMs / stepMs;
    },
  };
}
