const ROOT = /<svg(?=[\s>])[^>]*>/;
const VIEW_BOX = /\sviewBox="\s*0[\s,]+0[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/;
const SIZE = /\s(width|height)="([^"]*)"/g;

export type SvgDimensions = {
  viewBox: { width: number; height: number } | null;
  width: string | null;
  height: string | null;
};

export function readDimensions(text: string): SvgDimensions {
  const root = ROOT.exec(text)?.[0] ?? "";
  const box = VIEW_BOX.exec(root);
  const sizes = new Map(
    [...root.matchAll(SIZE)].map((match) => [match[1], match[2] ?? null]),
  );
  return {
    viewBox: box ? { width: Number(box[1]), height: Number(box[2]) } : null,
    width: sizes.get("width") ?? null,
    height: sizes.get("height") ?? null,
  };
}

export function withDimensions(text: string): string {
  const root = ROOT.exec(text)?.[0];
  if (root === undefined) throw new Error("root element is missing");
  const { viewBox } = readDimensions(text);
  if (!viewBox || !(viewBox.width > 0) || !(viewBox.height > 0)) {
    throw new Error('<svg> has no viewBox "0 0 W H" to take its size from');
  }
  const sized = root
    .replace(SIZE, "")
    .replace(
      /\/?>$/,
      (end) => ` width="${viewBox.width}" height="${viewBox.height}"${end}`,
    );
  return text.replace(root, () => sized);
}
