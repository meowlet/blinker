import type { SoundStatus } from "./cues";
import type { FakeAudio } from "./testing-audio";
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
