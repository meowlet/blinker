import type { Connector, Level, Segment } from "@/game/sim/level";
import type { Car } from "@/game/sim/run-state";

export function linkBetween(
  level: Level,
  from: Segment,
  toId: number,
): Connector | null {
  const links =
    level.junctions[from.to]?.connectors.filter(
      (c) => c.from === from.id && c.to === toId,
    ) ?? [];
  return links.find((c) => c.legal) ?? links[0] ?? null;
}

function opensExit(level: Level, ring: Segment): boolean {
  return (level.junctions[ring.to]?.connectors ?? []).some(
    (c) => c.from === ring.id && level.segments[c.to]?.ring === false,
  );
}

export function trackRingEntry(
  level: Level,
  { place }: Pick<Car, "place">,
  previous: number | undefined,
): number | undefined {
  if (place.kind === "segment") {
    if (level.segments[place.id]?.ring !== true) return undefined;
    return previous ?? place.id;
  }
  const link = level.junctions[place.junctionId]?.connectors[place.id];
  const onto = level.segments[link?.to ?? -1];
  if (!link || onto?.ring !== true) return undefined;
  return level.segments[link.from]?.ring === true ? previous : onto.id;
}

function nextRound(level: Level, ring: Segment): Segment | undefined {
  const link = level.junctions[ring.to]?.connectors.find(
    (c) => c.from === ring.id && level.segments[c.to]?.ring === true,
  );
  return level.segments[link?.to ?? -1];
}

function exitsBetween(
  level: Level,
  fromId: number,
  leaveId: number,
  through: number,
): number | null {
  let exits = 0;
  let passed = false;
  let at = level.segments[fromId];
  for (
    let hops = 0;
    at?.ring === true && hops < level.segments.length;
    hops++
  ) {
    if (opensExit(level, at)) exits += 1;
    if (at.id === through) passed = true;
    if (at.id === leaveId) return passed ? exits : null;
    at = nextRound(level, at);
  }
  return null;
}

type Span = {
  onRing: boolean;
  here: number;
  first: number;
  leave: number;
  leaveId: number;
};

function spanOf(level: Level, path: readonly number[], n: number): Span | null {
  const ringAt = (k: number) => level.segments[path[k] ?? -1]?.ring === true;
  const onRing = ringAt(n);
  const here = path[onRing ? n : n + 1] ?? -1;
  let first = onRing ? n : n + 1;
  if (onRing) while (first > 0 && ringAt(first - 1)) first -= 1;
  let leave = onRing ? n : n + 1;
  while (ringAt(leave + 1)) leave += 1;
  if (!ringAt(leave) || leave + 1 >= path.length) return null;
  return { onRing, here, first, leave, leaveId: path[leave] ?? -1 };
}

export function rebasedEntry(
  level: Level,
  path: readonly number[],
  n: number,
  entry: number,
): number {
  const span = spanOf(level, path, n);
  if (!span?.onRing) return entry;
  const ahead = exitsBetween(level, entry, span.leaveId, span.here);
  return ahead === null ? span.here : entry;
}

export function aroundRing(
  level: Level,
  path: readonly number[],
  n: number,
  entry: number | undefined,
): { exit: number; around: number; last: boolean } | null {
  const span = spanOf(level, path, n);
  if (!span) return null;
  const { onRing, here, first, leave, leaveId } = span;
  const leaveRing = level.segments[leaveId];
  const counted = !onRing
    ? here
    : entry === undefined
      ? (path[first] ?? -1)
      : entry;
  const exit =
    exitsBetween(level, counted, leaveId, here) ??
    (leaveRing
      ? exitsBetween(
          level,
          nextRound(level, leaveRing)?.id ?? -1,
          leaveId,
          here,
        )
      : null);
  if (exit === null) return null;
  let around = 0;
  for (let k = n; k < leave; k++) {
    const from = level.segments[path[k] ?? -1];
    const onto = level.segments[path[k + 1] ?? -1];
    const link = from && onto ? linkBetween(level, from, onto.id) : null;
    if (!onto || !link) return null;
    around += link.length + onto.length;
  }
  return { exit, around, last: leave === n };
}
