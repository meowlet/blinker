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

describe("room on a ring arc", () => {
  it("shuts the way onto an arc whose lane already holds its two slots", () => {
    expect(ringFull(ring, stays, pair(NEXT_ARC), -1)).toBe(true);
    expect(ringFull(ring, stays, [queued(NEXT_ARC, OUTER)], -1)).toBe(false);
    expect(ringFull(ring, stays, pair(NEXT_ARC, INNER), -1)).toBe(false);
  });

  it("leaves the vehicle that asks out of the count", () => {
    expect(ringFull(ring, stays, pair(NEXT_ARC), 1)).toBe(false);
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
    const others = [queued(NEXT_ARC, OUTER), crossing];
    expect(ringFull(ring, stays, others, -1)).toBe(true);
  });

  it("counts a vehicle that can no longer stop before the arc, and not one that can", () => {
    const late = { ...queued(ARM, OUTER, metres(1), kmh(30)), exit: STAY };
    const early = { ...queued(ARM, OUTER, metres(20), kmh(30)), exit: STAY };
    const ahead = queued(NEXT_ARC, OUTER);
    expect(ringFull(ring, stays, [ahead, late], -1)).toBe(true);
    expect(ringFull(ring, stays, [ahead, early], -1)).toBe(false);
  });

  it("keeps one slot of the ring lane free of joining traffic, and lets the ring itself use it", () => {
    const six = [...pair(10), ...pair(11), ...pair(ARC)];
    const seven = [...six, queued(NEXT_ARC, OUTER)];
    expect(ringFull(ring, joins, six, -1)).toBe(false);
    expect(ringFull(ring, joins, seven, -1)).toBe(true);
    expect(ringFull(ring, stays, seven, -1)).toBe(false);
  });

  it("never shuts the way off the ring", () => {
    expect(ringFull(ring, leaves, pair(WAY_OUT, INNER), -1)).toBe(false);
  });
});

describe("an outer vehicle that stays on the ring", () => {
  const waiting = (exit: number, back = 0, speed = 0): Body => ({
    ...queued(ARC, INNER, back, speed),
    exit,
  });

  it("lets out an inner vehicle that stands at the line to leave", () => {
    expect(letsOut(ring, junction, stays, [waiting(LEAVE)], -1)).toBe(true);
  });

  it("does not wait for one that moves, stays on the ring or stands further back", () => {
    const moving = waiting(LEAVE, 0, kmh(10));
    expect(letsOut(ring, junction, stays, [moving], -1)).toBe(false);
    expect(letsOut(ring, junction, stays, [waiting(STAY)], -1)).toBe(false);
    const behind = waiting(LEAVE, SLOT);
    expect(letsOut(ring, junction, stays, [behind], -1)).toBe(false);
  });

  it("does not wait at a junction that is no roundabout", () => {
    const plain = { ...junction, roundabout: false };
    expect(letsOut(ring, plain, stays, [waiting(LEAVE)], -1)).toBe(false);
  });
});
