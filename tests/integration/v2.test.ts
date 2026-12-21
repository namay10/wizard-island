import { test } from "node:test";
import assert from "node:assert/strict";
import { MatchVM } from "./vm.ts";
import {
  state,
  slotOf,
  active,
  seats,
  rank,
  NONE,
  viewV2,
} from "../../packages/sdk/src/index.ts";
import { demoMove } from "../../apps/cli/src/autoplay.ts";
import { replay } from "../../packages/verifier/src/index.ts";

function move(
  m: MatchVM,
  i: number,
  op: number,
  data: number[],
  fail = false,
  signer = i,
) {
  const { turn, state: b } = m.game(),
    step = b[76];
  const args = Array(20).fill(op === 9 && step === 2 ? 0 : NONE);
  args.splice(0, data.length, ...data);
  m.call("play_v2", signer, { seat: i, turn, step, op, args }, fail);
}
function read(m: MatchVM, i: number) {
  const p = m.read(slotOf(m.vault, i), "Pocket"),
    g = m.game();
  return viewV2(g.state, p.turn === g.turn ? p.action : undefined);
}
function next(m: MatchVM, fail = false) {
  const g = m.game();
  m.call("advance_v2", 0, { turn: g.turn, step: g.state[76] }, fail);
}
function finalize(m: MatchVM) {
  m.call("finish_match");
  m.call("finalize_settlement");
  const v = m.lobby(),
    g = m.game(),
    r = replay(m.vault, v, g);
  assert.equal(g.outcomes.length, r.turns * 62);
  assert.equal(g.disclosure.length, 233 + r.turns * 220);
  assert.equal(g.disclosure[232], 2);
  for (const k of [232, 233 + 126, 233 + 193, 233 + 208]) {
    const disclosure = Buffer.from(g.disclosure);
    disclosure[k] ^= 1;
    assert.throws(() => replay(m.vault, v, { ...g, disclosure }));
  }
  for (const i of seats) m.call("claim_winnings", i);
  m.call("close_match");
  assert.equal(m.lobby().claimed, 63);
  assert.equal(Number(m.lobby().liability), 0);
  replay(m.vault, m.lobby(), m.game());
}

test("v2 six-wallet gameplay, selective disclosure, timers, replay and claims", async () => {
  const spells = new Set<number>(),
    stages = new Set<number>();
  for (let seed = 1; seed <= 9; seed++) {
    const m = new MatchVM(2);
    await m.prepare(seed);
    assert.deepEqual(state(m.game().state).credits, Array(6).fill(2));
    const rank0 = rank(0xfffff, [0]);
    move(m, 0, 9, rank0, true);
    m.advance(4);
    move(m, 0, 9, rank0, true, 1);
    next(m, true);
    m.call("resolve_turn", 0, { turn: 1 }, true);
    for (let n = 0; n < 75 && m.game().phase < 3; n++) {
      const g = m.game(),
        s = state(g.state),
        v = viewV2(g.state);
      stages.add(v.step);
      if (v.step <= 2 && s.turn > 1) m.advance(20);
      if (v.step === 1) assert.equal(new Set(v.offer).size, 3);
      if (v.step === 2) assert.equal(v.offer.length, 0);
      if (v.step === 7)
        for (const i of seats) {
          const p = read(m, i);
          assert.equal(
            p.pins.filter((t) => t < 20).length,
            active(v.required, i)
              ? seats.filter(
                  (j) => active(s.alive, j) && !active(v.required, j),
                ).length
              : 0,
          );
          assert.ok(v.primary.every((t) => t === NONE));
        }
      for (const i of seats.filter((i) => active(v.required, i))) {
        for (let j = 0; j < 3; j++) {
          const own = read(m, i);
          const [op, args] = demoMove(s, own, i);
          move(m, i, op, args);
          if (op < 8) {
            spells.add(op);
            move(m, i, op, args, true);
            assert.equal(read(m, i).spell, op);
            const shared = viewV2(m.game().state);
            assert.equal(shared.spell, NONE);
            assert.equal(shared.signals[i][0], op === 3 ? 3 : NONE);
            if (op === 4) move(m, i, 9, rank(s.intact, [args[0]]), true);
            if (op === 6) move(m, i, 9, rank(s.intact, [args[0]]), true);
          } else if (op === 8) assert.equal(read(m, i).signals[i][2], args[0]);
          else {
            move(m, i, op, args, true);
            break;
          }
        }
      }
      assert.equal(m.game().locked, v.required);
      next(m);
      m.call("advance_v2", 0, { turn: s.turn, step: v.step }, true);
    }
    finalize(m);
  }
  assert.deepEqual([...spells].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([...stages].sort(), [1, 2, 4, 5, 6, 7]);
});
test("v2 expires untouched turns, rejects late input and replays timeout fallbacks", async () => {
  const m = new MatchVM(2);
  await m.prepare(10);
  m.advance(34);
  move(m, 0, 9, rank(0xfffff, [0]), true);
  for (let i = 0; i < 80 && m.game().phase < 3; i++) {
    m.advance(90);
    next(m);
  }
  finalize(m);
});

test("unanimous Borrowed Time refunds every cast, reveals no pins and skips the extension", async () => {
  for (let seed = 1; seed <= 30; seed++) {
    const m = new MatchVM(2);
    await m.prepare(seed);
    if (!read(m, 0).offer.includes(7)) continue;
    m.advance(4);
    for (const i of seats) {
      move(m, i, 7, []);
      move(m, i, 9, rank(0xfffff, [i]));
    }
    next(m);
    const g = m.game(),
      s = state(g.state);
    assert.equal(s.turn, 2);
    for (const i of seats) {
      assert.equal(s.credits[i], active(s.alive, i) ? 3 : 2);
      assert.ok(read(m, i).pins.every((t) => t === NONE));
    }
    while (m.game().phase < 3) {
      m.advance(90);
      next(m);
    }
    finalize(m);
    return;
  }
  assert.fail("No Borrowed Time offer found");
});

test("session access is seat-bound, revocable and time limited in v2", async () => {
  const m = new MatchVM(2);
  await m.prepare(22);
  m.advance(4);
  const { Keypair } = await import("@solana/web3.js");
  const key = Keypair.generate();
  m.svm.airdrop(key.publicKey, 10_000_000n);
  m.players.push(key);
  const session = { seat: 0, session: key.publicKey };
  m.call("authorize_session", 1, session, true);
  m.call("authorize_session", 0, session);
  move(m, 1, 9, rank(0xfffff, [4]), true, 6);
  m.call("authorize_session", 0, {
    seat: 0,
    session: (await import("@solana/web3.js")).PublicKey.default,
  });
  move(m, 0, 9, rank(0xfffff, [4]), true, 6);
  m.call("authorize_session", 0, session);
  move(m, 0, 9, rank(0xfffff, [4]), false, 6);
  assert.equal(read(m, 0).ranking[0], 4);
  assert.equal(m.game().locked, 1);
  m.advance(661);
  move(m, 0, 9, rank(0xfffff, [4]), true, 6);
});

test("a reconnected nonzero seat restores secret choices, a spectator receives only the public view", async () => {
  const { Client } = await import("../../packages/sdk/src/index.ts");
  const { readLive } = await import("../../apps/web/src/model.ts");
  const { Keypair, PublicKey, Connection, SYSVAR_CLOCK_PUBKEY } =
    await import("@solana/web3.js");
  const m = new MatchVM(2);
  await m.prepare(19);
  m.advance(4);
  const seat = 3;
  for (let i = 0; i < 3; i++) {
    const [op, args] = demoMove(state(m.game().state), read(m, seat), seat);
    move(m, seat, op, args);
    if (op === 9) break;
  }
  const mock = (wallet: InstanceType<typeof Keypair>) => {
    const base = new Connection("http://127.0.0.1:18999");
    const er = new Connection("http://127.0.0.1:18999");
    const c = new Client(wallet, m.vault, base);
    const fetchAccount = (p: InstanceType<typeof PublicKey>) => {
      const a = m.svm.getAccount(p)!;
      return {
        data: Buffer.from(a.data),
        owner: a.owner,
        executable: false,
        lamports: Number(a.lamports),
        rentEpoch: 0,
      };
    };
    base.getAccountInfo = async (key) =>
      key.equals(m.arena)
        ? { ...fetchAccount(key), owner: PublicKey.default }
        : fetchAccount(key);
    er.getAccountInfo = async (key) => {
      if (key.equals(SYSVAR_CLOCK_PUBKEY)) {
        const delta = Buffer.alloc(40);
        delta.writeBigInt64LE(BigInt(Math.floor(Date.now() / 1000) + 12), 32);
        return { ...fetchAccount(m.arena), data: delta };
      }
      if (!key.equals(m.arena))
        assert.ok(
          wallet === m.players[seat] && key.equals(slotOf(m.vault, seat)),
        );
      return fetchAccount(key);
    };
    c.er = async () => er;
    return c;
  };
  const r = await readLive(mock(m.players[seat]));
  assert.equal(r.seat, seat);
  assert.deepEqual(r.snap!.arcana, read(m, seat));
  assert.equal(r.snap!.s.credits[seat], 0);
  assert.ok(
    Math.abs(Number(r.g.deadline) * 1000 - r.snap!.deadline - 12000) < 600,
  );
  const s = await readLive(mock(Keypair.generate()));
  assert.equal(s.seat, -1);
  assert.equal(s.snap!.arcana?.spell, NONE);
  assert.ok(s.snap!.arcana?.ranking.every((t) => t === NONE));
  assert.equal(s.snap!.s.credits[seat], 2);
  const other = mock(m.players[seat]);
  assert.deepEqual((await other.resume()).arcana, r.snap!.arcana);
  assert.deepEqual((await readLive(other, r.v)).snap!.arcana, r.snap!.arcana);
});
