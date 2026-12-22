#!/usr/bin/env bash
# Keep both new artifacts separate from the original Devnet deployment.
set -euo pipefail
cd "$(dirname "$0")/.."
manifest=programs/wizard-island/Cargo.toml
for arch in v0 v3; do
  destination=target/v3
  if [[ "$arch" == v0 ]]; then destination=target/v3-local; fi
  cargo build-sbf --manifest-path "$manifest" --arch "$arch" --sbf-out-dir "$destination" -- --locked --features devnet-v3
done
