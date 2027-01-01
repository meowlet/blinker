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

const enteredAt = new WeakMap<Level, number>();

export function noteEntry(level: Level, place: Car["place"]): void {
  if (place.kind === "segment") {
    if (level.segments[place.id]?.ring !== true) enteredAt.delete(level);
    return;
  }
  const link = level.junctions[place.junctionId]?.connectors[place.id];
  const onto = level.segments[link?.to ?? -1];
  if (!link || onto?.ring !== true) enteredAt.delete(level);
  else if (level.segments[link.from]?.ring !== true)
    enteredAt.set(level, onto.id);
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
    const ring: Segment = at;
    const next = level.junctions[ring.to]?.connectors.find(
      (c) => c.from === ring.id && level.segments[c.to]?.ring === true,
    );
    at = level.segments[next?.to ?? -1];
  }
  return null;
}

export function aroundRing(
  level: Level,
  path: readonly number[],
  n: number,
): { exit: number; around: number; last: boolean } | null {
  const ringAt = (k: number) => level.segments[path[k] ?? -1]?.ring === true;
  const onRing = ringAt(n);
  const here = path[onRing ? n : n + 1] ?? -1;
  let first = onRing ? n : n + 1;
  if (onRing) while (first > 0 && ringAt(first - 1)) first -= 1;
  let leave = onRing ? n : n + 1;
  while (ringAt(leave + 1)) leave += 1;
  const leaveId = path[leave] ?? -1;
  if (!ringAt(leave) || leave + 1 >= path.length) return null;
  const entered = onRing ? enteredAt.get(level) : undefined;
  const counted =
    entered === undefined ? null : exitsBetween(level, entered, leaveId, here);
  const exit = counted ?? exitsBetween(level, path[first] ?? -1, leaveId, here);
  if (exit === null) return null;
  if (onRing && counted === null) enteredAt.set(level, path[first] ?? -1);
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
