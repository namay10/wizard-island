#!/bin/bash
set -euo pipefail
ledger="$(mktemp -d "$PWD/target/validator.XXXXXX")"
validator_program="$(node -p "require('./packages/sdk/src/idl.json').address")"
solana-test-validator --quiet --rpc-port 18999 --faucet-port 19900 --ledger "$ledger" --bpf-program "$validator_program" target/deploy/wizard_island.so >"$ledger/run.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" || true' EXIT
for attempt in {1..45}; do
 if curl -sf http://127.0.0.1:18999/health | grep -q '^ok'; then
 node --import tsx scripts/validator.ts
 exit 0
 fi
 if ! kill -0 "$pid" 2>/dev/null; then break; fi
 sleep 1
done
tail -30 "$ledger/run.log"
exit 1
