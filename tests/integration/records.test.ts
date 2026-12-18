import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import { PublicKey } from "@solana/web3.js";
import { coder, STAKE } from "../../packages/sdk/src/index.ts";
import { replay } from "../../packages/verifier/src/index.ts";

for (const file of readdirSync("tests/fixtures").filter((s) =>
  s.endsWith(".json"),
)) {
  test("settled devnet record " + file, () => {
    const { id, vault, arena } = JSON.parse(
      readFileSync("tests/fixtures/" + file, "utf8"),
    );
    const v = coder.accounts.decode("Vault", Buffer.from(vault, "base64"));
    const g = coder.accounts.decode("Arena", Buffer.from(arena, "base64"));
    assert.equal(v.stage, 7);
    assert.equal(v.claimed, 63);
    assert.equal(Number(v.liability), 0);
    if (g.phase === 5) {
      assert.deepEqual(v.due.map(Number), Array(6).fill(STAKE));
      assert.equal(g.disclosure.length, 0);
    } else {
      const result = replay(new PublicKey(id), v, g);
      assert.equal(result.unclaimed, 0);
      assert.equal(
        result.lamports.reduce((a, b) => a + b),
        6 * STAKE,
      );
    }
  });
}
