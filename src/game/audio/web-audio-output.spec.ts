import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { SoundStatus } from "./cues";
import { limiterTrim } from "./limiter";
import { fakeAudio, type FakeAudio } from "./testing-audio";
import { createWebAudioOutput, MAX_VOICES } from "./web-audio-output";

let audio: FakeAudio;

function rig() {
  const statuses: SoundStatus[] = [];
  const output = createWebAudioOutput((status) => statuses.push(status));
  return { output, statuses };
}

function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function everyCall(output: ReturnType<typeof rig>["output"]): void {
  output.play({ id: "fineLarge", delayMs: 0 });
  output.play({ id: "uiPause", delayMs: 50 });
  output.setBeds({ road: 1, brake: 1 });
  output.duck(600);
  output.setWorldHeld(true);
  output.setMuted(true);
  output.stopAll();
  output.level();
}

beforeEach(() => {
  audio = fakeAudio();
});

afterEach(() => {
  audio.restore();
});

describe("the web audio output", () => {
  it("makes no context until a key is pressed, then plays into one", async () => {
    const { output, statuses } = rig();
    output.play({ id: "fineLarge", delayMs: 0 });
    expect(audio.contexts).toEqual([]);
    audio.press();
    audio.press();
    await settled();
    expect(statuses).toEqual(["on"]);
    expect(audio.contexts.length).toBe(1);
    expect(audio.sources().length).toBe(2);
    output.play({ id: "fineLarge", delayMs: 0 });
    expect(audio.sources().length).toBe(5);
    expect(audio.sources().every(({ started }) => started)).toBe(true);
  });

  it("keeps at most eight cues sounding and stops the oldest first", async () => {
    const { output } = rig();
    audio.press();
    await settled();
    const cues = () => audio.sources().slice(2);
    for (let n = 0; n < 20; n++) output.play({ id: "fineLarge", delayMs: 0 });
    expect(MAX_VOICES).toBe(8);
    expect(cues().map(({ stopped }) => stopped)).toEqual([
      ...Array.from({ length: 36 }, () => true),
      ...Array.from({ length: 24 }, () => false),
    ]);
    expect(audio.sources()[0]?.stopped).toBe(false);
  });

  it("a cue that ended frees its place", async () => {
    const { output } = rig();
    audio.press();
    await settled();
    const cues = () => audio.sources().slice(2);
    for (let n = 0; n < MAX_VOICES; n++)
      output.play({ id: "fineLarge", delayMs: 0 });
    for (const source of cues().slice(0, 12)) source.end();
    for (let n = 0; n < 4; n++) output.play({ id: "uiPause", delayMs: 0 });
    expect(cues().filter(({ stopped }) => stopped)).toEqual([]);
    output.play({ id: "uiPause", delayMs: 0 });
    expect(
      cues()
        .map(({ stopped }) => stopped)
        .indexOf(true),
    ).toBe(12);
    expect(cues().filter(({ stopped }) => stopped).length).toBe(3);
    output.stopAll();
    expect(
      cues()
        .map(({ stopped }) => stopped)
        .lastIndexOf(false),
    ).toBe(11);
  });

  it("the last stage is a hard-knee limiter trimmed back to unity", async () => {
    rig();
    audio.press();
    await settled();
    const nodes = audio.contexts[0]?.nodes ?? [];
    const limiter = nodes.find(({ kind }) => kind === "compressor");
    expect([
      limiter?.threshold.value,
      limiter?.knee.value,
      limiter?.ratio.value,
      limiter?.attack.value,
      limiter?.release.value,
    ]).toEqual([-6, 0, 20, 0.003, 0.25]);
    expect(nodes[0]?.gain.value).toBeCloseTo(limiterTrim(), 12);
    expect(20 * Math.log10(limiterTrim())).toBeCloseTo(-3.42, 2);
  });

  it("a cue that throws reports failed once, stops every source and closes the context", async () => {
    const { output, statuses } = rig();
    audio.press();
    await settled();
    output.setBeds({ road: 1, brake: 0.5 });
    output.play({ id: "fineLarge", delayMs: 0 });
    audio.faults.oscillator = true;
    output.play({ id: "fineSmall", delayMs: 0 });
    output.play({ id: "fineSmall", delayMs: 0 });
    expect(statuses).toEqual(["on", "failed"]);
    expect(audio.sources().length).toBe(5);
    expect(audio.sources().map(({ stopped }) => stopped)).toEqual(
      audio.sources().map(() => true),
    );
    expect(audio.contexts.map(({ closes }) => closes)).toEqual([1]);
    expect(audio.listeners()).toBe(0);
  });

  it("after a failure every call does nothing and never throws", async () => {
    const { output, statuses } = rig();
    audio.press();
    await settled();
    audio.faults.oscillator = true;
    output.play({ id: "fineSmall", delayMs: 0 });
    audio.faults.oscillator = false;
    audio.faults.everything = true;
    const nodes = audio.contexts[0]?.nodes.length;
    expect(() => everyCall(output)).not.toThrow();
    audio.press();
    await settled();
    expect(output.level()).toBe(0);
    expect(audio.contexts.length).toBe(1);
    expect(audio.contexts[0]?.nodes.length).toBe(nodes);
    expect(() => output.destroy()).not.toThrow();
    expect(audio.contexts.map(({ closes }) => closes)).toEqual([1]);
    expect(statuses).toEqual(["on", "failed"]);
  });

  it("a context that cannot be built fails without a sound", async () => {
    const { output, statuses } = rig();
    audio.faults.everything = true;
    audio.press();
    await settled();
    expect(statuses).toEqual(["failed"]);
    expect(audio.contexts.map(({ closes }) => closes)).toEqual([1]);
    expect(audio.listeners()).toBe(0);
    expect(() => everyCall(output)).not.toThrow();
  });

  it("destroy stops the beds, closes the context and drops the listeners", async () => {
    const { output, statuses } = rig();
    audio.press();
    await settled();
    output.destroy();
    output.destroy();
    expect(audio.sources().map(({ stopped }) => stopped)).toEqual([true, true]);
    expect(audio.contexts.map(({ closes }) => closes)).toEqual([1]);
    expect(audio.listeners()).toBe(0);
    expect(() => everyCall(output)).not.toThrow();
    expect(statuses).toEqual(["on"]);
  });
});
