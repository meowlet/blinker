import type { Level } from "@/game/sim/level";

type Paths = Map<number, readonly number[] | null>;

const found = new WeakMap<Level, WeakMap<readonly number[], Paths>>();

function pathsOf(level: Level, guide: readonly number[]): Paths {
  let byGuide = found.get(level);
  if (!byGuide) {
    byGuide = new WeakMap();
    found.set(level, byGuide);
  }
  let paths = byGuide.get(guide);
  if (!paths) {
    paths = new Map();
    byGuide.set(guide, paths);
  }
  return paths;
}

function search(
  level: Level,
  guide: readonly number[],
  fromId: number,
): readonly number[] | null {
  const cost = new Map<number, number>([[fromId, 0]]);
  const cameFrom = new Map<number, number>();
  const done = new Set<number>();
  for (;;) {
    let at = -1;
    let least = Infinity;
    for (const [id, total] of cost) {
      if (done.has(id)) continue;
      if (total < least || (total === least && id < at)) {
        at = id;
        least = total;
      }
    }
    const segment = level.segments[at];
    if (!segment) return null;
    const joins = guide.indexOf(at);
    if (joins !== -1) {
      const back = [at];
      for (let id = cameFrom.get(at); id !== undefined; id = cameFrom.get(id))
        back.unshift(id);
      return [...back, ...guide.slice(joins + 1)];
    }
    done.add(at);
    for (const link of level.junctions[segment.to]?.connectors ?? []) {
      const onto = level.segments[link.to];
      if (link.from !== at || !link.legal || !onto || done.has(onto.id))
        continue;
      const total = least + link.length + onto.length;
      const known = cost.get(onto.id);
      if (known !== undefined && known <= total) continue;
      cost.set(onto.id, total);
      cameFrom.set(onto.id, at);
    }
  }
}

export function routeBack(
  level: Level,
  guide: readonly number[],
  fromId: number,
): readonly number[] | null {
  const paths = pathsOf(level, guide);
  const known = paths.get(fromId);
  if (known !== undefined) return known;
  const path = search(level, guide, fromId);
  paths.set(fromId, path);
  return path;
}
