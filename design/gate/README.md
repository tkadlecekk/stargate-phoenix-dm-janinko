# The reference gate

`reference.png` is how the gate looks, everywhere (approved 2026-12-13; review sheet:
`reference-review.jpg`). It is drawn by `scripts/gate-final.sh` (procedural, `scripts/gate-hitech.mjs`).
`reference.webp` is the same on a dark ground, the reference picture `scripts/session-art.mjs` attaches.

Where it is laid in (after changing the gate: `scripts/gate-final.sh`, then these):

| Where | How |
|---|---|
| Opening (turning track, locking chevron) | `node scripts/opening-gate.mjs` (from `intro-ring-painted.webp`, chevron graphics in `chevron-source/`) |
| The eight gate shots and the closing picture | `local/vx/apply-gate.sh` (closing phoenix: `title-phoenix.png`, from `title-phoenix-source.png` by `scripts/title-phoenix.mjs`) |
