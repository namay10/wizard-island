import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PublicKey } from "@solana/web3.js";
import { coder, STAKE } from "../../packages/sdk/src/index.ts";
import { replay } from "../../packages/verifier/src/index.ts";

import { report3 } from "../../packages/sdk/src/collapse.ts";
const finalMatch = "DWfaGiMxyqhgA8TVRWVtKj7XXxZCxAH99jRQwkTaQ7my";
const matches = [
  {
    id: finalMatch,
    turns: 7,
    winner: 2,
    payouts: [0, 0, 6, 0, 0, 0],
  },
  {
    id: "Bhzk8CJZoMAoy85gVxtMEVVZ45GZDjphKVUemNebogvm",
    turns: 5,
    winner: 2,
    payouts: [0, 0, 4, 0, 0, 2],
  },
  {
    id: "BftUHC82NTWMFpvRgiBWGXthAJshJi1HFojZLoPSwZYi",
    turns: 4,
    winner: 5,
    payouts: [0, 0, 1, 0, 2, 3],
  },
  {
    id: "GwdSxDFvZCJ7Jo6N89o3GWBPcm24jLhL2crnrWYHZsaU",
    turns: 5,
    winner: 3,
    payouts: [0, 0, 0, 6, 0, 0],
  },
];

function closedMatch(id: string) {
  const fixture = JSON.parse(
    readFileSync("tests/fixtures/" + id + ".json", "utf8"),
  );
  const vault = coder.accounts.decode(
    "Vault",
    Buffer.from(fixture.vault, "base64"),
  );
  const arena = coder.accounts.decode(
    "Arena",
    Buffer.from(fixture.arena, "base64"),
  );
  assert.equal(fixture.id, id);
  assert.equal(vault.version, 4);
  assert.equal(arena.version, 4);
  assert.equal(vault.stage, 7);
  assert.equal(vault.claimed, 63);
  assert.equal(Number(vault.liability), 0);
  return { vault, arena };
}

test("closed v4 Devnet matches replay with the claimed amounts", () => {
  for (const { id, turns, winner, payouts } of matches) {
    const { vault, arena } = closedMatch(id);
    const verified = replay(new PublicKey(id), vault, arena);
    assert.deepEqual(verified.champions, [winner]);
    assert.equal(verified.turns, turns);
    assert.equal(verified.unclaimed, 0);
    assert.deepEqual(
      verified.lamports,
      payouts.map((n) => n * STAKE),
    );
    assert.deepEqual(vault.due.map(Number), verified.lamports);
  }
});

test("the recorded final curse spared the wizard who predicted E4", () => {
  const { arena } = closedMatch(finalMatch);
  const last = report3(arena.outcomes.subarray(-43));
  assert.deepEqual(last.to.slice(2, 4), [16, 16]);
  assert.deepEqual(last.claims.slice(2, 4), [19, 18]);
  assert.deepEqual(last.waves, [[19, 3, 5]]);
});

test("an expired v4 Devnet setup returned each full deposit", () => {
  const { vault, arena } = closedMatch(
    "8n5z4SCPnedDC35We7pb8EQure6xC6x3ja4YEd3pnmd3",
  );
  assert.equal(arena.phase, 5);
  assert.equal(arena.turn, 0);
  assert.deepEqual(vault.due.map(Number), Array(6).fill(STAKE));
});
