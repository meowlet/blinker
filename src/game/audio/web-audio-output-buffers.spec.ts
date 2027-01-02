import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CUE_IDS, type CueId, type SoundStatus } from "./cues";
import { RECIPES, recipeMs } from "./sound-recipes";
import { fakeAudio, type FakeAudio } from "./testing-audio";
import { createWebAudioOutput } from "./web-audio-output";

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

describe("the rendered cues of the web audio output", () => {
  it("a context that stays suspended is asked to resume once per key press, not per repeat of a held key", async () => {
    const { output, statuses } = rig();
    audio.faults.stuck = true;
    audio.press();
    for (let n = 0; n < 30; n++) audio.press(true);
    await settled();
    expect(audio.contexts.map(({ resumes }) => resumes)).toEqual([1]);
    audio.press();
    await settled();
    expect(audio.contexts.map(({ resumes }) => resumes)).toEqual([2]);
    expect(statuses).toEqual([]);
    output.play({ id: "signalTick", delayMs: 0 });
    expect(audio.sources().length).toBe(2);
    expect(() => output.destroy()).not.toThrow();
    expect(audio.contexts.map(({ closes }) => closes)).toEqual([1]);
  });

  it("renders every cue once after the key press, at the rate of the context", async () => {
    rig();
    expect(audio.renders).toEqual([]);
    audio.press();
    audio.press();
    await settled();
    expect(audio.renders.map(({ length }) => length)).toEqual(
      CUE_IDS.map((id) => Math.ceil(recipeMs(RECIPES[id]) / 10 + 1)),
    );
    expect(audio.renders.map(({ sampleRate }) => sampleRate)).toEqual(
      CUE_IDS.map(() => audio.contexts[0]?.sampleRate),
    );
    const large = audio.renders[CUE_IDS.indexOf("fineLarge")];
    expect(
      large?.nodes
        .filter(({ kind }) => kind === "oscillator")
        .map(({ startedAt }) => startedAt),
    ).toEqual([0, 0.2, 0.4]);
  });

  it("plays each cue from its own rendered buffer at its own pitch", async () => {
    const { output } = rig();
    audio.press();
    await settled();
    const played = (id: CueId) => {
      output.play({ id, delayMs: 0 });
      return audio.sources().at(-1);
    };
    for (const id of CUE_IDS) {
      const source = played(id);
      expect([id, source?.buffer]).toEqual([
        id,
        audio.renders[CUE_IDS.indexOf(id)]?.rendered,
      ]);
      expect([id, source?.playbackRate.value]).toEqual([id, 1]);
    }
  });

  it("a varied cue is played faster or slower by its detune", async () => {
    const plain = RECIPES.laneStart;
    const random = vi.spyOn(Math, "random");
    RECIPES.laneStart = { tones: plain.tones, detune: 0.04 };
    try {
      const { output } = rig();
      audio.press();
      await settled();
      const rates = [1, 0, 0.5].map((drawn) => {
        random.mockReturnValue(drawn);
        output.play({ id: "laneStart", delayMs: 0 });
        return audio.sources().at(-1)?.playbackRate.value;
      });
      expect(rates).toEqual([1.04, 0.96, 1]);
    } finally {
      RECIPES.laneStart = plain;
      random.mockRestore();
    }
  });

  it("says on only once the cues are rendered and drops a cue asked for before that", async () => {
    const { output, statuses } = rig();
    audio.press();
    output.play({ id: "signalTick", delayMs: 0 });
    output.play({ id: "fineLarge", delayMs: 200 });
    expect(statuses).toEqual([]);
    await settled();
    expect(statuses).toEqual(["on"]);
    expect(audio.sources().length).toBe(2);
    output.play({ id: "signalTick", delayMs: 0 });
    expect(audio.sources().length).toBe(3);
  });

  it.each(["render", "offline"] as const)(
    "cues that cannot be rendered (%s) report failed and release everything",
    async (fault) => {
      const { output, statuses } = rig();
      audio.faults[fault] = true;
      audio.press();
      await settled();
      expect(statuses).toEqual(["failed"]);
      expect(audio.contexts.map(({ closes }) => closes)).toEqual([1]);
      expect(audio.sources().map(({ stopped }) => stopped)).toEqual([
        true,
        true,
      ]);
      expect(audio.listeners()).toBe(0);
      expect(() => everyCall(output)).not.toThrow();
      expect(audio.sources().length).toBe(2);
    },
  );

  it("a rendering that ends after destroy is ignored", async () => {
    const { output, statuses } = rig();
    audio.press();
    output.destroy();
    await settled();
    expect(statuses).toEqual([]);
    output.play({ id: "signalTick", delayMs: 0 });
    expect(audio.sources().length).toBe(2);
    expect(audio.contexts.map(({ closes }) => closes)).toEqual([1]);
  });
});
