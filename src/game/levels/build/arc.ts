import {
  add,
  cross,
  dot,
  leftOf,
  norm,
  pathLength,
  rightOf,
  scale,
  sub,
  unit,
  type Vec,
} from "./geometry";
import type { RoadSource } from "./source";

const CHORD_M = 2;

function rotate(v: Vec, angle: number): Vec {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos };
}

export function arcPoints(
  centre: Vec,
  radius: number,
  fromAngle: number,
  sweep: number,
): Vec[] {
  const steps = Math.max(2, Math.ceil((Math.abs(sweep) * radius) / CHORD_M));
  return Array.from({ length: steps + 1 }, (_, index) =>
    add(
      centre,
      scale(
        rotate({ x: 1, y: 0 }, fromAngle + (sweep * index) / steps),
        radius,
      ),
    ),
  );
}

export function arcThenStraight(
  road: RoadSource,
  arc: NonNullable<RoadSource["arc"]>,
  start: Vec,
  heading: Vec,
  end: Vec,
): { path: Vec[]; arcM: [number, number] } {
  const turn = arc.side === "left" ? 1 : -1;
  const inward = arc.side === "left" ? leftOf(heading) : rightOf(heading);
  const centre = add(start, scale(inward, arc.radiusM));
  const toEnd = sub(end, centre);
  const distance = norm(toEnd);
  if (distance <= arc.radiusM)
    throw new Error(`road ${road.id}: its end lies inside its arc`);
  const cos = arc.radiusM / distance;
  const sin =
    Math.sqrt(distance * distance - arc.radiusM * arc.radiusM) / distance;
  const along = unit(toEnd);
  const leave = {
    x: along.x * cos + turn * along.y * sin,
    y: -turn * along.x * sin + along.y * cos,
  };
  const enter = unit(sub(start, centre));
  let sweep = Math.atan2(cross(enter, leave), dot(enter, leave));
  if (turn * sweep < 0) sweep += turn * 2 * Math.PI;
  const curve = arcPoints(
    centre,
    arc.radiusM,
    Math.atan2(enter.y, enter.x),
    sweep,
  );
  return { path: [...curve, end], arcM: [0, pathLength(curve)] };
}
