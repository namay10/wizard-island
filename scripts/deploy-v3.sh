#!/usr/bin/env bash
# Explicit, separate Devnet trial only. Do not upgrade v1 or v2.
set -euo pipefail
cd "$(dirname "$0")/.."
rpc=https://rpc.magicblock.app/devnet
program=.wallets/v3-program.json
buffer=.wallets/v3-buffer.json
binary=target/v3/wizard_island.so
expected=A3k2aBuhVmJTxRY5euwoCWFLFMErRNdfdbWa313AqBzG
[[ "$(solana genesis-hash --url "$rpc")" == EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG ]]
[[ "$(solana-keygen pubkey "$program")" == "$expected" ]]
[[ "$(node --import tsx --input-type=module -e 'import {V3} from "./packages/sdk/src/index.ts"; console.log(String(V3))')" == "$expected" ]]
# Fail closed on an unavailable RPC or occupied program address. Deploy the
# exact file that was built for this test, never rebuild it in the deploy step.
DEVNET_RPC="$rpc" node --import tsx --input-type=module <<'JS'
import { V3, PROGRAM, DEVNET } from "./packages/sdk/src/index.ts";
import { Connection } from "@solana/web3.js";
import { readFileSync } from "node:fs";
const rpc = new Connection(DEVNET,"confirmed");
if (await rpc.getAccountInfo(V3)) throw Error("The trial already exists. Refusing to upgrade it.");
for (const dir of ["v3-local","v3"]) {
  const binary = readFileSync(`target/${dir}/wizard_island.so`);
  if (!binary.includes(V3.toBuffer()) || binary.includes(PROGRAM.toBuffer())) throw Error("Unexpected program ID in " + dir);
}
JS
shasum -a 256 "$binary"
umask 077
if [[ ! -f "$buffer" ]]; then
  solana-keygen new --silent --no-bip39-passphrase -o "$buffer"
fi
solana program deploy "$binary" --url "$rpc" --program-id "$program" --buffer "$buffer" --use-rpc --max-sign-attempts 4
solana program dump "$expected" target/v3/confirmed.so --url "$rpc"
cmp "$binary" target/v3/confirmed.so
echo "Separate v3 Devnet bytes verified."
