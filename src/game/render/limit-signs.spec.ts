import { describe, expect, it } from "vitest";

import { hudOf } from "@/game/hud";
import { loadLevel } from "@/game/levels/index";
import { segmentOf, type Segment } from "@/game/sim/level";
import { limitAt } from "@/game/sim/rules";
import { initialState, type Place } from "@/game/sim/run-state";
import { MKMH_PER_KMH, POS_PER_METRE } from "@/game/sim/units";

import {
  AFTER_JUNCTION_M,
  AFTER_JUNCTION_MAX_M,
  LIMIT_BACK_M,
  limitSigns,
  waysIn,
} from "./limit-signs";
import { WORLD_PER_M } from "./palette";
import { lengthM, posToM } from "./road-shapes";
import { lightSpots, signSpots } from "./sign-spots";

const town = loadLevel("test-town");
const signs = signSpots(town).filter(({ kind }) => kind === "limit");

type Change = { segment: Segment; atM: number; mkmh: number };

function onto(segment: Segment): Segment[] {
  const junction = town.junctions[segment.to];
  const ids = new Set(
    (junction?.connectors ?? [])
      .filter((connector) => connector.from === segment.id)
      .map((connector) => connector.to),
  );
  return town.segments.filter(({ id }) => ids.has(id));
}

function changes(): Change[] {
  const found: Change[] = [];
  for (const segment of town.segments) {
    if (segment.ring) continue;
    const [first, ...zones] = segment.limits;
    if (!first) continue;
    const last = segment.limits.at(-1)?.mkmh ?? 0;
    if (
      waysIn(town, segment).some(
        (way) => (way.limits.at(-1)?.mkmh ?? 0) !== first.mkmh,
      )
    )
      found.push({ segment, atM: 0, mkmh: first.mkmh });
    let before = first.mkmh;
    for (const zone of zones) {
      if (zone.mkmh !== before)
        found.push({
          segment,
          atM: posToM(segment, zone.from),
          mkmh: zone.mkmh,
        });
      before = zone.mkmh;
    }
    const ring = onto(segment).find((next) => next.ring);
    const onRing = ring?.limits[0]?.mkmh;
    if (onRing !== undefined && onRing !== last)
      found.push({ segment, atM: lengthM(segment), mkmh: onRing });
  }
  return found;
}

function inForce(segment: Segment, atM: number): number[] {
  const end = lengthM(segment);
  if (atM <= end)
    return [limitAt(segment, Math.floor((atM / end) * segment.length))];
  return onto(segment).map((next) => limitAt(next, 0));
}

describe("limitSigns", () => {
  it("finds the zones, the ring entries and the roads after a junction", () => {
    const found = changes();
    expect(found.some(({ atM, mkmh }) => atM > 50 && mkmh === 30_000)).toBe(
      true,
    );
    expect(found.length).toBeGreaterThan(10);
    expect(limitSigns(town).length).toBeGreaterThanOrEqual(found.length);
    expect(signs).toHaveLength(limitSigns(town).length);
  });

  it("stands exactly one sign with the new limit at every change", () => {
    for (const { segment, atM, mkmh } of changes()) {
      const near = signs.filter(
        (sign) =>
          sign.segmentId === segment.id &&
          sign.atM >= atM - LIMIT_BACK_M &&
          sign.atM <=
            atM + (atM === 0 ? AFTER_JUNCTION_MAX_M : AFTER_JUNCTION_M),
      );
      expect(near, `segment ${segment.id} at ${atM} m`).toHaveLength(1);
      expect(near[0]?.mkmh).toBe(mkmh);
    }
  });

  it("moves a sign on past a crowded junction mouth only rarely", () => {
    const wanted = limitSigns(town);
    const late = signs.filter((sign, n) => sign.atM > (wanted[n]?.atM ?? 0));
    expect(late.length).toBeLessThanOrEqual(2);
    for (const sign of late)
      expect(sign.atM).toBeLessThanOrEqual(AFTER_JUNCTION_MAX_M);
  });

  it("keeps every sign 5 m from every light post", () => {
    const posts = lightSpots(town);
    expect(posts.length).toBeGreaterThan(0);
    for (const sign of signSpots(town))
      for (const post of posts)
        expect(
          Math.hypot(sign.x - post.x, sign.y - post.y) / WORLD_PER_M,
        ).toBeGreaterThanOrEqual(5);
  });

  it("shows on every sign the limit in force 5 m past it", () => {
    for (const sign of signs) {
      const ahead = inForce(segmentOf(town, sign.segmentId), sign.atM + 5);
      expect(ahead.length).toBeGreaterThan(0);
      for (const mkmh of ahead)
        expect(mkmh, `segment ${sign.segmentId} at ${sign.atM} m`).toBe(
          sign.mkmh,
        );
    }
  });

  it("repeats the limit on every road leaving a junction of three arms or more", () => {
    let roads = 0;
    for (const junction of town.junctions) {
      const arms = new Set(junction.connectors.map(({ from }) => from));
      if (arms.size < 3) continue;
      for (const id of new Set(junction.connectors.map(({ to }) => to))) {
        const segment = segmentOf(town, id);
        if (segment.ring) continue;
        roads += 1;
        const first = signs.filter(
          (sign) => sign.segmentId === id && sign.atM <= AFTER_JUNCTION_MAX_M,
        );
        expect(first, `segment ${id}`).toHaveLength(1);
        expect(first[0]?.mkmh).toBe(segment.limits[0]?.mkmh);
      }
    }
    expect(roads).toBeGreaterThan(8);
  });

  it("stands no sign where a road only turns back on itself", () => {
    const ends = town.segments.filter((segment) => {
      const ways = waysIn(town, segment);
      return ways.length === 1 && ways[0]?.id === segment.oppositeId;
    });
    expect(ends.length).toBeGreaterThan(3);
    for (const segment of ends)
      expect(
        signs.filter((sign) => sign.segmentId === segment.id && sign.atM <= 12),
      ).toEqual([]);
  });

  it("never stands a sign ahead of its change or more than 10 m before", () => {
    const wanted = limitSigns(town);
    signs.forEach((sign, n) => {
      const want = wanted[n];
      if (!want) throw new Error("a sign nobody asked for");
      expect(sign.segmentId).toBe(want.segment.id);
      expect(sign.atM).toBeLessThanOrEqual(want.onToM);
      expect(sign.atM).toBeGreaterThanOrEqual(want.backToM);
      expect(want.changeM - want.backToM).toBeLessThanOrEqual(LIMIT_BACK_M);
    });
  });
});

describe("the limit on the hud and the last sign passed", () => {
  it("agree along the lawful route, from the first sign on", () => {
    const start = initialState(town);
    let shown: number | null = null;
    let sinceSignM = Infinity;
    let checked = 0;
    let first = true;
    for (const id of town.guide) {
      const segment = segmentOf(town, id);
      const end = lengthM(segment);
      const fromM = first ? posToM(segment, town.start.pos) : 0;
      for (
        let atM = first ? Math.ceil(fromM) : -AFTER_JUNCTION_M;
        atM <= end;
        atM += 1
      ) {
        for (const sign of signs)
          if (
            sign.segmentId === id &&
            sign.atM > atM + AFTER_JUNCTION_M - 1 &&
            sign.atM <= atM + AFTER_JUNCTION_M
          ) {
            shown = sign.mkmh;
            sinceSignM = 0;
          }
        sinceSignM += 1;
        if (atM < 0) continue;
        const lane = Math.min(segment.lanes - 1, 0);
        const place: Place = {
          kind: "segment",
          id,
          lane,
          pos: Math.min(segment.length, Math.floor(atM * POS_PER_METRE)),
        };
        const hud = hudOf(town, { ...start, car: { ...start.car, place } });
        if (shown === null || sinceSignM <= LIMIT_BACK_M + 1) continue;
        checked += 1;
        expect(hud.limitKmh, `segment ${id} at ${atM} m`).toBe(
          shown / MKMH_PER_KMH,
        );
      }
      first = false;
    }
    expect(checked).toBeGreaterThan(500);
  });
});
