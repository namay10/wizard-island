// Demo policy. Inputs are limited to the public arena and this wallet's receipt.
import {
  active,
  tiles,
  intactTiles,
  moves,
  state,
  rank,
  NONE,
} from "../../../packages/sdk/src/index.ts";
import {
  accepts,
  region,
  legalV2,
  type Arcana,
} from "../../../packages/sdk/src/v2.ts";
export function demoMove(
  s: ReturnType<typeof state>,
  v: Arcana,
  i: number,
): [number, number[]] {
  const options = intactTiles(legalV2(v, s.intact, i));
  if (v.step === 7) return [10, [options[0]]];
  if (v.step === 4) return [10, [i === 5 ? 0 : 1]];
  if (v.step === 5) return [10, [options[0]]];
  if (v.step === 6) return [10, [32 - Math.clz32(v.hands[i])]];
  if (v.step === 2) {
    const list = moves(s.pos[i], active(s.stayed, i), s.intact, s.credits[i]);
    const { dest, target } = list.find((m) => m.target !== NONE) ?? list[0];
    return [9, [dest, target]];
  }
  if (v.spell === NONE && s.credits[i] >= 2 && v.offer.length) {
    const k = v.offer[i % v.offer.length],
      a = tiles.filter((t) => accepts(k, t, s.intact));
    if (k === 7) return [7, []];
    if (k === 0 || k === 5) return [k, [region(a[0])]];
    if (k === 3 || k === 4) return [k, a.slice(k === 3 ? -3 : -2)];
    return [k, [a[0]]];
  }
  if (v.spell === 6 && v.args[1] === NONE) return [8, [1 - v.result[0]]];
  return [9, rank(s.intact, [options[s.turn === 1 ? 0 : i % options.length]])];
}
