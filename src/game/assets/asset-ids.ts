export const ASSET_IDS = ["car-npc", "car-player"] as const;

export type AssetId = (typeof ASSET_IDS)[number];

export type LampPoint = readonly [number, number];

export type AssetInfo = {
  readonly file: string;
  readonly widthM: number;
  readonly lengthM: number;
  readonly anchor: readonly [number, number];
  readonly status: "draft" | "approved";
  readonly lamps?: {
    readonly indicators: Readonly<
      Record<"frontLeft" | "frontRight" | "rearLeft" | "rearRight", LampPoint>
    >;
    readonly brakes: readonly LampPoint[];
  };
};

export const ASSETS: Record<AssetId, AssetInfo> = {
  "car-npc": {
    file: "vehicles/car-npc.svg",
    widthM: 2.14,
    lengthM: 4.5,
    anchor: [0.5, 0],
    status: "draft",
    lamps: {
      indicators: {
        frontLeft: [36, 40],
        frontRight: [178, 40],
        rearLeft: [30, 424],
        rearRight: [184, 424],
      },
      brakes: [
        [57, 432],
        [157, 432],
      ],
    },
  },
  "car-player": {
    file: "vehicles/car-player.svg",
    widthM: 2.14,
    lengthM: 4.5,
    anchor: [0.5, 0],
    status: "draft",
    lamps: {
      indicators: {
        frontLeft: [38, 44],
        frontRight: [176, 44],
        rearLeft: [30, 422],
        rearRight: [184, 422],
      },
      brakes: [
        [57, 430],
        [157, 430],
      ],
    },
  },
};
