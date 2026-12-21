#!/usr/bin/env bash
# Deploy only the v2 program, on Solana Devnet. Keep the buffer for safe resume.
set -euo pipefail
cd "$(dirname "$0")/.."
rpc=https://rpc.magicblock.app/devnet
program=.wallets/v2-program.json
buffer=.wallets/v2-buffer.json
binary=target/deploy/wizard_island.so
expected=22MbfTzAfm39JFeTzwWiCCC2dH9Dg59dFeu9hePVcQnL
[[ "$(solana genesis-hash --url "$rpc")" == EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG ]]
[[ "$(solana-keygen pubkey "$program")" == "$expected" ]]
[[ "$(node -p "require('./packages/sdk/src/idl.json').address")" == "$expected" ]]
cmp target/idl/wizard_island.json packages/sdk/src/idl.json
if [[ ! -f "$buffer" ]]; then
  solana-keygen new --silent --no-bip39-passphrase -o "$buffer"
fi
solana program deploy "$binary" --url "$rpc" --program-id "$program" --buffer "$buffer" --use-rpc --max-sign-attempts 4
solana program dump "$expected" target/deploy/confirmed-v2.so --url "$rpc"
cmp "$binary" target/deploy/confirmed-v2.so
echo "Devnet v2 program bytes verified."
