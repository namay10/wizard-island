#!/bin/bash
# The deployment uses v3. LiteSVM 0.8 loads the equivalent v0 ELF.
set -euo pipefail
manifest=programs/wizard-island/Cargo.toml
cargo build-sbf --manifest-path "$manifest" --arch v3 -- --locked
cargo build-sbf --manifest-path "$manifest" --arch v0 --sbf-out-dir target/litesvm -- --locked
mkdir -p target/idl
anchor idl build -p wizard_island -o target/idl/wizard_island.json -- --locked
cmp target/idl/wizard_island.json packages/sdk/src/idl.json || {
  echo "Review the changed IDL and sync packages/sdk/src/idl.json before publishing"
  exit 1
}
