import {
  frameFor,
  stoppingDistancesM,
  visibleAheadM,
} from "@/game/render/camera-zoom";
import type { Pose } from "@/game/render/geometry";
import type { Level } from "@/game/sim/level";
import { seconds } from "@/game/sim/units";

const SCREEN = { width: 1280, height: 800 };
const BEHIND_M = 30;
const MARGIN_M = 6;
const LOOKS_BACK = [0, 30, 60];

export type Moment = { pose: Pose; speed: number };
export type Picture = {
  at: Pose;
  headings: number[];
  aheadM: number;
  halfM: number;
};

const stopsOf = new WeakMap<Level, number[]>();

function stops(level: Level): number[] {
  const known = stopsOf.get(level) ?? stoppingDistancesM(level.grip);
  stopsOf.set(level, known);
  return known;
}

export function pictureAt(level: Level, past: Moment[]): Picture | null {
  const now = past.at(-1);
  if (!now) return null;
  const fastest = Math.max(...past.slice(-seconds(3)).map((m) => m.speed));
  const frame = frameFor(stops(level), SCREEN.height, fastest);
  return {
    at: now.pose,
    headings: LOOKS_BACK.map(
      (back) => (past.at(-1 - back) ?? now).pose.heading,
    ),
    aheadM: visibleAheadM(frame, SCREEN.height) + MARGIN_M,
    halfM: SCREEN.width / 2 / frame.pixelsPerMetre + MARGIN_M,
  };
}

export function within(picture: Picture, target: Pose): string | null {
  const dx = target.x - picture.at.x;
  const dy = target.y - picture.at.y;
  for (const heading of picture.headings) {
    const forward = dx * Math.cos(heading) + dy * Math.sin(heading);
    const aside = dy * Math.cos(heading) - dx * Math.sin(heading);
    if (
      forward <= picture.aheadM &&
      forward >= -BEHIND_M &&
      Math.abs(aside) <= picture.halfM
    )
      return `${Math.round(forward)} m ahead, ${Math.round(aside)} m aside`;
  }
  return null;
}

export function shown(
  level: Level,
  past: Moment[],
  target: Pose,
): string | null {
  const picture = pictureAt(level, past);
  return picture ? within(picture, target) : null;
}
