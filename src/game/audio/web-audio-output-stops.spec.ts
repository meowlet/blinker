import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { fakeAudio, type FakeAudio } from "./testing-audio";
import { levelOf, openOutput } from "./testing-output";
import { leadOf } from "./voice";
import { MAX_VOICES } from "./web-audio-output";

let audio: FakeAudio;

beforeEach(() => {
  audio = fakeAudio();
});

afterEach(() => {
  audio.restore();
});

describe("a cue of the web audio output that is stopped", () => {
  it("fades one lead ahead and ends 20 ms later", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    output.play({ id: "fineLarge", delayMs: 0 });
    const source = audio.sources()[2];
    if (!source) throw new Error("no cue");
    expect(source.stopAt).toBeNull();
    context.currentTime = 0.104;
    const from = 0.104 + lead;
    output.stopAll();

    expect(levelOf(context, source).gain.events).toEqual([
      { kind: "target", at: from, value: 0, constant: 0.003 },
    ]);
    expect(source.stopAt).toBeCloseTo(from + 0.02, 12);
  });

  it("is cancelled, not faded, when it has not started by then", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    output.play({ id: "fineSmall", delayMs: 1000 * lead + 150 });
    output.play({ id: "fineSmall", delayMs: 1000 * lead + 50 });
    const [late, onTime] = audio.sources().slice(2);
    if (!late || !onTime) throw new Error("no cue");
    context.currentTime = 0.1;
    output.stopAll();
    expect(levelOf(context, late).gain.events).toEqual([]);
    expect(late.stopAt).toBe(0.1 + lead);
    expect(levelOf(context, onTime).gain.events.length).toBe(1);
    expect(onTime.stopAt).toBeCloseTo(0.1 + lead + 0.02, 12);
  });

  it("is faded, not cut, when a ninth cue takes its place", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    for (let n = 0; n < MAX_VOICES; n++)
      output.play({ id: "uiPause", delayMs: 0 });
    context.currentTime = 0.03;
    output.play({ id: "uiResume", delayMs: 0 });
    const cues = audio.sources().slice(2);
    expect(cues.map(({ stopAt }) => stopAt)).toEqual([
      expect.closeTo(0.03 + lead + 0.02, 12),
      ...Array.from({ length: MAX_VOICES }, () => null),
    ]);
    expect(
      cues.map((source) => levelOf(context, source).gain.events.length),
    ).toEqual([1, ...Array.from({ length: MAX_VOICES }, () => 0)]);
  });

  it("is cut at once by destroy, also while it fades", async () => {
    const { output } = await openOutput(audio);
    output.play({ id: "fineLarge", delayMs: 0 });
    output.stopAll();
    output.play({ id: "uiPause", delayMs: 0 });
    const cues = audio.sources().slice(2);
    expect(cues.map(({ stopAt }) => stopAt === null)).toEqual([false, true]);
    expect(cues.map(({ stopped }) => stopped)).toEqual([true, false]);
    output.destroy();
    expect(audio.sources().map(({ stopAt }) => stopAt)).toEqual(
      audio.sources().map(() => null),
    );
    expect(audio.sources().map(({ stopped }) => stopped)).toEqual(
      audio.sources().map(() => true),
    );
  });

  it("is no longer cut by destroy once it has ended", async () => {
    const { output } = await openOutput(audio);
    output.play({ id: "uiPause", delayMs: 0 });
    output.play({ id: "uiResume", delayMs: 0 });
    output.stopAll();
    const [faded, ended] = audio.sources().slice(2);
    ended?.end();
    output.destroy();
    expect([faded?.stopAt, ended?.stopAt === null]).toEqual([null, false]);
  });
});
