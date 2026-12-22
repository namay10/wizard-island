import {
  choices3,
  fallback3,
  distance2,
  HOLD,
  MOVE,
  SMASH,
} from "../../../packages/sdk/src/collapse.ts";
// Demo policy. Inputs are limited to the public arena and this wallet's receipt.
import {
  active,
  seats,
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
  group = false,
): [number, number[]] {
  if (v.step >= 8 && v.storm) {
    const list = choices3(s, v.step, v.storm, i);
    // Optional trial policy for shared hits and exact ties. Aim for common
    // ground, Hold to line up once, then try to break the same stone.
    if (group && (v.step === MOVE || v.step === SMASH)) {
      const live = seats.filter((j) => active(s.alive, j));
      const all = live.map((j) => choices3(s, v.step, v.storm!, j));
      const coverage = (t: number) =>
        all.filter((options) => options.includes(t)).length;
      if (v.step === MOVE) {
        const centre = (t: number) =>
          live.reduce((d, j) => d + distance2(s.pos[j], t), 0);
        return [
          10,
          [
            list.sort(
              (a, b) =>
                coverage(b) - coverage(a) || centre(a) - centre(b) || a - b,
            )[0],
          ],
        ];
      }
      if (
        all.every((row) => row.includes(HOLD)) &&
        live.some((j) => s.pos[j] !== s.pos[live[0]])
      )
        return [10, [HOLD]];
      return [
        10,
        [
          list
            .filter((t) => t !== HOLD)
            .sort((a, b) => coverage(b) - coverage(a) || a - b)[0],
        ],
      ];
    }
    return [
      10,
      [
        v.step >= 10
          ? (s.turn + i + v.step) % 2
          : fallback3(list, v.step, i, s.turn, s.pos[i]),
      ],
    ];
  }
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
  if (group && v.storm && v.step === 1) {
    // Spread the trial wizards' first choices. Each one uses only its own
    // clues to avoid reds and reach Collapse on a naturally dealt board.
    const order = seats.filter((j) => active(s.alive, j)).indexOf(i);
    const first = options[order % options.length];
    const preferred = [first, ...options.filter((t) => t !== first)];
    if (v.spell === NONE && s.credits[i] >= 2) {
      if (v.offer.includes(6)) return [6, [first]];
      if (v.offer.includes(3)) return [3, preferred.slice(0, 3)];
      if (v.offer.includes(2)) return [2, [first]];
    }
    if (v.spell === 6 && v.args[1] === NONE) return [8, [v.result[0]]];
    const risk = (t: number) => {
      if (v.known[t] === 1 || (v.spell === 3 && v.result[0] === t)) return 2;
      if (
        [0, 2, 3].includes(v.known[t]) ||
        (v.spell === 3 && v.args.includes(t))
      )
        return 0;
      return 1;
    };
    return [
      9,
      rank(
        s.intact,
        preferred.sort((a, b) => risk(a) - risk(b)),
      ),
    ];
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
