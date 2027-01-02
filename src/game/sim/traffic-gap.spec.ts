import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import { junctionOf, segmentOf } from "./level";
import { initialState, type Place, type RunState } from "./run-state";
import { drive, npcOf, withNpcs } from "./testing";
import { mustYield } from "./traffic";
import { ACCEL } from "./tuning";
import { kmh } from "./units";

const ring = buildLevel(roundabout());

describe("the gap a vehicle leaves", () => {
  const junction = junctionOf(ring, 0);
  const entry = junction.connectors[0];
  const speed = kmh(30);
  const onRing = (toLine: number): Place => ({
    kind: "segment",
    id: 11,
    lane: 0,
    pos: segmentOf(ring, 11).length - toLine,
  });

  it("is 120 ticks in the rule the player is held to", () => {
    if (!entry) throw new Error("no entry");
    const inside = [{ place: onRing(speed * 120), speed }];
    const outside = [{ place: onRing(speed * 120 + 1), speed }];
    expect(mustYield(ring, junction, entry, inside)).toBe(true);
    expect(mustYield(ring, junction, entry, outside)).toBe(false);
    expect(mustYield(ring, junction, entry, outside, -1, 300)).toBe(true);
  });

  it("looks back over the connector and the segment before", () => {
    if (!entry) throw new Error("no entry");
    const before: Place = { kind: "connector", junctionId: 3, id: 2, pos: 0 };
    const toLine =
      (junctionOf(ring, 3).connectors[2]?.length ?? 0) +
      segmentOf(ring, 11).length;
    const ticks = Math.ceil(toLine / speed);
    const others = [{ place: before, speed }];
    expect(mustYield(ring, junction, entry, others, -1, ticks)).toBe(true);
    expect(mustYield(ring, junction, entry, others, -1, ticks - 1)).toBe(false);
    const upstream: Place = {
      kind: "segment",
      id: 10,
      lane: 0,
      pos: segmentOf(ring, 10).length,
    };
    const further = [{ place: upstream, speed }];
    expect(mustYield(ring, junction, entry, further, -1, ticks)).toBe(true);
    expect(mustYield(ring, junction, entry, further, -1, ticks - 1)).toBe(
      false,
    );
  });

  const slow = kmh(15);

  function entering(carToLine: number): RunState {
    const from = initialState(ring);
    const car = { ...from.car, place: onRing(carToLine), speed: slow, exit: 0 };
    const { level, state } = withNpcs(ring, { ...from, car }, [
      {
        segmentId: 0,
        pos: segmentOf(ring, 0).length,
        kmh: 50,
        speedKmh: 0,
        lane: 1,
        exits: [0],
      },
    ]);
    return drive(level, [], 1, state);
  }

  it("is 300 ticks for a vehicle that pulls out itself", () => {
    const waits = entering(slow * 301);
    expect(npcOf(waits).speed).toBe(0);
    const goes = entering(slow * 301 + 1);
    expect(npcOf(goes).speed).toBe(ACCEL);
  });
});
