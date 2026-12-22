import { test } from "node:test";
import assert from "node:assert/strict";
import { Connection, Keypair, SystemProgram } from "@solana/web3.js";
import { DEVNET, TEE, send } from "../../packages/sdk/src/index.ts";

for (const endpoint of [DEVNET, TEE])
  test(
    "a missing confirmation reuses the signed bytes only on Devnet L1 · " +
      (endpoint === DEVNET ? "base" : "rollup"),
    async () => {
      const payer = Keypair.generate();
      const connection = new Connection(endpoint);
      const messages: Buffer[] = [];
      let calls = 0,
        hashes = 0;
      connection.getLatestBlockhash = async () => {
        hashes++;
        return {
          blockhash: Keypair.generate().publicKey.toBase58(),
          lastValidBlockHeight: 50,
        };
      };
      connection.sendRawTransaction = async (bytes, opts) => {
        assert.equal(!!opts?.skipPreflight, messages.length > 0);
        messages.push(Buffer.from(bytes));
        return "signature";
      };
      connection.getSignatureStatuses = async (signatures) => {
        assert.deepEqual(signatures, ["signature"]);
        return {
          context: { slot: 1 },
          value: [
            ++calls > 5
              ? {
                  slot: 1,
                  confirmations: 1,
                  err: null,
                  confirmationStatus: "confirmed",
                }
              : null,
          ],
        };
      };
      assert.equal(
        await send(
          connection,
          payer,
          SystemProgram.transfer({
            fromPubkey: payer.publicKey,
            toPubkey: Keypair.generate().publicKey,
            lamports: 1,
          }),
        ),
        "signature",
      );
      assert.equal(hashes, 1);
      assert.equal(messages.length, endpoint === DEVNET ? 2 : 1);
      for (const bytes of messages) assert.deepEqual(bytes, messages[0]);
    },
  );
