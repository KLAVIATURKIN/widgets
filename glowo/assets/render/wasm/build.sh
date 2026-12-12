#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
"${CLANG:-clang}" --target=wasm32 -msimd128 -O3 -ffp-contract=off -ffreestanding -nostdlib \
  -Wl,--no-entry -Wl,--export=__heap_base -Wl,--strip-all \
  -o glow-kernel.wasm glow-kernel.c
chmod 644 glow-kernel.wasm
