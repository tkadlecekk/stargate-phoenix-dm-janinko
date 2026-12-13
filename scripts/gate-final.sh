#!/bin/bash
# The gate as chosen (owner, 2026-12-13): SG-1 heavy outer ring in dark slate, damage only on the
# outer ring, 32 symbols, the original chevron (symmetric, 10 % bigger, in the gate's colour) welded
# on a bracket whose wings sit in the block tier.
#   scripts/gate-final.sh [out.png]   (default .work/endgate/full-gate.png)
cd "$(dirname "$0")/.."
GATE_STYLE=sg1heavy \
STONE='{"rim":[0.3,0.31,0.33],"plate":[0.21,0.22,0.24],"track":[0.11,0.115,0.125],"dark":[0.15,0.155,0.17],"spec":0.4,"patina":[0.05,0.05,0.06],"pat":0.4,"stone":{"grain":0.08,"crack":0.6,"pits":0.3,"chips":0.4,"wear2":1}}' \
CHEV='{"match":0.85,"shadow":1,"scale":1.2,"flush":1084}' CHEV4='{"plinth":{"a0":7,"a1":10,"h":18,"r0":1000},"cz":12}' \
exec node scripts/gate-hitech.mjs .work/glyphs/glyphs45.png "${1:-.work/endgate/full-gate.png}" 2200
