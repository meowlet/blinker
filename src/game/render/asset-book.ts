import { Assets, type Texture } from "pixi.js";

import { ASSETS, type AssetId } from "@/game/assets/asset-ids";

import { sizeCm, textureResolution, type TextureNeed } from "./asset-needs";

export type AssetBook = {
  texture(id: AssetId): Texture | null;
  destroy(): void;
};

const held = new Set<string>();
let users = 0;
let queue: Promise<unknown> = Promise.resolve();

function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job);
  queue = next.catch(() => undefined);
  return next;
}

function urlOf(id: AssetId): string {
  return `/assets/${ASSETS[id].file}`;
}

async function load(
  { id, pixelsPerMetre }: TextureNeed,
  deviceRatio: number,
): Promise<readonly [AssetId, Texture | null]> {
  const src = urlOf(id);
  held.add(src);
  try {
    const texture = await Assets.load<Texture>({
      src,
      data: {
        ...sizeCm(id),
        resolution: textureResolution(pixelsPerMetre, deviceRatio),
        autoGenerateMipmaps: true,
      },
    });
    return [id, texture];
  } catch {
    return [id, null];
  }
}

async function unloadAll(): Promise<void> {
  if (users > 0) return;
  const urls = [...held];
  held.clear();
  await Promise.all(
    urls.map((url) => Assets.unload(url).catch(() => undefined)),
  );
}

export async function loadAssetBook(
  needs: readonly TextureNeed[],
  deviceRatio: number,
): Promise<AssetBook> {
  users += 1;
  const textures = new Map(
    await inTurn(() =>
      Promise.all(needs.map((need) => load(need, deviceRatio))),
    ),
  );
  let destroyed = false;

  return {
    texture: (id) => textures.get(id) ?? null,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      users -= 1;
      void inTurn(unloadAll);
    },
  };
}
