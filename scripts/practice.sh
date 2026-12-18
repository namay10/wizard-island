#!/bin/bash
set -euo pipefail
cargo build -p practice --target wasm32-unknown-unknown --release
cp target/wasm32-unknown-unknown/release/practice.wasm apps/web/public/practice.wasm
