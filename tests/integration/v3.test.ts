import { PublicKey } from "@solana/web3.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { MatchVM } from "./vm.ts";
import {
  V3,
  V4,
  PROGRAM,
  instruction,
  deriveVault,
  active,
  state,
  viewV2,
  seconds,
  slotOf,
  seats,
} from "../../packages/sdk/src/index.ts";
import { demoMove } from "../../apps/cli/src/autoplay.ts";
import { replay } from "../../packages/verifier/src/index.ts";

async function finish(
  seed: number,
  idle: boolean,
  coverage: Set<number>,
  group = false,
  version = 3,
) {
  const vm = new MatchVM(
    version,
    version === 4 && process.env.V4_RELEASE === "1"
      ? V4
      : version === 3 && process.env.V3_RELEASE === "1"
        ? V3
        : undefined,
  );
  if (vm.program.equals(V4)) {
    assert.equal(vm.lobby().version, 4);
    const config = vm.read(
      PublicKey.findProgramAddressSync([Buffer.from("config")], V4)[0],
      "GameConfig",
    );
    assert.equal(config.version, 4);
    assert.equal(config.demo_ties, false);
    for (const name of ["create_match", "create_v2", "create_v3"] as const) {
      const vault = deriveVault(vm.players[0].publicKey, 2n, V4);
      vm.call(name, 0, { nonce: 2n }, true, (ix) => {
        ix.keys = instruction(
          name,
          vm.players[0].publicKey,
          vault,
          { nonce: 2n },
          V4,
        ).keys;
      });
      assert(!vm.svm.getAccount(vault));
    }
  }
  if (vm.program.equals(V3)) {
    const delegate = instruction(
      "delegate_match",
      vm.players[0].publicKey,
      vm.vault,
      {},
      V3,
    );
    assert(delegate.keys.some((m) => m.pubkey.equals(V3)));
    assert(!delegate.keys.some((m) => m.pubkey.equals(PROGRAM)));
    vm.call("create_v2", 0, { nonce: 2n }, true, (ix) => {
      const vault = deriveVault(vm.players[0].publicKey, 2n, V3);
      ix.keys = instruction(
        "create_v2",
        vm.players[0].publicKey,
        vault,
        { nonce: 2n },
        V3,
      ).keys;
    });
  }
  await vm.prepare(seed);
  for (let j = 0; j < 128 && vm.game().phase < 3; j++) {
    const g = vm.game(),
      s = state(g.state),
      v = viewV2(g.state),
      step = v.step;
    coverage.add(step);
    const args = { turn: s.turn, step };
    assert.equal(g.version, version);
    assert.equal(g.state.length, 220);
    vm.advance(
      Number(g.deadline) -
        Number(vm.svm.getClock().unixTimestamp) -
        seconds(step),
    );
    if (!idle) {
      for (const i of seats.filter((i) => active(v.required, i))) {
        for (let k = 0; k < 3; k++) {
          const pocket = () =>
            vm.read(slotOf(vm.vault, i, vm.program), "Pocket");
          const p = pocket(),
            own = viewV2(g.state, p.turn === s.turn ? p.action : undefined);
          const [op, input] = demoMove(s, own, i, group);
          const data = Array(20).fill(255);
          data.splice(0, input.length, ...input);
          if (version === 4 && step === 8)
            data[1] = Array.from({ length: 20 }, (_, k) => k).find((t) =>
              active(s.intact, t),
            )!;
          const payload = { ...args, op, args: data, seat: i };
          const prior = vm.game().state;
          vm.call("play_v2", i, payload);
          if (step >= 8) {
            const after = vm.game();
            assert.deepEqual(prior.subarray(79), after.state.subarray(79));
            assert.deepEqual(
              prior.subarray(0, 78),
              after.state.subarray(0, 78),
            );
            assert.equal(
              viewV2(after.state, pocket().action).storm!.choice,
              input[0],
            );
            if (version === 4 && step === 8)
              assert.equal(
                viewV2(after.state, pocket().action).ranking[0],
                data[1],
              );
            vm.call("play_v2", i, payload, true);
            vm.call(
              "play_v2",
              i,
              { ...payload, step: step === 8 ? 9 : 8 },
              true,
            );
          }
          if (op >= 9) break;
        }
      }
    } else {
      vm.advance(seconds(step));
      if (step >= 8) {
        const i = seats.find((i) => active(v.required, i))!;
        const [, input] = demoMove(s, v, i);
        vm.call(
          "play_v2",
          i,
          {
            ...args,
            seat: i,
            op: 10,
            args: [input[0], ...Array(19).fill(255)],
          },
          true,
        );
      }
    }
    vm.call("advance_v2", 0, args);
    if (step >= 8) vm.call("advance_v2", 0, args, true);
  }
  assert.equal(vm.game().phase, 3);
  vm.call("finish_match");
  vm.call("finalize_settlement");
  const g = vm.game();
  assert.equal(g.outcomes.length, (g.turn - 1) * 105);
  for (const i of seats) vm.call("claim_winnings", i);
  vm.call("close_match");
  const vault = vm.lobby();
  assert.equal(Number(vault.liability), 0);
  assert(vm.peakUnits > 0 && vm.peakUnits <= 200000);
  return { id: vm.vault, vault, g, units: vm.peakUnits };
}
test("v3 six seats, private decisions, complete timeouts, claim conservation", async () => {
  const coverage = new Set<number>();
  for (const idle of [true, false])
    for (let seed = 1; seed <= 16; seed++) {
      const { id, vault, g } = await finish(seed, idle, coverage);
      assert.equal(replay(id, vault, g).turns, g.turn - 1);
      for (const offset of [
        62,
        105 * (g.turn - 2) + 67,
        g.outcomes.length - 1,
      ]) {
        const outcomes = Buffer.from(g.outcomes);
        outcomes[offset] ^= 1;
        assert.throws(() => replay(id, vault, { ...g, outcomes }));
      }
      const pending = Buffer.from(g.state);
      pending[214] = 0;
      assert.throws(() => replay(id, vault, { ...g, state: pending }));
      const disclosure = Buffer.from(g.disclosure);
      disclosure[disclosure.length - 220 + 174] ^= 64;
      assert.throws(() => replay(id, vault, { ...g, disclosure }));
    }

  for (const step of [1, 8, 9, 10, 11, 12, 13, 14, 15])
    assert(coverage.has(step));
});

test("shared movement trial, Hold and deliberate ties replay from public evidence", async () => {
  const coverage = new Set<number>();
  let hold = false,
    peakUnits = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { id, vault, g, units } = await finish(seed, false, coverage, true);
    peakUnits = Math.max(peakUnits, units);
    assert.equal(replay(id, vault, g).unclaimed, 0);
    for (let at = 0; at < g.outcomes.length; at += 105)
      if (g.outcomes.readUInt32LE(at + 14) === 0) hold = true;
  }
  console.log("Shared movement peak compute units", peakUnits);
  assert(hold);
  assert(coverage.has(10));
});

test("a delayed keeper can resume Collapse after session expiry and the wallet can still smash", async () => {
  const { Keypair } = await import("@solana/web3.js");
  for (let seed = 1; seed <= 16; seed++) {
    const vm = new MatchVM(3, process.env.V3_RELEASE === "1" ? V3 : undefined);
    await vm.prepare(seed);
    while (vm.game().phase === 1) {
      const g = vm.game();
      vm.advance(90);
      vm.call("advance_v2", 0, { turn: g.turn, step: viewV2(g.state).step });
    }
    const g = vm.game(),
      move = viewV2(g.state);
    if (move.step !== 8) continue;
    const seat = seats.find((i) => active(move.required, i))!;
    const signer = Keypair.generate();
    vm.players.push(signer);
    vm.svm.airdrop(signer.publicKey, 10_000_000n);
    const payload = (v: typeof move, b: Buffer) => {
      const [, args] = demoMove(state(b), v, seat);
      return {
        seat,
        turn: g.turn,
        step: v.step,
        op: 10,
        args: [args[0], ...Array(19).fill(255)],
      };
    };
    vm.call("authorize_session", seat, { seat, session: signer.publicKey });
    vm.advance(
      Number(g.deadline) - Number(vm.svm.getClock().unixTimestamp) - seconds(8),
    );
    vm.call("play_v2", 6, payload(move, g.state));
    const pocket = () => vm.read(slotOf(vm.vault, seat, vm.program), "Pocket");
    const previous = pocket();
    vm.advance(661);
    vm.call("advance_v2", 0, { turn: g.turn, step: 8 });
    const next = vm.game(),
      smash = viewV2(next.state);
    assert.equal(smash.step, 9);
    assert.equal(smash.storm!.report.to[seat], previous.action[55]);
    assert.equal(viewV2(next.state, previous.action).storm!.choice, 255);
    const action = payload(smash, next.state);
    // Arrival animation time is reserved even after a late advance.
    vm.call("play_v2", seat, action, true);
    vm.advance(2);
    vm.call("play_v2", 6, action, true);
    vm.call("play_v2", seat, action);
    assert.equal(pocket().action[55], action.args[0]);
    assert.equal(vm.game().locked, 1 << seat);
    return;
  }
  assert.fail("Expected an ordinary Collapse turn");
});

test("Guardians private marks, automatic waves and shared prize replay in six-wallet games", async () => {
  const seen = new Set<number>();
  let shared = 0;
  for (let seed = 1; seed <= 26; seed++) {
    const { id, vault, g } = await finish(seed, seed % 3 === 0, seen, true, 4);
    const verified = replay(id, vault, g);
    if (verified.champions.length === 2) shared++;
    assert.equal(verified.unclaimed, 0);
    const disclosure = Buffer.from(g.disclosure);
    disclosure[233 + 220 * (g.turn - 2) + 174] ^= 128;
    assert.throws(() => replay(id, vault, { ...g, disclosure }));
  }
  assert(
    shared > 0 && shared < 26,
    "exercise both solo and shared settlements",
  );
  assert(seen.has(8) && seen.has(9) && !seen.has(10));
});
