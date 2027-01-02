import type { Graphics } from "pixi.js";

import type { Segment } from "@/game/sim/level";

import { LANE_WIDTH_M } from "./geometry";
import { lengthM, outerEdgeM, posToM, ribbon } from "./road-shapes";

const KERB_TAPER_M = 6;

export type KerbBand = {
  marks: readonly [number, number, number, number];
  noStopping: boolean;
};

export function kerbBands(segment: Segment): KerbBand[] {
  const end = lengthM(segment);
  const ranges = segment.kerb.map((kerb) => ({
    fromM: posToM(segment, kerb.from),
    toM: posToM(segment, kerb.to),
    noStopping: kerb.noStopping,
  }));
  return ranges.map(({ fromM, toM, noStopping }) => {
    const joinsBefore = ranges.some((other) => other.toM === fromM);
    const joinsAfter = ranges.some((other) => other.fromM === toM);
    const lead = joinsBefore ? 0 : KERB_TAPER_M;
    const tail = joinsAfter ? 0 : KERB_TAPER_M;
    const before = fromM >= lead ? fromM - lead : fromM;
    const after = toM <= end - tail ? toM + tail : toM;
    return {
      marks: [before, before + lead, after - tail, after],
      noStopping,
    };
  });
}

export function drawKerbBand(
  target: Graphics,
  segment: Segment,
  band: KerbBand,
  color: number,
  growM: number,
): void {
  const [before, full, fullTo, after] = band.marks;
  const width = (at: number) => {
    const rise = full > before ? (at - before) / (full - before) : 1;
    const fall = after > fullTo ? (after - at) / (after - fullTo) : 1;
    return LANE_WIDTH_M * Math.min(1, Math.max(0, Math.min(rise, fall)));
  };
  const cuts = [before - growM, full, fullTo, after + growM];
  for (let n = 1; n < cuts.length; n++) {
    const fromM = cuts[n - 1] ?? 0;
    const toM = cuts[n] ?? 0;
    if (toM <= fromM) continue;
    target
      .poly(
        ribbon(
          segment,
          fromM,
          toM,
          (at) => outerEdgeM(segment, at),
          (at) => outerEdgeM(segment, at) + width(at) + growM,
        ),
      )
      .fill(color);
  }
}
