import { optimize } from "svgo";

export const EXACT_CURVES = {
  makeArcs: { threshold: 0, tolerance: 0 },
  straightCurves: false,
  convertToQ: false,
  smartArcRounding: false,
};

export function optimiseSvg(text: string): string {
  const { data } = optimize(text, {
    multipass: true,
    floatPrecision: 2,
    js2svg: { indent: 0, pretty: false },
    plugins: [
      {
        name: "preset-default",
        params: {
          overrides: {
            convertColors: {
              names2hex: true,
              shorthex: true,
              shortname: false,
            },
            convertPathData: EXACT_CURVES,
            convertShapeToPath: false,
            convertTransform: false,
            inlineStyles: false,
            minifyStyles: false,
            mergeStyles: false,
            cleanupIds: false,
          },
        },
      },
    ],
  });
  return `${data}\n`;
}
