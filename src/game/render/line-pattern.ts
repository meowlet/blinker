export const DASH_M = 3;
export const GAP_M = 6;

export type Span = { fromM: number; toM: number };
export type Piece = Span & { solid: boolean };

export function dashes(span: Span): Span[] {
  const room = span.toM - span.fromM;
  const count = Math.floor(room / (DASH_M + GAP_M));
  if (count < 1) return [];
  const used = count * DASH_M + (count - 1) * GAP_M;
  const first = span.fromM + (room - used) / 2;
  return Array.from({ length: count }, (_, n) => {
    const fromM = first + n * (DASH_M + GAP_M);
    return { fromM, toM: fromM + DASH_M };
  });
}

export function pieces(span: Span, solids: readonly Span[]): Piece[] {
  const cuts = new Set([span.fromM, span.toM]);
  for (const solid of solids)
    for (const at of [solid.fromM, solid.toM])
      if (at > span.fromM && at < span.toM) cuts.add(at);
  const marks = [...cuts].sort((a, b) => a - b);
  const result: Piece[] = [];
  for (let n = 1; n < marks.length; n++) {
    const fromM = marks[n - 1] ?? 0;
    const toM = marks[n] ?? 0;
    const middle = (fromM + toM) / 2;
    const solid = solids.some((s) => s.fromM <= middle && middle <= s.toM);
    result.push({ fromM, toM, solid });
  }
  return result;
}

export function without(span: Span, gaps: readonly Span[]): Span[] {
  return pieces(span, gaps)
    .filter((piece) => !piece.solid)
    .map(({ fromM, toM }) => ({ fromM, toM }));
}
