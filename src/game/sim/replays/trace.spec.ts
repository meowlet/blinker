import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { encodeReplay, runReplay } from "../replay";
import type { RunState } from "../run-state";
import { scoreRun } from "../score";
import { toEvents } from "../testing";

import { TRACE_START, fold, outcomeOf, traceReplay } from "./trace";

const level = {
  ...buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 })),
  parTicks: 100,
};
const idle = encodeReplay(level.id, []);
const braked = encodeReplay(
  level.id,
  toEvents([
    [50, "brake", "press"],
    [60, "brake", "release"],
  ]),
);

describe("fold", () => {
  it("is 32-bit FNV-1a over the characters of a text", () => {
    expect(TRACE_START).toBe(0x811c9dc5);
    expect(fold(TRACE_START, "")).toBe(0x811c9dc5);
    expect(fold(TRACE_START, "a")).toBe(0xe40c292c);
    expect(fold(TRACE_START, "foobar")).toBe(0xbf9cf968);
  });

  it("carries on from an earlier hash", () => {
    expect(fold(fold(TRACE_START, "foo"), "bar")).toBe(0xbf9cf968);
  });
});

describe("runReplay with a watcher", () => {
  it("shows the state after every tick, the last one being the end", () => {
    const seen: RunState[] = [];
    const end = runReplay(level, idle, (state) => seen.push(state));
    expect(seen).toHaveLength(end.tick);
    expect(seen.map((state) => state.tick)).toEqual(
      seen.map((_, index) => index + 1),
    );
    expect(seen.at(-1)).toBe(end);
  });
});

describe("traceReplay", () => {
  it("ends where runReplay ends", () => {
    expect(traceReplay(level, braked).end).toEqual(runReplay(level, braked));
  });

  it("gives the same trace every time", () => {
    expect(traceReplay(level, braked).trace).toBe(
      traceReplay(level, braked).trace,
    );
  });

  it("tells apart two runs that differ only in the middle", () => {
    const plain = traceReplay(level, idle);
    const other = traceReplay(level, braked);
    expect(other.end).toEqual(plain.end);
    expect(other.trace).not.toBe(plain.trace);
  });

  it("is an unsigned 32-bit integer", () => {
    const { trace } = traceReplay(level, braked);
    expect(Number.isInteger(trace)).toBe(true);
    expect(trace).toBeGreaterThanOrEqual(0);
    expect(trace).toBeLessThan(4_294_967_296);
  });
});

describe("outcomeOf", () => {
  it("is the end, the trace and the score as one text", () => {
    const { end, trace } = traceReplay(level, braked);
    expect(outcomeOf(level, braked)).toBe(
      JSON.stringify({ end, trace, score: scoreRun(level, end) }),
    );
  });
});
