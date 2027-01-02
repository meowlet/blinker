import { Assets, type Texture } from "pixi.js";

import { ASSETS, type AssetId } from "@/game/assets/asset-ids";

import { sizeCm, textureResolution, type TextureNeed } from "./asset-needs";

export type AssetBook = {
  texture(id: AssetId): Texture | null;
  destroy(): void;
};

export const LOAD_TIMEOUT_MS = 5000;

type TextureData = {
  width: number;
  height: number;
  resolution: number;
  autoGenerateMipmaps: boolean;
};

export type TextureLoader = {
  load(asset: { src: string; data: TextureData }): Promise<Texture>;
  unload(url: string): Promise<void>;
};

const PIXI_LOADER: TextureLoader = {
  load: (asset) => Assets.load<Texture>(asset),
  unload: (url) => Assets.unload(url),
};

const held = new Map<string, TextureLoader>();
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

function orNull<T>(job: Promise<T>, withinMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), withinMs);
    const settle = (value: T | null) => {
      clearTimeout(timer);
      resolve(value);
    };
    job.then(settle, () => settle(null));
  });
}

async function load(
  loader: TextureLoader,
  { id, pixelsPerMetre }: TextureNeed,
  deviceRatio: number,
): Promise<readonly [AssetId, Texture | null]> {
  const src = urlOf(id);
  held.set(src, loader);
  const data = {
    ...sizeCm(id),
    resolution: textureResolution(pixelsPerMetre, deviceRatio),
    autoGenerateMipmaps: true,
  };
  return [id, await orNull(loader.load({ src, data }), LOAD_TIMEOUT_MS)];
}

async function unloadAll(): Promise<void> {
  if (users > 0) return;
  const loaded = [...held];
  held.clear();
  await Promise.all(
    loaded.map(([url, loader]) => loader.unload(url).catch(() => undefined)),
  );
}

export async function loadAssetBook(
  needs: readonly TextureNeed[],
  deviceRatio: number,
  loader: TextureLoader = PIXI_LOADER,
): Promise<AssetBook> {
  users += 1;
  const textures = new Map(
    await inTurn(() =>
      Promise.all(needs.map((need) => load(loader, need, deviceRatio))),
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
