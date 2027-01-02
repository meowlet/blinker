import type { SoundStatus } from "./cues";
import type { FakeAudio, FakeContext, FakeNode } from "./testing-audio";
import { createWebAudioOutput } from "./web-audio-output";

export function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function openOutput(audio: FakeAudio) {
  const statuses: SoundStatus[] = [];
  const output = createWebAudioOutput((status) => statuses.push(status));
  audio.press();
  await settled();
  const context = audio.contexts[0];
  if (!context) throw new Error("no context");
  return { output, statuses, context };
}

export function levelOf(context: FakeContext, source: FakeNode): FakeNode {
  const next = context.nodes.find((node) => node === source.into[0]);
  if (!next) throw new Error("the source goes nowhere");
  return next.kind === "gain" ? next : levelOf(context, next);
}

export function reach(context: FakeContext, from: FakeNode): number {
  const next = context.nodes.find((node) => node === from.into[0]);
  const own = from.kind === "gain" ? from.gain.value : 1;
  return next ? own * reach(context, next) : own;
}
