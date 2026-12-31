import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { ReplayError, encodeReplay, readReplay, runReplay } from "./replay";
import { toEvents } from "./testing";

const level = {
  ...buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 })),
  parTicks: 300,
};
const replay = encodeReplay(
  level.id,
  toEvents([
    [0, "throttle", "press"],
    [400, "throttle", "release"],
  ]),
);

function parsed(change: Record<string, unknown> = {}): unknown {
  const value: unknown = JSON.parse(JSON.stringify({ ...replay, ...change }));
  return value;
}

describe("readReplay", () => {
  it("gives back a replay that went through JSON", () => {
    const read = readReplay(parsed());
    expect(read).toEqual(replay);
    expect(runReplay(level, read)).toEqual(runReplay(level, replay));
  });

  it("keeps only the fields of a replay", () => {
    expect(readReplay(parsed({ score: 1 }))).toEqual(replay);
  });

  it.each([
    ["nothing", null],
    ["a number", 7],
    ["a string", JSON.stringify(replay)],
    ["a list", [replay]],
    ["an empty object", {}],
  ])("rejects %s", (_, value) => {
    expect(() => readReplay(value)).toThrow(ReplayError);
  });

  it.each(["levelId", "simVersion", "seed", "events"])(
    "rejects a replay without %s",
    (field) => {
      const rest: Record<string, unknown> = { ...replay };
      delete rest[field];
      expect(() => readReplay(rest)).toThrow(ReplayError);
    },
  );

  it.each([
    ["a level id that is not text", { levelId: 3 }],
    ["a version that is not an integer", { simVersion: 1.5 }],
    ["a version that is text", { simVersion: "1" }],
    ["a seed that is not an integer", { seed: 0.1 }],
    ["events that are not a list", { events: { length: 0 } }],
    ["an event that is not a list", { events: [7] }],
    ["an event of two values", { events: [[0, 0]] }],
    ["an event of four values", { events: [[0, 0, 1, 1]] }],
    ["a tick that is not an integer", { events: [[0.5, 0, 1]] }],
    ["a tick that is text", { events: [["0", 0, 1]] }],
    ["a command that is not an integer", { events: [[0, 0.5, 1]] }],
    ["a kind other than 0 or 1", { events: [[0, 0, 2]] }],
    ["a kind that is true", { events: [[0, 0, true]] }],
  ])("rejects %s", (_, change) => {
    expect(() => readReplay(parsed(change))).toThrow(ReplayError);
  });

  it("takes as many events as the cap allows and no more", () => {
    const rows = replay.events.length;
    expect(readReplay(parsed(), rows)).toEqual(replay);
    expect(() => readReplay(parsed(), rows - 1)).toThrow(
      "more events than allowed",
    );
  });

  it("refuses 1.5 million rows over the cap without reading one of them", () => {
    let read = 0;
    const rows = Array.from({ length: 1_500_000 }, () => [0, 0, 1]);
    const events = new Proxy(rows, {
      get(target, key, receiver) {
        if (typeof key === "string" && /^\d+$/.test(key)) read++;
        const value: unknown = Reflect.get(target, key, receiver);
        return value;
      },
    });
    expect(() => readReplay({ ...replay, events }, 1_000_000)).toThrow(
      ReplayError,
    );
    expect(read).toBe(0);
  });

  it("leaves the order of ticks and the commands to runReplay", () => {
    const read = readReplay(
      parsed({
        events: [
          [5, 0, 1],
          [4, 99, 0],
        ],
      }),
    );
    expect(read.events).toEqual([
      [5, 0, 1],
      [4, 99, 0],
    ]);
    expect(() => runReplay(level, read)).toThrow(ReplayError);
  });
});
