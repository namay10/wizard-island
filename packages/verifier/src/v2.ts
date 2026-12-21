// Independent ruleset-2 transcript reader. Only the byte primitives come from the SDK.
import { Buffer } from "buffer";
import { hash, decodeClash } from "../../sdk/src/index.ts";
const seats = [0, 1, 2, 3, 4, 5],
  grid = Array.from({ length: 20 }, (_, i) => i),
  N = 255;
const equal = (x: unknown, y: unknown) =>
  JSON.stringify(x) === JSON.stringify(y);
const has = (mask: number, i: number) => !!(mask & (1 << i));
const blank = (n: number) => Array(n).fill(N) as number[];
const adj = (t: number, u: number) =>
  Math.abs((t % 5) - (u % 5)) + Math.abs(((t / 5) | 0) - ((u / 5) | 0)) === 1;
const zone = (a: number) => [a, a + 1, a + 5, a + 6];
function choice(
  seed: Buffer,
  turn: number,
  domain: string,
  seat: number,
  values: number[],
) {
  if (!values.length) throw Error("Empty draw");
  for (let i = 0; ; i++) {
    const counter = Buffer.alloc(4);
    counter.writeUInt32LE(i);
    const x = hash(domain, seed, Buffer.of(turn, seat), counter).readUInt32LE();
    if (x >= 2 ** 32 % values.length) return values[x % values.length];
  }
}
export function deal(
  seed: Buffer,
  turn: number,
  colors: number[],
  live: number[],
  tiles: number[],
  history: number[][],
) {
  const eligible = [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => {
    if ([0, 3, 7].includes(k) && history.some((h) => h.includes(k)))
      return false;
    if (k === 1)
      return grid.some(
        (t) => !tiles.includes(t) && tiles.filter((u) => adj(t, u)).length >= 2,
      );
    if (k === 2) return tiles.some((t) => colors[t] === 0);
    if (k === 5) return tiles.some((t) => colors[t] === 2);
    return k !== 7 || live.length >= 4;
  });
  const options: number[][] = [];
  for (const x of eligible)
    for (const y of eligible)
      for (const z of eligible) if (x < y && y < z) options.push([x, y, z]);
  const prefer = (all: number[][], f: (a: number[]) => number) => {
    let best = Math.max(...all.map(f));
    return all.filter((a) => f(a) === best);
  };
  let pool = prefer(options, (a) => Number(!(a.includes(4) && a.includes(5))));
  pool = prefer(pool, (a) => new Set(a.map((k) => k >> 1)).size);
  pool = prefer(
    pool,
    (a) => -Math.max(1, a.filter((k) => history.at(-1)?.includes(k)).length),
  );
  pool = prefer(pool, (a) => Number(!history.some((h) => equal(h, a))));
  return pool[
    choice(
      seed,
      turn,
      "v2/deal",
      0,
      pool.map((_, i) => i),
    )
  ];
}
type State = {
  turn: number;
  phase: number;
  alive: number;
  intact: number;
  credits: number[];
};
export function landingV2(
  data: Buffer,
  publicRound: Buffer,
  s: State,
  colors: number[],
  seed: Buffer,
  hands: number[],
  history: number[][],
) {
  const { turn } = s,
    live = seats.filter((i) => has(s.alive, i)),
    tiles = grid.filter((i) => has(s.intact, i));
  function check(ok: unknown, why: string): asserts ok {
    if (!ok) throw Error("Turn " + turn + " — " + why);
  }
  const arr = (start: number, n = 6) => [...data.subarray(start, start + n)];
  const offer = arr(193, 3);
  const ranks = seats.map((i) => arr(i * 21, 21)),
    casts = seats.map((i) => arr(126 + i * 7, 7));
  const extra = arr(168),
    decide = arr(174),
    replace = arr(180),
    played = arr(186),
    automatic = data[192];
  const clash = decodeClash(data.subarray(196));
  check(!(automatic & ~s.alive), "timeout mask");
  check(
    equal(clash, decodeClash(publicRound.subarray(38))),
    "public duel record",
  );
  if (s.phase === 2) {
    check(
      arr(126, 66).every((x) => x === N) &&
        arr(193, 21).every((x) => x === N) &&
        arr(214).every((x) => x === 0),
      "landing data in Collapse",
    );
    return [];
  }
  check(
    equal(offer, deal(seed, turn, colors, live, tiles, history)),
    "spell draw",
  );
  history.push(offer);
  const forbidden = seats.map(() => [] as number[]),
    primary = blank(6),
    claim = blank(6),
    swords = blank(6),
    sudden = Array(6).fill(0);
  const allBorrow = live.every((i) => casts[i][0] === 7);
  for (const i of seats) {
    const [k, a, b, c] = casts[i];
    const expected = [N, N, N];
    if (k !== N) {
      check(
        live.includes(i) && offer.includes(k) && s.credits[i] >= 2,
        "spell eligibility",
      );
      if (k === 0 || k === 5) {
        check(
          a < 15 &&
            a % 5 < 4 &&
            b === N &&
            c === N &&
            zone(a).some((t) => tiles.includes(t)),
          "region",
        );
        if (k === 0)
          expected[0] = Number(
            zone(a).some((t) => tiles.includes(t) && colors[t] === 1),
          );
      } else if (k === 1) {
        const near = tiles.filter((u) => adj(a, u));
        check(
          a < 20 &&
            !tiles.includes(a) &&
            near.length >= 2 &&
            b === N &&
            c === N,
          "memory",
        );
        expected.splice(
          0,
          3,
          colors[a],
          near.filter((t) => colors[t] === colors[a]).length,
          near.length,
        );
      } else if (k === 2 || k === 6) {
        check(
          tiles.includes(a) && c === N && (k === 2 ? b === N : b <= 1),
          "investigation",
        );
        expected[0] = Number(k === 2 ? colors[a] === 0 : colors[a] !== 1);
      } else if (k === 3) {
        const all = [a, b, c].sort((x, y) => x - y),
          red = all.filter((t) => colors[t] === 1);
        check(
          new Set(all).size === 3 && all.every((t) => tiles.includes(t)),
          "sacrifice",
        );
        expected[0] = choice(seed, turn, "v2/owl", i, red.length ? red : all);
      } else if (k === 4) {
        check(
          a !== b && tiles.includes(a) && tiles.includes(b) && c === N,
          "forbidden targets",
        );
        forbidden[i] = [a, b];
        expected[0] = colors[a];
        expected[1] = colors[b];
      } else {
        check(a === N && b === N && c === N, "time targets");
        if (allBorrow) expected[0] = 0;
      }
      if (!allBorrow) s.credits[i] -= 2;
      if (k !== 5) check(equal(casts[i].slice(4), expected), "private result");
    } else check(equal(casts[i], blank(7)), "unused spell");
    const ranked = ranks[i].slice(0, tiles.length);
    if (!live.includes(i)) {
      check(ranks[i].every((x) => !x) && extra[i] === N, "inactive action");
      continue;
    }
    check(
      !ranks[i][20] &&
        equal(
          [...ranked].sort((a, b) => a - b),
          tiles,
        ) &&
        ranks[i].slice(tiles.length, 20).every((t) => t === N) &&
        !forbidden[i].includes(ranked[0]),
      "pin ranking",
    );
    if (has(automatic, i)) {
      const first = tiles.find((t) => !forbidden[i].includes(t))!;
      check(
        equal(ranked, [first, ...tiles.filter((t) => t !== first)]),
        "timeout pin",
      );
    }
    check(
      extra[i] === N || (k === 7 && !allBorrow && tiles.includes(extra[i])),
      "additional pin",
    );
    primary[i] = claim[i] = extra[i] === N ? ranked[0] : extra[i];
  }
  const retreat = live.filter(
    (i) =>
      primary.filter((t) => t === primary[i]).length > 1 && decide[i] !== 1,
  );
  const reserved = live
    .filter((i) => !retreat.includes(i))
    .map((i) => primary[i]);
  for (const i of seats) {
    const contested =
      live.includes(i) && primary.filter((t) => t === primary[i]).length > 1;
    check(decide[i] === N || (contested && decide[i] <= 1), "duel decision");
    if (!retreat.includes(i)) {
      check(replace[i] === N, "unexpected replacement");
      continue;
    }
    const legal = tiles.filter(
      (t) =>
        t !== primary[i] && !reserved.includes(t) && !forbidden[i].includes(t),
    );
    const v =
      replace[i] === N ? ranks[i].find((t) => legal.includes(t)) : replace[i];
    check(v !== undefined && legal.includes(v), "retreat destination");
    claim[i] = v;
  }
  const free = new Set(tiles),
    assigned = blank(6);
  const order = (domain: string) => (i: number, j: number) =>
    Buffer.compare(
      hash(domain, seed, Buffer.of(turn, i)),
      hash(domain, seed, Buffer.of(turn, j)),
    );
  for (const tile of tiles) {
    const group = live.filter((i) => claim[i] === tile);
    if (!group.length) continue;
    let win = group[0];
    if (group.length > 1) {
      for (const i of group) {
        const choices = hands[i]
          ? [1, 2, 3, 4, 5].filter((v) => has(hands[i], v - 1))
          : [0];
        const v = played[i] === N ? choices[0] : played[i];
        check(choices.includes(v), "spent or invalid sword");
        swords[i] = v;
        if (v) hands[i] &= ~(1 << (v - 1));
      }
      const high = Math.max(1, ...group.map((i) => swords[i]));
      const leaders = group
        .filter((i) => Math.max(1, swords[i]) === high)
        .sort(order("practice/sudden"));
      if (leaders.length > 1) leaders.forEach((i, j) => (sudden[i] = j + 1));
      win = leaders.at(-1)!;
    }
    assigned[win] = tile;
    free.delete(tile);
  }
  check(
    seats.every((i) => swords[i] !== N || played[i] === N),
    "unexpected sword",
  );
  for (const i of live
    .filter((i) => assigned[i] === N)
    .sort(order("practice/fallback"))) {
    const legal = ranks[i].filter(
      (t) => free.has(t) && !forbidden[i].includes(t),
    );
    const v = legal.find((t) => t !== primary[i]) ?? legal[0];
    check(v !== undefined, "fallback");
    assigned[i] = v;
    free.delete(v);
  }
  check(equal({ primary, claim, swords, sudden }, clash), "duel result");
  const survivors = live.filter((i) => colors[assigned[i]] !== 1);
  for (const i of live)
    if (casts[i][0] === 5) {
      const green = zone(casts[i][1]).filter(
        (t) => free.has(t) && colors[t] === 2,
      );
      const bloom =
        survivors.length > 1 && survivors.includes(i)
          ? green.length
            ? choice(seed, turn, "v2/bloom", i, green)
            : 20
          : N;
      check(equal(casts[i].slice(4), [bloom, N, N]), "moonflower");
    }
  return assigned;
}
