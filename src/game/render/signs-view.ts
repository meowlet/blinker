import {
  BitmapText,
  Container,
  Graphics,
  GraphicsContext,
  Sprite,
} from "pixi.js";

import type { AssetId } from "@/game/assets/asset-ids";
import type { Junction, Level } from "@/game/sim/level";
import { lightAt, type Light } from "@/game/sim/lights";

import type { AssetBook } from "./asset-book";
import { sizeCm, type TextureNeed } from "./asset-needs";
import { screenScale } from "./camera-zoom";
import { COLOR, WORLD_PER_M } from "./palette";
import { fallbackFaces, SIGN_RADIUS } from "./sign-fallback";
import {
  goalSpot,
  lightSpots,
  signAsset,
  signSpots,
  type SignKind,
} from "./sign-spots";

export const MIN_RADIUS_PX = 14;
export const MAX_RADIUS_PX = 20;
const FACE = SIGN_RADIUS * 2;
const POST_WIDTH = 2 * WORLD_PER_M;
const LAMP_SPACING = 1.5 * WORLD_PER_M;
const LAMP_RADIUS = 6.5;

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

function postFallbackSize(): { width: number; height: number } {
  const { width, height } = sizeCm("signal-post");
  return { width: POST_WIDTH, height: (POST_WIDTH * height) / width };
}

function postFallback(): GraphicsContext {
  const { width, height } = postFallbackSize();
  return new GraphicsContext()
    .roundRect(-width / 2, -height / 2, width, height, width / 4)
    .fill(COLOR.post);
}

export type SignsView = {
  readonly root: Container;
  setUpright(rotation: number, pixelsPerMetre: number): void;
  drawLights(tick: number): void;
  destroy(): void;
};

export function drawnWidth(id: AssetId): number {
  return id === "signal-post" ? POST_WIDTH : FACE;
}

export function signTextures(level: Level): TextureNeed[] {
  const ids = new Set<AssetId>(["signal-post", "goal-marker"]);
  for (const spot of signSpots(level)) {
    const id = signAsset(spot);
    if (id) ids.add(id);
  }
  return [...ids].map((id) => ({
    id,
    pixelsPerMetre:
      (drawnWidth(id) * MAX_RADIUS_PX * 100) / (SIGN_RADIUS * sizeCm(id).width),
  }));
}

export function createSignsView(
  level: Level,
  fontFamily: string,
  book: AssetBook,
): SignsView {
  const root = new Container();
  const lamp = new GraphicsContext().circle(0, 0, LAMP_RADIUS).fill(0xffffff);
  const upright: Container[] = [];
  const lightPosts: LightPost[] = [];
  let fallback: Record<SignKind, GraphicsContext> | null = null;
  let postBody: GraphicsContext | null = null;

  function stand(at: { x: number; y: number }, id: AssetId | null) {
    const sign = new Container();
    sign.position.set(at.x, at.y);
    root.addChild(sign);
    upright.push(sign);
    const texture = id ? book.texture(id) : null;
    if (id && texture) {
      const { width, height } = sizeCm(id);
      const face = new Sprite({ texture, anchor: 0.5 });
      face.setSize(drawnWidth(id), (drawnWidth(id) * height) / width);
      sign.addChild(face);
    }
    return { sign, drawn: texture !== null };
  }

  for (const spot of signSpots(level)) {
    const { sign, drawn } = stand(spot, signAsset(spot));
    if (drawn) continue;
    fallback ??= fallbackFaces();
    sign.addChild(new Graphics(fallback[spot.kind]));
    if (spot.kind === "limit")
      sign.addChild(
        new BitmapText({
          text: String(Math.round(spot.mkmh / 1000)),
          anchor: 0.5,
          style: { fontFamily, fontSize: 24, fill: COLOR.signText },
        }),
      );
  }

  for (const spot of lightSpots(level)) {
    const { sign, drawn } = stand(spot, "signal-post");
    if (!drawn) {
      postBody ??= postFallback();
      sign.addChild(new Graphics(postBody));
    }
    const [red, yellow, green] = [-1, 0, 1].map((slot) => {
      const light = new Graphics(lamp);
      light.y = slot * LAMP_SPACING;
      light.tint = COLOR.lampOff;
      return light;
    });
    if (!red || !yellow || !green) continue;
    sign.addChild(red, yellow, green);
    lightPosts.push({
      junction: spot.junction,
      segmentId: spot.segmentId,
      lamps: { red, yellow, green },
    });
  }

  const goal = goalSpot(level);
  if (goal) stand(goal, "goal-marker");

  return {
    root,
    setUpright(rotation, pixelsPerMetre) {
      const scale = screenScale(
        SIGN_RADIUS,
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
      lamp.destroy();
      postBody?.destroy();
      for (const context of Object.values(fallback ?? {})) context.destroy();
    },
  };
}
