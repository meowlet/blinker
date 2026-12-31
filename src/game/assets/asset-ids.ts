export const ASSET_IDS = ["car-npc", "car-player"] as const;

export type AssetId = (typeof ASSET_IDS)[number];

export type AssetInfo = {
  readonly file: string;
  readonly widthM: number;
  readonly lengthM: number;
  readonly anchor: readonly [number, number];
  readonly status: "draft" | "approved";
};

export const ASSETS: Record<AssetId, AssetInfo> = {
  "car-npc": {
    file: "vehicles/car-npc.svg",
    widthM: 1.8,
    lengthM: 4.5,
    anchor: [0.5, 0],
    status: "draft",
  },
  "car-player": {
    file: "vehicles/car-player.svg",
    widthM: 1.8,
    lengthM: 4.5,
    anchor: [0.5, 0],
    status: "draft",
  },
};
