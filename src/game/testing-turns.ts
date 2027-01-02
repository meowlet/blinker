import { buildLevel } from "@/game/levels/build/build";
import { connectorsFrom } from "@/game/levels/build/testing";
import { straightRoad } from "@/game/levels/src/fixtures";
import type { Connector, Junction, Level, Turn } from "@/game/sim/level";
import type { Place } from "@/game/sim/run-state";
import { POS_PER_METRE } from "@/game/sim/units";

import type { Driver } from "./next-turn";

export function lengthOf(level: Level, segmentId: number): number {
  const segment = level.segments[segmentId];
  if (!segment) throw new Error(`no segment ${segmentId}`);
  return segment.length;
}

export function metresOf(pos: number): number {
  return pos / POS_PER_METRE;
}

export function exitIndex(level: Level, fromId: number, toId: number): number {
  const junction = level.junctions[level.segments[fromId]?.to ?? -1];
  const exits = junction?.exits.find((e) => e.from === fromId)?.to ?? [];
  const index = exits.indexOf(toId);
  if (index === -1) throw new Error(`${fromId} has no exit onto ${toId}`);
  return index;
}

export function straightExit(level: Level, fromId: number): number | null {
  const junction = level.junctions[level.segments[fromId]?.to ?? -1];
  return junction?.exits.find((e) => e.from === fromId)?.straight ?? null;
}

export function onRoad(
  level: Level,
  id: number,
  o: { pos?: number; exit?: number | null } = {},
): Driver {
  return {
    place: { kind: "segment", id, lane: 0, pos: o.pos ?? 0 },
    exit: o.exit === undefined ? straightExit(level, id) : o.exit,
  };
}

export function atStart(level: Level, exit?: number | null): Driver {
  return onRoad(level, level.start.segmentId, { pos: level.start.pos, exit });
}

export function onLink(level: Level, link: Connector, pos = 0): Driver {
  const junctionId = level.segments[link.from]?.to ?? -1;
  const place: Place = { kind: "connector", id: link.id, junctionId, pos };
  return { place, exit: null };
}

export function turning(level: Level, fromId: number, turn: Turn): Connector {
  const link = connectorsFrom(level, fromId).find(
    (c) => c.turn === turn && c.legal,
  );
  if (!link) throw new Error(`segment ${fromId} has no ${turn} turn`);
  return link;
}

export function ringRoute(level: Level, exits: number): number[] {
  const guide = [level.start.segmentId];
  let passed = 0;
  for (let hops = 0; hops < 20; hops++) {
    const at = guide.at(-1) ?? -1;
    const leaving = connectorsFrom(level, at);
    const off = leaving.find((c) => level.segments[c.to]?.ring === false);
    const stay = leaving.find((c) => level.segments[c.to]?.ring === true);
    if (off) passed += 1;
    if (off && passed === exits) return [...guide, off.to];
    if (!stay) break;
    guide.push(stay.to);
  }
  throw new Error(`the ring has no exit ${exits}`);
}

export function withJunction(
  level: Level,
  id: number,
  change: (junction: Junction) => Junction,
): Level {
  return {
    ...level,
    junctions: level.junctions.map((j) => (j.id === id ? change(j) : j)),
  };
}

export function twoRoadsInLine(): Level {
  const source = straightRoad({ lengthM: 400 });
  const [first, last] = source.nodes;
  const [road] = source.roads;
  if (!first || !last || !road) throw new Error("the fixture changed shape");
  return buildLevel({
    ...source,
    nodes: [
      first,
      { id: "m", at: [0, 200], control: "none" },
      { ...last, at: [0, 400] },
    ],
    roads: [
      {
        ...road,
        id: "one",
        to: "m",
        kerbM: [{ direction: "forward", from: 0, to: 60 }],
      },
      {
        ...road,
        id: "two",
        from: "m",
        kerbM: [{ direction: "forward", from: 40, to: 150 }],
      },
    ],
    start: { road: "one", direction: "forward", atM: 20 },
    goal: { road: "two", direction: "forward", fromM: 60, toM: 100 },
    guide: ["one", "two"],
  });
}
