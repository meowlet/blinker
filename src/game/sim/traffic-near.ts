import type { Body } from "./collision";
import type { Level } from "./level";
import type { Place } from "./run-state";

export type ByJunction = number[][];

const NOWHERE: readonly number[] = [];

function junctionsAt(level: Level, body: Body | undefined): readonly number[] {
  if (!body) return NOWHERE;
  const { place } = body;
  if (place.kind === "connector") return [place.junctionId];
  const road = level.segments[place.id];
  if (!road) return NOWHERE;
  return road.from === road.to ? [road.from] : [road.from, road.to];
}

function list(near: ByJunction, junction: number, n: number): void {
  if (junction < 0) return;
  const at = (near[junction] ??= []);
  if (at.includes(n)) return;
  const after = at.findIndex((other) => other > n);
  at.splice(after < 0 ? at.length : after, 0, n);
}

function unlist(near: ByJunction, junction: number, n: number): void {
  const at = near[junction];
  const index = at ? at.indexOf(n) : -1;
  if (at && index >= 0) at.splice(index, 1);
}

export function relist(
  level: Level,
  near: ByJunction,
  n: number,
  was: Body | undefined,
  now: Body | undefined,
): void {
  const old = junctionsAt(level, was);
  const next = junctionsAt(level, now);
  if (old[0] === next[0] && old[1] === next[1]) return;
  for (const junction of old) unlist(near, junction, n);
  for (const junction of next) list(near, junction, n);
}

export function listByJunction(
  level: Level,
  bodies: readonly (Body | undefined)[],
): ByJunction {
  const near: ByJunction = [];
  bodies.forEach((body, n) => relist(level, near, n, undefined, body));
  return near;
}

export function listedNear(
  level: Level,
  at: Place,
  near: ByJunction,
): readonly number[] | null {
  if (at.kind === "connector") {
    const junction = level.junctions[at.junctionId];
    const onto = level.segments[junction?.connectors[at.id]?.to ?? -1];
    return onto?.from === at.junctionId ? (near[at.junctionId] ?? []) : null;
  }
  const road = level.segments[at.id];
  if (!road || level.junctions[road.to]?.id !== road.to) return null;
  const facing =
    road.oppositeId === null ? road : level.segments[road.oppositeId];
  const met = facing?.from === road.to || facing?.to === road.to;
  return met ? (near[road.to] ?? []) : null;
}
