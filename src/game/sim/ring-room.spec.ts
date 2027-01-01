import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import type { Body } from "./collision";
import { junctionOf, segmentOf, type Connector } from "./level";
import { letsOut, ringFull } from "./ring-room";
import { kmh, metres } from "./units";

const ring = buildLevel(roundabout());
const ARM = 7;
const ARC = 8;
const NEXT_ARC = 9;
const WAY_OUT = 6;
const STAY = 0;
const LEAVE = 1;
const INNER = 0;
const OUTER = 1;
const SLOT = metres(9.5);
const junction = junctionOf(ring, segmentOf(ring, ARC).to);

function way(from: number, fromLane: number, to: number): Connector {
  const found = junction.connectors.find(
    (connector) =>
      connector.from === from &&
      connector.fromLane === fromLane &&
      connector.to === to,
  );
  if (!found) throw new Error(`no connector from ${from} to ${to}`);
  return found;
}

const stays = way(ARC, OUTER, NEXT_ARC);
const joins = way(ARM, OUTER, NEXT_ARC);
const leaves = way(ARC, INNER, WAY_OUT);

function queued(id: number, lane: number, back = 0, speed = 0): Body {
  const pos = segmentOf(ring, id).length - back;
  return { place: { kind: "segment", id, lane, pos }, speed };
}

const pair = (id: number, lane = OUTER) => [
  queued(id, lane),
  queued(id, lane, SLOT),
];

function full(connector: Connector, npcs: Body[], self = -1): boolean {
  return ringFull(ring, connector, [undefined, ...npcs], self);
}

function waits(npcs: Body[], at = junction): boolean {
  return letsOut(ring, at, stays, [undefined, ...npcs], -1);
}

describe("room on a ring arc", () => {
  it("shuts the way onto an arc whose lane already holds its two slots", () => {
    expect(full(stays, pair(NEXT_ARC))).toBe(true);
    expect(full(stays, [queued(NEXT_ARC, OUTER)])).toBe(false);
    expect(full(stays, pair(NEXT_ARC, INNER))).toBe(false);
  });

  it("leaves the vehicle that asks out of the count", () => {
    expect(full(stays, pair(NEXT_ARC), 2)).toBe(false);
  });

  it("counts a vehicle that is crossing onto the arc", () => {
    const crossing: Body = {
      place: {
        kind: "connector",
        junctionId: junction.id,
        id: joins.id,
        pos: 0,
      },
      speed: kmh(20),
    };
    expect(full(stays, [queued(NEXT_ARC, OUTER), crossing])).toBe(true);
  });

  it("counts a vehicle that can no longer stop before the arc, and not one that can", () => {
    const late = { ...queued(ARM, OUTER, metres(1), kmh(30)), exit: STAY };
    const early = { ...queued(ARM, OUTER, metres(20), kmh(30)), exit: STAY };
    const ahead = queued(NEXT_ARC, OUTER);
    expect(full(stays, [ahead, late])).toBe(true);
    expect(full(stays, [ahead, early])).toBe(false);
  });

  it("keeps one slot of the ring lane free of joining traffic, and lets the ring itself use it", () => {
    const rolling = queued(ARC, OUTER, SLOT, kmh(10));
    const six = [...pair(10), ...pair(11), rolling, rolling];
    const seven = [...six, queued(NEXT_ARC, OUTER)];
    expect(full(joins, six)).toBe(false);
    expect(full(joins, seven)).toBe(true);
    expect(full(stays, seven)).toBe(false);
  });

  it("holds joining traffic back while a ring vehicle stands at the line for the same arc and lane", () => {
    const atLine = queued(ARC, OUTER);
    expect(full(joins, [atLine])).toBe(true);
    expect(full(joins, [queued(ARC, OUTER, 0, kmh(10))])).toBe(false);
    expect(full(joins, [queued(ARC, INNER)])).toBe(false);
    expect(full(joins, [{ ...atLine, exit: LEAVE }])).toBe(false);
    expect(ringFull(ring, joins, [atLine], -1)).toBe(false);
  });

  it("lets the ring move on into a full arc once its whole lane is full", () => {
    const eight = [...pair(ARC), ...pair(NEXT_ARC), ...pair(10), ...pair(11)];
    expect(full(stays, eight, 1)).toBe(false);
    expect(full(stays, eight.slice(0, 7), 1)).toBe(true);
    expect(full(joins, eight)).toBe(true);
  });

  it("never shuts the way off the ring", () => {
    expect(full(leaves, pair(WAY_OUT, INNER))).toBe(false);
  });
});

describe("an outer vehicle that stays on the ring", () => {
  const waiting = (exit: number, back = 0, speed = 0): Body => ({
    ...queued(ARC, INNER, back, speed),
    exit,
  });

  it("lets out an inner vehicle that stands at the line to leave", () => {
    expect(waits([waiting(LEAVE)])).toBe(true);
  });

  it("does not wait for one that moves, stays on the ring or stands further back", () => {
    expect(waits([waiting(LEAVE, 0, kmh(10))])).toBe(false);
    expect(waits([waiting(STAY)])).toBe(false);
    expect(waits([waiting(LEAVE, SLOT)])).toBe(false);
  });

  it("does not wait for the player", () => {
    expect(letsOut(ring, junction, stays, [waiting(LEAVE)], -1)).toBe(false);
  });

  it("does not wait at a junction that is no roundabout", () => {
    expect(waits([waiting(LEAVE)], { ...junction, roundabout: false })).toBe(
      false,
    );
  });
});
