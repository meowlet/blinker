import type { AssetEntry } from "./asset-checks";

export function renderAssetIds(entries: readonly AssetEntry[]): string {
  const sorted = entries.toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const ids = sorted.map((entry) => JSON.stringify(entry.id)).join(", ");
  const rows = sorted.map(
    ({ id, file, widthM, lengthM, anchor, status, lamps }) =>
      `${JSON.stringify(id)}: ${JSON.stringify({ file, widthM, lengthM, anchor, status, lamps })},`,
  );
  return [
    `export const ASSET_IDS = [${ids}] as const;`,
    ``,
    `export type AssetId = (typeof ASSET_IDS)[number];`,
    ``,
    `export type LampPoint = readonly [number, number];`,
    ``,
    `export type AssetInfo = {`,
    `  readonly file: string;`,
    `  readonly widthM: number;`,
    `  readonly lengthM: number;`,
    `  readonly anchor: readonly [number, number];`,
    `  readonly status: "draft" | "approved";`,
    `  readonly lamps?: {`,
    `    readonly indicators: Readonly<`,
    `      Record<"frontLeft" | "frontRight" | "rearLeft" | "rearRight", LampPoint>`,
    `    >;`,
    `    readonly brakes: readonly LampPoint[];`,
    `  };`,
    `};`,
    ``,
    `export const ASSETS: Record<AssetId, AssetInfo> = {`,
    ...rows,
    `};`,
    ``,
  ].join("\n");
}
