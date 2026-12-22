import { CollapseReplay } from "./collapse.ts";
// Independent replay. Only byte decoding, addresses and SHA-256 are shared with the client.
import { landingV2 } from "./v2.ts";
import { PublicKey, Connection } from "@solana/web3.js";
import {
  hash,
  LEGACY,
  PROGRAM,
  V3,
  V4,
  viewV2,
  account,
  arenaOf,
  deriveVault,
  outcome,
  radar,
  state,
} from "../../sdk/src/index.ts";
import { Buffer } from "buffer";
function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const indices = [0, 1, 2, 3, 4, 5],
  cells = Array.from({ length: 20 }, (_, i) => i),
  stake = 10_000_000;
const has = (mask: number, t: number) => !!(mask & (1 << t));
const bits = (mask: number) => cells.filter((t) => has(mask, t));
const u32 = (x: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(x);
  return b;
};
function ensure(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason);
}
function dist(a: number, b: number) {
  let best = Infinity;
  for (const x of [-5, 0, 5])
    for (const y of [-4, 0, 4])
      best = Math.min(
        best,
        ((a % 5) - (b % 5) + x) ** 2 + (((a / 5) | 0) - ((b / 5) | 0) + y) ** 2,
      );
  return best;
}
export function generate(seed: Buffer) {
  const colors: number[] = cells.map((i) => (i < 5 ? 1 : i < 9 ? 2 : 0));
  let counter = 0;
  for (let n = 20; n > 1; n--) {
    let value;
    do {
      value = hash("wizard/shuffle", seed, u32(counter++)).readUInt32LE();
    } while (value < 2 ** 32 % n);
    const j = value % n;
    [colors[n - 1], colors[j]] = [colors[j], colors[n - 1]];
  }
  const mask = (c: number) =>
    colors.reduce<number>((m, v, t) => m + (v === c ? 2 ** t : 0), 0);
  const red = mask(1),
    green = mask(2);
  return {
    colors,
    red,
    green,
    commitment: hash(
      "wizard/board",
      hash("wizard/salt", seed),
      u32(red),
      u32(green),
    ),
  };
}
export function replay(id: PublicKey, v: any, g: any) {
  const v3 = g.version === 3 || g.version === 4,
    storm = new CollapseReplay(g.version === 4),
    modern = v3 || g.version === 2,
    hands = indices.map(() => 31),
    offers: number[][] = [];
  const data = Buffer.from(g.disclosure),
    publicOut = Buffer.from(g.outcomes);
  ensure(
    (modern || g.version === 1) &&
      g.version === v.version &&
      g.phase === 4 &&
      [6, 7].includes(v.stage) &&
      v.count === 6,
    "Unsettled or unsupported match",
  );
  ensure(
    g.vault.equals(id) &&
      (deriveVault(v.creator, BigInt(v.nonce.toString())).equals(id) ||
        (g.version === 4 &&
          deriveVault(v.creator, BigInt(v.nonce.toString()), V4).equals(id)) ||
        (g.version === 3 &&
          deriveVault(v.creator, BigInt(v.nonce.toString()), V3).equals(id)) ||
        (!modern &&
          deriveVault(v.creator, BigInt(v.nonce.toString()), LEGACY).equals(
            id,
          ))),
    "Match binding",
  );
  ensure(
    new Set(v.players.map(String)).size === 6 &&
      same(g.players, v.players) &&
      same(v.commitments, g.commitments) &&
      same(v.vrf, g.vrf),
    "Roster or callback mismatch",
  );
  const turns = g.turn - 1;
  // Original v2 transcripts begin the first turn immediately after the board.
  // Newly initialized v2 boards prefix the history with their opening balance.
  const hasOpeningBalance = modern && data.length === 233 + 220 * turns;
  const historyStart = modern ? (hasOpeningBalance ? 233 : 232) : 274;
  if (v3) ensure(hasOpeningBalance && g.state.length === 220, "Rules 3 format");
  if (hasOpeningBalance) ensure(data[232] === 2, "Invalid opening balance");
  ensure(
    turns >= 1 &&
      turns <= 18 &&
      data.length === historyStart + (modern ? 220 : 165) * turns &&
      publicOut.length === (v3 ? 105 : modern ? 62 : 38) * turns,
    "Transcript length",
  );
  const secrets = indices.map((i) => data.subarray(i * 32, i * 32 + 32));
  for (const i of indices)
    ensure(
      hash(
        "wizard/join",
        Buffer.of(1),
        id.toBuffer(),
        v.players[i].toBuffer(),
        secrets[i],
      ).equals(Buffer.from(v.commitments[i])),
      "Secret mismatch at seat " + i,
    );
  const seed = hash(
    "wizard/seed",
    Buffer.of(1),
    id.toBuffer(),
    Buffer.from(v.vrf),
    ...secrets,
  );
  const board = generate(seed);
  ensure(
    seed.equals(data.subarray(192, 224)) &&
      board.red === data.readUInt32LE(224) &&
      board.green === data.readUInt32LE(228) &&
      board.commitment.equals(Buffer.from(g.board_hash)),
    "Board commitment mismatch",
  );
  const scans = indices.map((i) =>
    radar(modern ? Buffer.alloc(7) : data.subarray(232 + i * 7, 239 + i * 7)),
  );
  const s = {
    phase: 1,
    turn: 1,
    alive: 63,
    intact: 1048575,
    credits: indices.map(() => (hasOpeningBalance ? data[232] : 3)),
    pos: indices.map(() => 255),
    stayed: 0,
    pot: 0,
    earned: indices.map(() => 0),
  };
  let tieCount = 0;
  for (const scan of scans)
    ensure(
      scan.turn <= turns &&
        (scan.turn !== 0 || (!scan.found && !scan.intact && !scan.origin)),
      "Invalid scan turn",
    );
  for (let turn = 1; turn <= turns; turn++) {
    const check = (ok: unknown, msg: string) =>
      ensure(ok, "Turn " + turn + " — " + msg);
    check(s.phase !== 3, "play after victory");
    const at = historyStart + (modern ? 220 : 165) * (turn - 1),
      auto = data[at + (modern ? 192 : 126)];
    const publicAt = (turn - 1) * (v3 ? 105 : modern ? 62 : 38);
    const inStorm = v3 && s.phase === 2;
    const assigned =
      modern && !inStorm
        ? landingV2(
            data.subarray(at, at + 220),
            publicOut.subarray(publicAt, publicAt + 62),
            s,
            board.colors,
            seed,
            hands,
            offers,
          )
        : [];
    const live = indices.filter((i) => has(s.alive, i));
    check(!(auto & ~s.alive), "timeout on inactive seat");
    const actions = indices.map((i) => [
      ...data.subarray(at + 21 * i, at + 21 * i + 21),
    ]);
    const o = {
      assigned: indices.map(() => 255),
      red: 0,
      green: 0,
      spent: 0,
      eliminated: 0,
      paid: 0,
      share: 0,
      tied: 0,
      victims: indices.map(() => 255),
    };
    const priority = (i: number, t: number, kind = "bid") =>
      hash("wizard/" + kind, seed, Buffer.of(turn, t, i));
    const order =
      (t: number, kind = "bid") =>
      (i: number, j: number) =>
        Buffer.compare(priority(i, t, kind), priority(j, t, kind));
    for (const i of indices) {
      const scan = scans[i];
      if (scan.turn === turn)
        check(
          live.includes(i) &&
            scan.origin < 15 &&
            scan.origin % 5 < 4 &&
            scan.intact === s.intact &&
            scan.found === !!(board.red & s.intact & (99 << scan.origin)),
          "Radar seat " + i,
        );
      if (!live.includes(i))
        check(
          actions[i].every((v) => !v),
          "action by eliminated player",
        );
    }
    if (s.phase === 1) {
      if (modern) {
        o.assigned = assigned;
      } else {
        const legal = bits(s.intact),
          free = new Set(legal);
        for (const i of live) {
          const a = actions[i],
            ranked = a.slice(0, legal.length);
          check(
            a[20] <= s.credits[i] &&
              same(
                [...ranked].sort((a, b) => a - b),
                legal,
              ) &&
              a.slice(legal.length, 20).every((t) => t === 255),
            "bid or ranking",
          );
          if (has(auto, i))
            check(!a[20] && same(ranked, legal), "automatic ranking");
        }
        for (const t of legal) {
          const bids = live.filter((i) => actions[i][0] === t);
          if (!bids.length) continue;
          const win = bids.sort(
            (i, j) => actions[j][20] - actions[i][20] || order(t)(j, i),
          )[0];
          if (bids.length > 1) s.credits[win] -= actions[win][20];
          o.assigned[win] = t;
          free.delete(t);
        }
        for (const i of live
          .filter((i) => o.assigned[i] === 255)
          .sort(order(255))) {
          const t = actions[i].slice(0, 20).find((t) => free.has(t))!;
          check(t !== undefined, "fallback");
          o.assigned[i] = t;
          free.delete(t);
        }
      }
      for (const i of live) {
        const t = o.assigned[i];
        s.pos[i] = t;
        o.spent |= 1 << t;
        if (has(board.red, t)) {
          o.eliminated |= 1 << i;
          o.victims[i] = t;
        }
        if (has(board.green, t)) o.paid |= 1 << i;
      }
      if (v3)
        storm.landing(
          data.subarray(at, at + 220),
          publicOut.subarray(publicAt + 62, publicAt + 105),
        );
    } else if (inStorm) {
      storm.resolve(
        s,
        o,
        data.subarray(at, at + 220),
        publicOut.subarray(publicAt, publicAt + 105),
        board.red,
        board.green,
      );
    } else {
      const stayed = s.stayed;
      s.stayed = 0;
      for (const i of live) {
        const [d, t, ...rest] = actions[i],
          from = s.pos[i];
        const valid = (dest: number) =>
          dest < 20 &&
          dist(from, dest) <= 2 &&
          (!has(stayed, i) || from !== dest);
        check(rest.every((v) => !v) && valid(d), "movement");
        if (has(auto, i)) {
          const first = cells.find(
            (x) => valid(x) && bits(s.intact).some((y) => dist(x, y) <= 4),
          );
          check(
            first === d && bits(s.intact).find((y) => dist(d, y) <= 4) === t,
            "automatic smash",
          );
        }
        if (from === d) s.stayed |= 1 << i;
        s.pos[i] = d;
        o.assigned[i] = t;
        if (t === 255) {
          check(s.credits[i] > 0, "hold overspend");
          s.credits[i]--;
        } else {
          check(t < 20 && has(s.intact, t) && dist(d, t) <= 4, "illegal smash");
          o.spent |= 1 << t;
          if (has(board.green, t)) o.paid |= 1 << i;
        }
      }
      const waves = bits(board.red & o.spent);
      while (waves.length) {
        const pairs = waves
          .flatMap((t) =>
            live
              .filter((i) => !has(o.eliminated, i))
              .map((i) => ({ i, t, d: dist(s.pos[i], t) })),
          )
          .sort((a, b) => a.d - b.d || a.t - b.t);
        const { d, t } = pairs[0],
          tied = pairs.filter((p) => p.d === d && p.t === t).map((p) => p.i);
        if (tied.length > 1) {
          o.tied |= 1 << t;
          tieCount++;
        }
        const victim = tied.sort(order(t, "demo-tie"))[0];
        o.eliminated |= 1 << victim;
        o.victims[victim] = t;
        waves.splice(waves.indexOf(t), 1);
      }
    }
    o.red = o.spent & board.red;
    o.green = o.spent & board.green;
    s.alive &= ~o.eliminated;
    s.intact &= ~o.spent;
    s.pot += stake * bits(o.eliminated).length;
    if (o.paid) {
      const n = bits(o.paid).length;
      o.share = Math.floor(s.pot / n);
      s.pot %= n;
      for (const i of bits(o.paid)) s.earned[i] += o.share;
    }
    const alive = bits(s.alive);
    check(
      bits(s.intact & board.red).length ===
        alive.length - 1 - Number(storm.shared),
      "red invariant",
    );
    if (storm.shared) {
      check(alive.length === 2 && inStorm, "shared guardians");
      const [first, second] = [...alive].sort(
        (a, b) => s.pos[a] - s.pos[b] || a - b,
      );
      s.earned[first] += stake + Math.ceil(s.pot / 2);
      s.earned[second] += stake + Math.floor(s.pot / 2);
      s.pot = 0;
      s.phase = 3;
    } else if (alive.length === 1) {
      s.earned[alive[0]] += stake + s.pot;
      s.pot = 0;
      s.phase = 3;
    } else if (bits(s.intact & ~board.red).length <= alive.length) s.phase = 2;
    if (modern && !inStorm)
      for (const i of alive) s.credits[i] = Math.min(5, s.credits[i] + 1);
    s.turn++;
    check(
      (modern || same(o, outcome(data.subarray(at + 127, at + 165)))) &&
        same(o, outcome(publicOut.subarray(publicAt, publicAt + 38))),
      "outcome mismatch",
    );
  }
  if (modern) {
    if (v3) storm.finished(g.state);
    const end = viewV2(g.state);
    ensure(
      same(end.hands, hands) &&
        end.step === 3 &&
        end.required === s.alive &&
        end.retreat === 0 &&
        g.locked === 0 &&
        Buffer.from(g.state)
          .subarray(79, 82)
          .every((x) => x === 255) &&
        Buffer.from(g.state)
          .subarray(88, 124)
          .every((x) => x === 255) &&
        end.ready === 0,
      "Final inventory",
    );
  }
  ensure(
    s.phase === 3 &&
      same(state(g.state), s) &&
      same(v.due.map(Number), s.earned),
    "Final balances or state",
  );
  const outstanding = s.earned.reduce(
    (a, x, i) => a + (has(v.claimed, i) ? 0 : x),
    0,
  );
  ensure(
    outstanding === Number(v.liability) &&
      s.earned.reduce((a, b) => a + b, 0) === 6 * stake,
    "Outstanding liability",
  );
  return {
    vault: id.toBase58(),
    turns,
    champion: storm.shared ? null : bits(s.alive)[0],
    champions: bits(s.alive),
    lamports: s.earned,
    unclaimed: outstanding,
    board: board.colors.map((c) => ["grey", "red", "green"][c]),
    demoTies: tieCount,
  };
}
export async function verify(conn: Connection, id: PublicKey) {
  const accountInfo = await conn.getAccountInfo(id);
  const program = accountInfo?.owner.equals(V4)
    ? V4
    : accountInfo?.owner.equals(V3)
      ? V3
      : accountInfo?.owner.equals(LEGACY)
        ? LEGACY
        : PROGRAM;
  const [v, g] = await Promise.all([
    account(conn, id, "Vault", program),
    account(conn, arenaOf(id, program), "Arena", program),
  ]);
  if (program.equals(V4))
    ensure(v.version === 4 && g.version === 4, "Wrong release");
  return replay(id, v, g);
}
