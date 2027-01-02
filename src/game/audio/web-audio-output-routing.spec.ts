import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CUE_IDS, type CueId } from "./cues";
import { fakeAudio, type FakeAudio } from "./testing-audio";
import { limiterTrim } from "./limiter";
import { openOutput, reach } from "./testing-output";
import { CUE_GAIN, MASTER_GAIN, UI_GAIN } from "./web-audio-output";

let audio: FakeAudio;

beforeEach(() => {
  audio = fakeAudio();
});

afterEach(() => {
  audio.restore();
});

describe("where a cue of the web audio output goes", () => {
  it("nowhere while the context is not running, so nothing piles up behind a hidden tab", async () => {
    const { output, context } = await openOutput(audio);
    context.state = "suspended";
    for (let n = 0; n < 5; n++) output.play({ id: "fineSmall", delayMs: 0 });
    expect(audio.sources().length).toBe(2);
    context.state = "running";
    output.play({ id: "fineSmall", delayMs: 0 });
    expect(audio.sources().length).toBe(3);
  });

  it("past the world bus when it is a ui cue, so it is heard while the world is held", async () => {
    const { output, context } = await openOutput(audio);
    const heard = (id: CueId) => {
      const had = audio.sources().length;
      output.play({ id, delayMs: 0 });
      return audio
        .sources()
        .slice(had)
        .map((source) => reach(context, source) > 0);
    };
    expect(heard("uiPause")).toEqual([true]);
    expect(heard("fineSmall")).toEqual([true]);
    output.setWorldHeld(true);
    expect(heard("fineSmall")).toEqual([false]);
    for (const id of CUE_IDS)
      expect([id, heard(id).every(Boolean)]).toEqual([id, id.startsWith("ui")]);
    output.setMuted(true);
    expect(heard("uiPause")).toEqual([]);
  });

  it("through its bus gain: world cues raised by CUE_GAIN, ui cues by the smaller UI_GAIN", async () => {
    const { output, context } = await openOutput(audio);
    const level = (id: CueId) => {
      output.play({ id, delayMs: 0 });
      const source = audio.sources().at(-1);
      if (!source) throw new Error("no cue");
      return reach(context, source);
    };
    const unity = MASTER_GAIN * limiterTrim();
    expect([CUE_GAIN, UI_GAIN]).toEqual([2.5, 1.75]);
    expect(level("fineLarge")).toBeCloseTo(CUE_GAIN * unity, 12);
    expect(level("signalTick")).toBeCloseTo(CUE_GAIN * unity, 12);
    expect(level("uiPause")).toBeCloseTo(UI_GAIN * unity, 12);
  });
});
