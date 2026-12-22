import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { PublicKey } from "@solana/web3.js";
import {
  coder,
  outcome,
  active,
  intactTiles,
  STAKE,
  state,
  rank,
  moves,
} from "../../packages/sdk/src/index.ts";
import { replay } from "../../packages/verifier/src/index.ts";

test("the settled devnet fixtures cover the ten acceptance scenarios", () => {
  const seen = new Set<string>();
  for (const file of readdirSync("tests/fixtures").filter((s) =>
    s.endsWith(".json"),
  )) {
    const raw = JSON.parse(readFileSync("tests/fixtures/" + file, "utf8"));
    const v = coder.accounts.decode("Vault", Buffer.from(raw.vault, "base64"));
    const g = coder.accounts.decode("Arena", Buffer.from(raw.arena, "base64"));
    // This evidence matrix relies on the original 165-byte bidding records.
    if (g.version !== 1) continue;
    if (g.phase === 5) {
      if (v.claimed === 63 && v.due.every((x: any) => Number(x) === STAKE))
        seen.add("refund");
      continue;
    }
    const result = replay(new PublicKey(raw.id), v, g);
    if (v.claimed === 63 && result.unclaimed === 0) seen.add("claimed");
    let n = 6,
      remaining = 20,
      collapse = false,
      missing = 0,
      dead = 0;
    let paidSeat = -1;
    for (let i = 0; i < result.turns; i++) {
      const start = 274 + 165 * i;
      const o = outcome(g.outcomes.subarray(i * 38, i * 38 + 38));
      const automatic = g.disclosure[start + 126];
      if (missing & ~dead & ~automatic) seen.add("reconnected");
      missing |= automatic;
      const reds = intactTiles(o.red).length;
      if (i === 0) {
        if (!reds) seen.add("quiet");
        const submitted = Array.from(
          { length: 6 },
          (_, j) => g.disclosure[start + j * 21],
        );
        if (automatic === 0 && new Set(submitted).size === 1) {
          seen.add("contested");
          const winner = o.assigned.indexOf(submitted[0]);
          if (g.disclosure[start + winner * 21 + 20] > 0) paidSeat = winner;
        }
      }
      if (collapse && reds > 1) seen.add("waves");
      if (collapse && o.eliminated & o.paid && o.share > 0)
        seen.add("green victim");
      if (collapse && n === 2 && o.tied && i === result.turns - 1)
        seen.add("final tie");
      n -= reds;
      remaining -= intactTiles(o.spent).length;
      dead |= o.eliminated;
      if (n === 1 && !collapse) seen.add("landing");
      if (n > 1 && remaining <= 2 * n - 1) {
        collapse = true;
        if (paidSeat >= 0 && !(dead & (1 << paidSeat)))
          seen.add("mixed credits");
      }
    }
  }
  for (const scenario of [
    "landing",
    "quiet",
    "contested",
    "mixed credits",
    "waves",
    "green victim",
    "reconnected",
    "final tie",
    "refund",
    "claimed",
  ])
    assert(seen.has(scenario), "Missing devnet evidence for " + scenario);
});

test("browser engine plays 100 complete matches with legal moves and fatigue", async () => {
  const { instance } = await WebAssembly.instantiate(
    readFileSync("apps/web/public/practice.wasm"),
    {},
  );
  const engine = instance.exports as unknown as {
    buffer(): number;
    play(op: number): number;
    memory: WebAssembly.Memory;
  };
  const bytes = () =>
    new Uint8Array(engine.memory.buffer, engine.buffer(), 201);
  for (let game = 1; game <= 100; game++) {
    bytes().fill(game, 0, 32);
    assert.equal(engine.play(0), 0);
    bytes()[0] = 6;
    assert.equal(engine.play(1), 0);
    assert.equal(engine.play(1), 1);
    let s = state(bytes().slice(32, 108));
    while (s.phase !== 3) {
      const action = Array(21).fill(0);
      if (active(s.alive, 0)) {
        if (s.phase === 1) action.splice(0, 20, ...rank(s.intact, []));
        else {
          const legal = moves(s.pos[0], active(s.stayed, 0), s.intact, 0);
          const { dest, target } = legal[game % legal.length];
          action[0] = dest;
          action[1] = target;
        }
      }
      bytes().set(action);
      assert.equal(engine.play(2), 0);
      // A contested lock can request a decision, a replacement and a sword.
      const before = s;
      for (let step = 0; bytes()[161]; step++) {
        assert(step < 3);
        const stage = bytes()[161];
        assert([4, 5, 6].includes(stage));
        assert.deepEqual(state(bytes().slice(32, 108)), before);
        bytes()[0] = stage === 4 ? game % 2 : 255;
        assert.equal(engine.play(stage), 0);
      }
      s = state(bytes().slice(32, 108));
      assert.equal(s.turn, before.turn + 1);
      for (let seat = 0; seat < 6; seat++) {
        assert.equal(
          s.credits[seat],
          Math.min(5, before.credits[seat] + Number(active(s.alive, seat))),
        );
      }
      if (before.phase === 1) {
        const assigned = intactTiles(before.alive).map((i) => bytes()[115 + i]);
        assert.equal(new Set(assigned).size, assigned.length);
        assert(assigned.every((t) => active(before.intact, t)));
      }
      assert(s.turn <= 19);
    }
    assert.equal(
      s.earned.reduce((a, b) => a + b),
      6 * STAKE,
    );
  }
});

test("Practice rejects stale or illegal decisions without changing the clock state, inventory or balance", async () => {
  const { instance } = await WebAssembly.instantiate(
    readFileSync("apps/web/public/practice.wasm"),
    {},
  );
  const game = instance.exports as unknown as {
    buffer(): number;
    play(op: number): number;
    memory: WebAssembly.Memory;
  };
  const view = () => new Uint8Array(game.memory.buffer, game.buffer(), 201);
  function play(op: number, data: number[], valid = true) {
    const before = view().slice(32);
    view().set(data);
    assert.equal(game.play(op), valid ? 0 : 1);
    if (!valid) assert.deepEqual(view().slice(32), before);
    return view().slice();
  }
  const fresh = () => play(0, Array(32).fill(21));
  const start = fresh(),
    tiles = rank(state(start.slice(32, 108)).intact, [4, 10]);
  assert.deepEqual([...start.slice(39, 45)], Array(6).fill(2));
  assert.equal(start[199], 2);
  assert.equal(start[200], 5);
  play(2, [...tiles, 1], false);
  play(1, [19], false);
  assert.equal(play(1, [6])[39], 0);
  play(1, [6], false);
  const conflict = play(2, [...tiles, 0]);
  assert.equal(conflict[161], 4);
  assert(conflict.slice(175, 193).every((x) => x === 255));
  play(2, [...tiles, 0], false);
  play(3, [], false);
  play(4, [2], false);
  play(6, [5], false);
  assert.equal(play(4, [1])[161], 6);
  play(4, [0], false);
  play(6, [0], false);
  play(6, [6], false);
  const paid = play(6, [5]);
  play(6, [5], false);
  assert.equal(paid[161], 0);
  assert.equal(paid[169], 15);
  assert.equal(paid[39], 1);
  assert.equal(fresh()[169], 31);
  play(2, [...tiles, 0]);
  play(4, [1]);
  const saved = play(6, [5]);
  assert.equal(saved[39], 3);
  assert.deepEqual(paid.slice(115, 153), saved.slice(115, 153));
  assert.deepEqual(paid.slice(169, 199), saved.slice(169, 199));
  fresh();
  play(2, [...tiles, 0]);
  assert.equal(play(4, [0])[161], 5);
  play(5, [4], false);
  play(5, [20], false);
  assert.equal(play(5, [255])[115], 10);
});

test("Practice v4 finishes 2,048 timeout games, including forced detonations and shared outcomes", async () => {
  const module = await WebAssembly.compile(
    readFileSync("apps/web/public/practice.wasm"),
  );
  let collapse = 0,
    shared = 0,
    automatic = 0,
    landingTies = 0,
    longest = 0;
  for (let seed = 0; seed < 2048; seed++) {
    const engine = (await WebAssembly.instantiate(module))
      .exports as unknown as {
      buffer(): number;
      play_v2(op: number): number;
      memory: WebAssembly.Memory;
    };
    const bytes = () => Buffer.from(engine.memory.buffer, engine.buffer(), 704);
    bytes().fill(0, 0, 32).writeUInt32LE(seed, 0);
    assert.equal(engine.play_v2(0), 0);
    assert.equal(bytes()[683], 1);
    let entered = false;
    for (let step = 0; bytes()[32] !== 3; step++) {
      assert(step < 128, "timeout loop on seed " + seed);
      const view = bytes(),
        phase = view[32],
        op = view[277];
      if (phase === 2) {
        entered = true;
        assert(op === 8 || op === 9, "unexpected legacy duel");
      }
      // Seat zero lets its clock expire. The five practice bots play normally.
      view.fill(255, 0, 32);
      assert.equal(
        engine.play_v2(op <= 2 ? 3 : op),
        0,
        "stalled on seed " + seed,
      );
      if (phase === 2 && op === 9) {
        const data = bytes(),
          round = outcome(data.subarray(115, 153));
        for (let k = 0; k < 5; k++) {
          const tile = data[646 + k * 3],
            reason = data[648 + k * 3];
          if (tile < 20 && !round.assigned.includes(tile)) automatic++;
          if (reason === 7) landingTies++;
        }
      }
    }
    const result = state(bytes().subarray(32, 108));
    const winners = intactTiles(result.alive);
    assert(winners.length === 1 || winners.length === 2);
    assert.equal(result.pot, 0);
    assert.equal(
      result.earned.reduce((sum, value) => sum + value, 0),
      6 * STAKE,
    );
    if (winners.length === 2) shared++;
    if (entered) collapse++;
    longest = Math.max(longest, result.turn - 1);
  }
  assert(collapse > shared && shared > 0 && automatic > 0 && landingTies > 0);
  console.log("Practice timeout sample", {
    collapse,
    shared,
    automatic,
    landingTies,
    longest,
  });
});
