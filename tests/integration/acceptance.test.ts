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
    new Uint8Array(engine.memory.buffer, engine.buffer(), 161);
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
      s = state(bytes().slice(32, 108));
      assert(s.turn <= 19);
    }
    assert.equal(
      s.earned.reduce((a, b) => a + b),
      6 * STAKE,
    );
  }
});
