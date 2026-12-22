#!/usr/bin/env bash
# Explicit, separate Devnet release only. Do not upgrade older deployments.
set -euo pipefail
cd "$(dirname "$0")/.."
rpc=https://rpc.magicblock.app/devnet
program=.wallets/v4-program.json
buffer=.wallets/v4-buffer.json
binary=target/v4/wizard_island.so
expected=73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un
[[ "$(solana genesis-hash --url "$rpc")" == EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG ]]
[[ "$(solana-keygen pubkey "$program")" == "$expected" ]]
[[ "$(node --import tsx --input-type=module -e 'import {V4} from "./packages/sdk/src/index.ts"; console.log(String(V4))')" == "$expected" ]]
# Fail closed on an unavailable RPC or occupied program address. Deploy the
# exact file that was built for this test, never rebuild it in the deploy step.
DEVNET_RPC="$rpc" node --import tsx --input-type=module <<'JS'
import { V4, PROGRAM, DEVNET } from "./packages/sdk/src/index.ts";
import { Connection } from "@solana/web3.js";
import { readFileSync } from "node:fs";
const rpc = new Connection(DEVNET,"confirmed");
if (await rpc.getAccountInfo(V4)) throw Error("The release already exists. Refusing to upgrade it.");
for (const dir of ["v4-local","v4"]) {
  const binary = readFileSync(`target/${dir}/wizard_island.so`);
  if (!binary.includes(V4.toBuffer()) || binary.includes(PROGRAM.toBuffer())) throw Error("Unexpected program ID in " + dir);
}
JS
[[ "$(shasum -a 256 "$binary" | cut -d' ' -f1)" == 6acf7f097b3e998a59fa4da58887813dd490cc7f11aeb8d7322468a21d2d40c4 ]] || { echo "Re-test and approve the new release digest first"; exit 1; }
shasum -a 256 "$binary"
umask 077
if [[ ! -f "$buffer" ]]; then
  solana-keygen new --silent --no-bip39-passphrase -o "$buffer"
fi
solana program deploy "$binary" --url "$rpc" --program-id "$program" --buffer "$buffer" --use-rpc --max-sign-attempts 4
solana program dump "$expected" target/v4/confirmed.so --url "$rpc"
cmp "$binary" target/v4/confirmed.so
echo "Separate v4 Devnet bytes verified."
