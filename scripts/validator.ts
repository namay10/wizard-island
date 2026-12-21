import { Keypair, Connection } from "@solana/web3.js";
import { Client, deriveVault, send, STAKE } from "../packages/sdk/src/index.ts";
import { strict as assert } from "node:assert";
const conn = new Connection("http://127.0.0.1:18999", "confirmed");
const payer = Keypair.generate();
const sig = await conn.requestAirdrop(payer.publicKey, 1_000_000_000);
await conn.confirmTransaction(sig, "confirmed");
const c = new Client(payer, deriveVault(payer.publicKey, 1n), conn);
await c.l1("initialize_config");
await c.l1("create_v2", { nonce: 1n });
const before = await conn.getBalance(c.vault);
await c.join(Buffer.alloc(32, 17));
assert.equal((await c.lobby()).count, 1);
assert.equal(await conn.getBalance(c.vault), before + STAKE);
await assert.rejects(c.join(Buffer.alloc(32, 8)));
for (let i = 1; i < 6; i++) {
  const k = Keypair.generate();
  const fund = await conn.requestAirdrop(k.publicKey, 20_000_000);
  await conn.confirmTransaction(fund, "confirmed");
  await new Client(k, c.vault, conn).join(Buffer.alloc(32, i));
}
await c.l1("lock_roster");
assert.equal((await c.lobby()).version, 2);
assert.equal((await c.lobby()).count, 6);
assert.equal((await c.game(true)).version, 2);
assert.equal(await conn.getBalance(c.vault), before + 6 * STAKE);
console.log(
  "Validator v2 six-wallet escrow, roster and duplicate rejection passed",
);
