import { afterEach, describe, expect, it, vi } from "vitest";

import {
  onSoundPrefs,
  parseSoundPrefs,
  saveSoundMuted,
  SOUND_PREFS_KEY,
  soundMuted,
} from "./sound-prefs";

function storage(initial: Record<string, string> = {}) {
  const kept = new Map(Object.entries(initial));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("the stored sound preference", () => {
  it("is sound on when nothing usable is stored", () => {
    for (const raw of [
      null,
      "",
      "rubbish",
      "null",
      "[]",
      "true",
      '{"muted":true}',
      '{"v":2,"muted":true}',
      '{"v":"1","muted":true}',
      '{"v":1,"muted":"yes"}',
      '{"v":1}',
    ])
      expect([raw, parseSoundPrefs(raw)]).toEqual([raw, { muted: false }]);
  });

  it("reads the choice of version 1", () => {
    expect(parseSoundPrefs('{"v":1,"muted":true}')).toEqual({ muted: true });
    expect(parseSoundPrefs('{"v":1,"muted":false}')).toEqual({ muted: false });
    expect(parseSoundPrefs('{"v":1,"muted":true,"more":3}')).toEqual({
      muted: true,
    });
  });

  it("saves under a versioned key, tells its listeners and reads it back", async () => {
    const local = storage();
    vi.stubGlobal("window", { localStorage: local });
    const prefs = await import("./sound-prefs");
    const heard = vi.fn();
    const stop = prefs.onSoundPrefs(heard);
    expect(prefs.soundMuted()).toBe(false);
    prefs.saveSoundMuted(true);
    expect(local.kept.get("blinker:sound")).toBe('{"v":1,"muted":true}');
    expect(prefs.soundMuted()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    prefs.saveSoundMuted(false);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(local.kept.get(SOUND_PREFS_KEY)).toBe('{"v":1,"muted":false}');
  });

  it("starts from what an earlier visit stored", async () => {
    vi.stubGlobal("window", {
      localStorage: storage({ "blinker:sound": '{"v":1,"muted":true}' }),
    });
    const prefs = await import("./sound-prefs");
    expect(prefs.soundMuted()).toBe(true);
  });

  it("keeps the choice for the visit when storage is blocked, and never throws", async () => {
    vi.stubGlobal("window", {
      get localStorage(): never {
        throw new Error("storage is blocked");
      },
    });
    const prefs = await import("./sound-prefs");
    expect(prefs.soundMuted()).toBe(false);
    expect(() => prefs.saveSoundMuted(true)).not.toThrow();
    expect(prefs.soundMuted()).toBe(true);
  });

  it("is sound on where there is no window", () => {
    expect(soundMuted()).toBe(false);
    expect(() => saveSoundMuted(false)).not.toThrow();
    expect(onSoundPrefs(() => undefined)()).toBeUndefined();
  });
});
