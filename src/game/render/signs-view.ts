import { BitmapText, Container, Graphics, GraphicsContext } from "pixi.js";

import type { Junction, Level, Segment } from "@/game/sim/level";
import { lightAt, type Light } from "@/game/sim/lights";

import { screenScale } from "./camera-zoom";
import { LANE_WIDTH_M } from "./geometry";
import { COLOR } from "./palette";
import { givesWay } from "./sign-places";
import { edgePoint, lengthM, outerEdgeM, posToM } from "./road-shapes";

const RADIUS = 24;
const RING = 5;
const MIN_RADIUS_PX = 14;
const MAX_RADIUS_PX = 20;
const BESIDE_ROAD_M = 3.4;
const LAMP_SPACING = 15;

type LightPost = {
  junction: Junction;
  segmentId: number;
  lamps: Record<Light, Graphics>;
};

const LAMP_COLOR: Record<Light, number> = {
  red: COLOR.lampRed,
  yellow: COLOR.lampYellow,
  green: COLOR.lampGreen,
};
const LIGHTS: readonly Light[] = ["red", "yellow", "green"];

export type SignsView = {
  readonly root: Container;
  setUpright(rotation: number, pixelsPerMetre: number): void;
  drawLights(tick: number): void;
  destroy(): void;
};

function faces() {
  const triangle = [-RADIUS, -RADIUS * 0.8, RADIUS, -RADIUS * 0.8, 0, RADIUS];
  return {
    limit: new GraphicsContext()
      .circle(0, 0, RADIUS)
      .fill(COLOR.signRed)
      .circle(0, 0, RADIUS - RING)
      .fill(COLOR.signFace),
    noEntry: new GraphicsContext()
      .circle(0, 0, RADIUS)
      .fill(COLOR.signFace)
      .circle(0, 0, RADIUS - 2)
      .fill(COLOR.signRed)
      .rect(-RADIUS * 0.65, -5, RADIUS * 1.3, 10)
      .fill(COLOR.signFace),
    giveWay: new GraphicsContext()
      .poly(triangle)
      .fill(COLOR.signFace)
      .poly(triangle)
      .stroke({ width: RING, color: COLOR.signRed, join: "round" }),
    noStopping: new GraphicsContext()
      .circle(0, 0, RADIUS)
      .fill(COLOR.signRed)
      .circle(0, 0, RADIUS - RING)
      .fill(COLOR.signBlue)
      .moveTo(-RADIUS * 0.65, -RADIUS * 0.65)
      .lineTo(RADIUS * 0.65, RADIUS * 0.65)
      .moveTo(RADIUS * 0.65, -RADIUS * 0.65)
      .lineTo(-RADIUS * 0.65, RADIUS * 0.65)
      .stroke({ width: RING, color: COLOR.signRed }),
    post: new GraphicsContext()
      .roundRect(-10, -LAMP_SPACING - 10, 20, LAMP_SPACING * 2 + 20, 6)
      .fill(COLOR.post)
      .roundRect(-10, -LAMP_SPACING - 10, 20, LAMP_SPACING * 2 + 20, 6)
      .stroke({ width: 2, color: COLOR.kerbstone }),
    lamp: new GraphicsContext().circle(0, 0, 6.5).fill(0xffffff),
  };
}

function beside(segment: Segment, atM: number, extraM = BESIDE_ROAD_M) {
  const pos = (atM / lengthM(segment)) * segment.length;
  const parked = segment.kerb.some((k) => k.from <= pos && pos <= k.to);
  return edgePoint(
    segment,
    atM,
    outerEdgeM(segment, atM) + (parked ? LANE_WIDTH_M : 0) + extraM,
  );
}

export function createSignsView(level: Level, fontFamily: string): SignsView {
  const root = new Container();
  const face = faces();
  const upright: Container[] = [];
  const lightPosts: LightPost[] = [];

  function place(segment: Segment, atM: number, context: GraphicsContext) {
    const sign = new Container();
    sign.position.copyFrom(beside(segment, atM));
    sign.addChild(new Graphics(context));
    root.addChild(sign);
    upright.push(sign);
    return sign;
  }

  for (const segment of level.segments) {
    const end = lengthM(segment);
    if (!segment.ring)
      for (const limit of segment.limits) {
        const sign = place(
          segment,
          Math.min(end, posToM(segment, limit.from) + 14),
          face.limit,
        );
        sign.addChild(
          new BitmapText({
            text: String(Math.round(limit.mkmh / 1000)),
            anchor: 0.5,
            style: { fontFamily, fontSize: 24, fill: COLOR.signText },
          }),
        );
      }
    if (segment.noEntry) place(segment, 5, face.noEntry);
    if (givesWay(level, segment)) place(segment, end - 7, face.giveWay);
    for (const kerb of segment.kerb)
      if (kerb.noStopping)
        place(segment, posToM(segment, kerb.from) + 5, face.noStopping);
  }

  for (const junction of level.junctions)
    for (const phase of junction.lights?.phases ?? []) {
      const segment = level.segments[phase.segmentId];
      if (!segment) continue;
      const post = place(segment, lengthM(segment) - 1.5, face.post);
      const [red, yellow, green] = [-1, 0, 1].map((slot) => {
        const lamp = new Graphics(face.lamp);
        lamp.y = slot * LAMP_SPACING;
        lamp.tint = COLOR.lampOff;
        return lamp;
      });
      if (!red || !yellow || !green) continue;
      post.addChild(red, yellow, green);
      lightPosts.push({
        junction,
        segmentId: segment.id,
        lamps: { red, yellow, green },
      });
    }

  return {
    root,
    setUpright(rotation, pixelsPerMetre) {
      const scale = screenScale(
        RADIUS,
        pixelsPerMetre,
        MIN_RADIUS_PX,
        MAX_RADIUS_PX,
      );
      for (const sign of upright) {
        sign.rotation = rotation;
        sign.scale.set(scale);
      }
    },
    drawLights(tick) {
      for (const post of lightPosts) {
        const lit = lightAt(post.junction, post.segmentId, tick);
        for (const light of LIGHTS)
          post.lamps[light].tint =
            light === lit ? LAMP_COLOR[light] : COLOR.lampOff;
      }
    },
    destroy() {
      for (const context of Object.values(face)) context.destroy();
    },
  };
}
