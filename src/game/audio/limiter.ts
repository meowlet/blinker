export const LIMITER = {
  threshold: -6,
  knee: 0,
  ratio: 20,
  attack: 0.003,
  release: 0.25,
} as const;

const MAKEUP_EXPONENT = 0.6;

export function limiterTrim(): number {
  const { threshold, ratio } = LIMITER;
  const fullScaleDb = threshold - threshold / ratio;
  return Math.pow(10, (MAKEUP_EXPONENT * fullScaleDb) / 20);
}

export function limiterInto(
  context: BaseAudioContext,
  to: AudioNode,
): AudioNode {
  const trim = context.createGain();
  trim.gain.value = limiterTrim();
  trim.connect(to);
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = LIMITER.threshold;
  limiter.knee.value = LIMITER.knee;
  limiter.ratio.value = LIMITER.ratio;
  limiter.attack.value = LIMITER.attack;
  limiter.release.value = LIMITER.release;
  limiter.connect(trim);
  return limiter;
}
