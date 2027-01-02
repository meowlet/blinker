import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { fakeAudio, type FakeAudio, type FakeContext } from "./testing-audio";
import { openOutput } from "./testing-output";
import { leadOf } from "./voice";
import { MASTER_GAIN } from "./web-audio-output";

let audio: FakeAudio;

function newEvents(context: FakeContext) {
  const gains = context.nodes.map(({ gain }) => gain);
  const had = gains.map(({ events }) => events.length);
  return () =>
    gains
      .map(({ events }, index) => events.slice(had[index]))
      .filter((events) => events.length > 0);
}

beforeEach(() => {
  audio = fakeAudio();
});

afterEach(() => {
  audio.restore();
});

describe("the gain changes of the web audio output", () => {
  it("schedules every mute, hold, duck and bed change one lead ahead or later", async () => {
    const { output, context } = await openOutput(audio);
    const params = context.nodes.flatMap(({ gain, frequency }) => [
      gain,
      frequency,
    ]);
    const had = params.map(({ times }) => times.length);
    const made = () =>
      params.flatMap(({ times }, index) => times.slice(had[index]));
    context.currentTime = 7;
    const calls = [
      () => output.setMuted(true),
      () => output.setWorldHeld(true),
      () => output.duck(600),
      () => output.setBeds({ road: 1, brake: 0.5 }),
    ];
    const counts = calls.map((call) => {
      const before = made().length;
      call();
      return made().length - before;
    });
    expect(counts).toEqual([2, 2, 3, 4]);
    const lead = leadOf(context.sampleRate);
    expect(Math.min(...made())).toBe(7 + lead);
    expect(Math.max(...made())).toBeCloseTo(7 + lead + 0.6, 12);
  });

  it("a mute toggled twice cancels what is pending and approaches each target from wherever the gain is", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    const events = newEvents(context);
    context.currentTime = 7;
    output.setMuted(true);
    context.currentTime = 7.02;
    output.setMuted(false);
    expect(events()).toEqual([
      [
        { kind: "cancel", at: 7 + lead },
        { kind: "target", at: 7 + lead, value: 0, constant: 0.0025 },
        { kind: "cancel", at: 7.02 + lead },
        {
          kind: "target",
          at: 7.02 + lead,
          value: MASTER_GAIN,
          constant: 0.0025,
        },
      ],
    ]);
  });

  it("plays no cue while muted, and a cue asked for right after unmuting starts when the master opens", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    const cues = () =>
      audio
        .sources()
        .slice(2)
        .map(({ startedAt }) => startedAt);
    context.currentTime = 7;
    output.setMuted(true);
    output.play({ id: "fineLarge", delayMs: 0 });
    output.play({ id: "uiPause", delayMs: 300 });
    expect(cues()).toEqual([]);
    context.currentTime = 9;
    output.setMuted(false);
    output.play({ id: "uiResume", delayMs: 0 });
    context.currentTime = 9.5;
    output.play({ id: "signalTick", delayMs: 0 });
    output.play({ id: "fineSmall", delayMs: 1000 * lead + 400 });
    context.currentTime = 9 + lead;
    output.play({ id: "signalTick", delayMs: 0 });
    expect(cues()).toEqual([9 + lead, 9 + lead, 9.5 + lead + 0.4, 0]);
  });

  it("a hold released early does the same on the world bus, five times slower", async () => {
    const { output, context } = await openOutput(audio);
    const lead = leadOf(context.sampleRate);
    const events = newEvents(context);
    context.currentTime = 3;
    output.setWorldHeld(true);
    context.currentTime = 3.03;
    output.setWorldHeld(false);
    expect(events()).toEqual([
      [
        { kind: "cancel", at: 3 + lead },
        { kind: "target", at: 3 + lead, value: 0, constant: 0.0125 },
        { kind: "cancel", at: 3.03 + lead },
        { kind: "target", at: 3.03 + lead, value: 1, constant: 0.0125 },
      ],
    ]);
  });
});
