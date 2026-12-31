import { Texture } from "pixi.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  LOAD_TIMEOUT_MS,
  loadAssetBook,
  type TextureLoader,
} from "./asset-book";
import type { TextureNeed } from "./asset-needs";

const NEEDS: readonly TextureNeed[] = [
  { id: "car-player", pixelsPerMetre: 14 },
  { id: "tree-a", pixelsPerMetre: 14 },
  { id: "walker-a-1", pixelsPerMetre: 14 },
];

function loaderWith(answer: (src: string) => Promise<Texture>) {
  const unloaded: string[] = [];
  const asked: { src: string; resolution: number }[] = [];
  const loader: TextureLoader = {
    load({ src, data }) {
      asked.push({ src, resolution: data.resolution });
      return answer(src);
    },
    unload(url) {
      unloaded.push(url);
      return Promise.resolve();
    },
  };
  return { loader, unloaded, asked };
}

describe("loadAssetBook", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hands out the loaded textures and asks for each file once", async () => {
    const { loader, asked, unloaded } = loaderWith(() =>
      Promise.resolve(Texture.WHITE),
    );
    const book = await loadAssetBook(NEEDS, 2, loader);
    expect(asked.map(({ src }) => src)).toEqual([
      "/assets/vehicles/car-player.svg",
      "/assets/props/tree-a.svg",
      "/assets/people/walker-a-1.svg",
    ]);
    expect(asked[0]?.resolution).toBeCloseTo(0.56);
    for (const { id } of NEEDS) expect(book.texture(id)).toBe(Texture.WHITE);
    expect(book.texture("bus-short")).toBeNull();
    book.destroy();
    book.destroy();
    await vi.runAllTimersAsync();
    expect(unloaded.toSorted()).toEqual(asked.map(({ src }) => src).toSorted());
  });

  it("gives null for a file that fails and keeps the rest", async () => {
    const { loader } = loaderWith((src) =>
      src.includes("tree")
        ? Promise.reject(new Error("404"))
        : Promise.resolve(Texture.WHITE),
    );
    const book = await loadAssetBook(NEEDS, 1, loader);
    expect(book.texture("tree-a")).toBeNull();
    expect(book.texture("car-player")).toBe(Texture.WHITE);
    book.destroy();
  });

  it("stops waiting for a file that never answers", async () => {
    const { loader } = loaderWith((src) =>
      src.includes("walker")
        ? new Promise<Texture>(() => undefined)
        : Promise.resolve(Texture.WHITE),
    );
    let book: Awaited<ReturnType<typeof loadAssetBook>> | null = null;
    void loadAssetBook(NEEDS, 1, loader).then((loaded) => {
      book = loaded;
    });
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS - 1);
    expect(book).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    const ready = book as Awaited<ReturnType<typeof loadAssetBook>> | null;
    if (!ready) throw new Error("the book never arrived");
    expect(ready.texture("walker-a-1")).toBeNull();
    expect(ready.texture("car-player")).toBe(Texture.WHITE);
    ready.destroy();
    expect(LOAD_TIMEOUT_MS).toBe(5000);
  });

  it("keeps shared files while another book still uses them", async () => {
    const { loader, unloaded } = loaderWith(() =>
      Promise.resolve(Texture.WHITE),
    );
    const one = await loadAssetBook(NEEDS, 1, loader);
    const two = await loadAssetBook(NEEDS, 1, loader);
    one.destroy();
    await vi.runAllTimersAsync();
    expect(unloaded).toEqual([]);
    two.destroy();
    await vi.runAllTimersAsync();
    expect(unloaded).toHaveLength(NEEDS.length);
  });
});
