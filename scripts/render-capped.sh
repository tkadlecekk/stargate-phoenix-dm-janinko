#!/bin/bash
# Renders the intro (node scripts/intro-video.mjs, same arguments) inside a memory-capped cgroup so it
# can never choke the machine it runs on: at most $RENDER_MEM (default 4G) of memory, no swap, low CPU
# and disk priority. Past the cap the render is stopped by the kernel, never anything else.
# Prints the peak memory the render used.
#   scripts/render-capped.sh [--fast] [--out file] [--until seconds]
set -euo pipefail
cd "$(dirname "$0")/.."
MEM="${RENDER_MEM:-4G}"
exec systemd-run --user --scope -q \
  -p MemoryMax="$MEM" -p MemorySwapMax=0 -p CPUWeight=20 -p IOWeight=20 \
  bash -c 'cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
    nice -n 10 node scripts/intro-video.mjs "$@"; rc=$?
    echo "render memory peak: $(( $(cat "$cg/memory.peak") / 1048576 )) MiB of $(( $(cat "$cg/memory.max") / 1048576 )) MiB"
    exit $rc' render "$@"
