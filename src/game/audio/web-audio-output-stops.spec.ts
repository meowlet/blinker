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
  it("fades from where its envelope is, one lead ahead, and ends 20 ms later", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    output.play({ id: "fineLarge", delayMs: 0 });
    const [first, second, third] = audio.sources().slice(2);
    if (!first || !second || !third) throw new Error("no cue");
    const had = levelOf(context, first).gain.events.length;
    context.currentTime = 0.104;
    const from = 0.104 + lead;
    output.stopAll();

    expect(levelOf(context, first).gain.events.slice(had)).toEqual([
      { kind: "cancel", at: from },
      { kind: "exponential", at: from, value: expect.closeTo(0.012649, 6) },
      { kind: "target", at: from, value: 0, constant: 0.003 },
    ]);
    expect(first.stopAt).toBeCloseTo(from + 0.02, 12);
    for (const unheard of [second, third]) {
      expect(levelOf(context, unheard).gain.events.slice(had)).toEqual([
        { kind: "cancel", at: from },
        { kind: "set", at: from, value: 0 },
      ]);
      expect(unheard.stopAt).toBe(from);
    }
  });

  it("fades from the height its attack has reached", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    output.play({ id: "uiPause", delayMs: 0 });
    const source = audio.sources()[2];
    if (!source) throw new Error("no cue");
    context.currentTime = 0.004;
    output.stopAll();
    expect(levelOf(context, source).gain.events.slice(3)).toEqual([
      { kind: "cancel", at: 0.004 + lead },
      { kind: "linear", at: 0.004 + lead, value: expect.closeTo(0.075, 9) },
      { kind: "target", at: 0.004 + lead, value: 0, constant: 0.003 },
    ]);
  });

  it("never ends later than it would have by itself", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    output.play({ id: "uiPause", delayMs: 0 });
    const source = audio.sources()[2];
    if (!source) throw new Error("no cue");
    const natural = source.stopAt;
    expect(natural).toBeCloseTo(lead + 0.09 + 0.01, 12);
    context.currentTime = 0.085;
    output.stopAll();
    expect(source.stopAt).toBe(natural);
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
      ...Array.from({ length: MAX_VOICES }, (_, n) =>
        expect.closeTo((n === 7 ? 0.03 : 0) + lead + 0.1, 12),
      ),
    ]);
    expect(
      cues.map((source) => levelOf(context, source).gain.events.length),
    ).toEqual([6, ...Array.from({ length: MAX_VOICES }, () => 3)]);
  });

  it("is cut at once by destroy, also while it fades", async () => {
    const { output } = await openOutput(audio);
    output.play({ id: "fineLarge", delayMs: 0 });
    output.stopAll();
    output.play({ id: "uiPause", delayMs: 0 });
    const cues = audio.sources().slice(2);
    expect(cues.map(({ stopAt }) => stopAt === null)).toEqual(
      cues.map(() => false),
    );
    output.destroy();
    expect(audio.sources().map(({ stopAt }) => stopAt)).toEqual(
      audio.sources().map(() => null),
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
