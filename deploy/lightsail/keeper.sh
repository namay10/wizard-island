#!/bin/sh
set -eu
umask 077
: "${DEVNET_KEEPER_JSON:?Set DEVNET_KEEPER_JSON on the keeper container}"
wallet_dir=$(mktemp -d)
export WIZARD_WALLET="$wallet_dir/wallet.json"
printf '%s' "$DEVNET_KEEPER_JSON" > "$WIZARD_WALLET"
unset DEVNET_KEEPER_JSON
exec node --import tsx apps/keeper/src/index.ts --discover
