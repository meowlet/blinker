import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { connectorsFrom } from "@/game/levels/build/testing";
import { straightRoad } from "@/game/levels/src/fixtures";
import type { Connector } from "@/game/sim/level";
import type { Side } from "@/game/sim/rules";
import type { Place, RunState } from "@/game/sim/run-state";
import {
  drive,
  startInLane,
  withNpcs,
  type ScriptEntry,
} from "@/game/sim/testing";
import { CAR_LENGTH } from "@/game/sim/tuning";
import { kmh, metres, seconds } from "@/game/sim/units";

import {
  brakingRoom,
  LANES_CLEAR,
  laneWarning,
  WARN_AHEAD_TICKS,
  WARN_ROOM,
} from "./lane-clear";
import { lengthOf, twoRoadsInLine } from "./testing-turns";

const SIDES = ["left", "right"] as const;
const LANES: Record<Side, { own: number; next: number }> = {
  left: { own: 1, next: 0 },
  right: { own: 0, next: 1 },
};

function runs(level: Parameters<typeof drive>[0], state: RunState, side: Side) {
  const change = side === "left" ? "laneLeft" : "laneRight";
  const script: ScriptEntry[] = [
    [0, change, "press"],
    [0, change, "release"],
  ];
  let now = state;
  for (let n = 0; n < seconds(8) && now.status === "running"; n++)
    now = drive(level, script, 1, now);
  return now;
}

describe.each(SIDES)(
  "a follower that has not reached the road yet, %s",
  (side) => {
    const town = twoRoadsInLine();
    const [one = -1, two = -1] = town.guide;
    const into = (lane: number): Connector => {
      const link = connectorsFrom(town, one).find(
        (c) => c.to === two && c.toLane === lane && c.fromLane === lane,
      );
      if (!link) throw new Error(`no way into lane ${lane}`);
      return link;
    };
    const { own, next } = LANES[side];
    const inJunction = (link: Connector, backM: number): Place => ({
      kind: "connector",
      id: link.id,
      junctionId: town.segments[one]?.to ?? -1,
      pos: link.length - metres(backM),
    });

    function scene(follower: Place, ownKmh = 25, car?: Place, otherKmh = 45) {
      const started = startInLane(town, { speed: kmh(ownKmh) });
      const state: RunState = {
        ...started,
        car: {
          ...started.car,
          place: car ?? {
            kind: "segment",
            id: two,
            lane: own,
            pos: metres(0.1),
          },
        },
      };
      return withNpcs(town, state, [
        { segmentId: two, lane: next, pos: 0, kmh: otherKmh, place: follower },
      ]);
    }

    it("is warned of in the junction behind, where changing lane is a crash", () => {
      expect(into(next).length).toBeGreaterThan(metres(5));
      const back = Math.min(19, into(next).length / metres(1) - 0.5);
      const { level, state } = scene(inJunction(into(next), back));
      expect(laneWarning(level, state, LANES_CLEAR)[side]).toBe(true);
      const close = scene(inJunction(into(next), 3));
      expect(laneWarning(close.level, close.state, LANES_CLEAR)[side]).toBe(
        true,
      );
      expect(runs(close.level, close.state, side).status).toBe("crashed");
    });

    it("is not warned of when its way through the junction leads into the car's own lane", () => {
      const { level, state } = scene(inJunction(into(own), 3));
      expect(laneWarning(level, state, LANES_CLEAR)).toBe(LANES_CLEAR);
    });

    it("is warned of on the road before the junction, measured through it", () => {
      const back = lengthOf(town, one) - metres(2);
      const near: Place = { kind: "segment", id: one, lane: next, pos: back };
      const fast = (place: Place) => scene(place, 25, undefined, 80);
      const gap = metres(2) + into(next).length + metres(0.1) - CAR_LENGTH;
      const needs =
        brakingRoom(kmh(80), kmh(25)) +
        (kmh(80) - kmh(25)) * WARN_AHEAD_TICKS +
        WARN_ROOM;
      expect(gap).toBeLessThan(needs);
      const { level, state } = fast(near);
      expect(laneWarning(level, state, LANES_CLEAR)[side]).toBe(true);

      const distant = fast({ ...near, pos: back - (needs - gap) });
      expect(laneWarning(distant.level, distant.state, LANES_CLEAR)).toBe(
        LANES_CLEAR,
      );
      const closer = fast({ ...near, pos: back - (needs - gap) + 1 });
      expect(laneWarning(closer.level, closer.state, LANES_CLEAR)[side]).toBe(
        true,
      );
      const otherLane = fast({ ...near, lane: own });
      expect(laneWarning(otherLane.level, otherLane.state, LANES_CLEAR)).toBe(
        LANES_CLEAR,
      );
    });

    it("is warned of while the car itself is still coming out of the junction", () => {
      const beside = scene(
        inJunction(into(next), 2),
        25,
        inJunction(into(own), 1),
      );
      expect(laneWarning(beside.level, beside.state, LANES_CLEAR)[side]).toBe(
        true,
      );
      const alone = scene(
        { kind: "segment", id: two, lane: next, pos: metres(150) },
        25,
        inJunction(into(own), 1),
      );
      expect(laneWarning(alone.level, alone.state, LANES_CLEAR)).toBe(
        LANES_CLEAR,
      );
    });
  },
);

describe.each(SIDES)(
  "a lane change with the brake held from the press, %s",
  (side) => {
    const road = buildLevel(
      straightRoad({ lengthM: 2000, lanes: 3, limitKmh: 80 }),
    );
    const own = 1;
    const next = side === "left" ? 0 : 2;
    const FROM = metres(600);

    function braked(behindKmh: number, ownKmh: number, gap: number) {
      const { level, state } = withNpcs(
        road,
        startInLane(road, { pos: FROM, lane: own, speed: kmh(ownKmh) }),
        [
          {
            segmentId: 0,
            lane: next,
            pos: FROM - CAR_LENGTH - gap,
            kmh: behindKmh,
          },
        ],
      );
      const change = side === "left" ? "laneLeft" : "laneRight";
      const script: ScriptEntry[] = [
        [0, change, "press"],
        [0, change, "release"],
        [0, "brake", "press"],
      ];
      let now = state;
      for (let n = 0; n < seconds(15) && now.status === "running"; n++)
        now = drive(level, script, 1, now);
      return {
        warned: laneWarning(level, state, LANES_CLEAR)[side],
        status: now.status,
        lane: now.car.place.kind === "segment" ? now.car.place.lane : -1,
      };
    }

    it.each([
      [80, 40],
      [80, 60],
      [80, 70],
      [60, 30],
    ])(
      "is not hit by a vehicle at %i km/h when the car at %i km/h changed with the arrow unbarred",
      (behindKmh, ownKmh) => {
        const on =
          brakingRoom(kmh(behindKmh), kmh(ownKmh)) +
          (kmh(behindKmh) - kmh(ownKmh)) * WARN_AHEAD_TICKS +
          WARN_ROOM;
        expect(braked(behindKmh, ownKmh, on - 1).warned).toBe(true);
        for (const more of [0, metres(1), metres(5)])
          expect(braked(behindKmh, ownKmh, on + more)).toEqual({
            warned: false,
            status: "running",
            lane: next,
          });
      },
    );

    it("would be hit at 80 against 40 km/h with only the room a held speed needs", () => {
      const closing = kmh(80) - kmh(40);
      const held =
        Math.ceil((closing * closing) / 720) +
        closing * WARN_AHEAD_TICKS +
        WARN_ROOM;
      expect(braked(80, 40, held).status).toBe("crashed");
      expect(braked(80, 40, held).warned).toBe(true);
    });
  },
);
