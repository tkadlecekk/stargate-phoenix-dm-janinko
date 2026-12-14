// The closing picture's phoenix as one layer, shared by end-gate.mjs and .work/vx/title-water.cjs.
// Source: design/gate/title-phoenix-source.png, the original closing picture (intro-title.webp) with the
// phoenix's tail repainted as fire by an image model (the original's tail fades into the old gate's
// cyan vortex, so a fire key cut it off). Keyed by the colour of its fire; the old gate's lamps are
// cut out only where the picture is unchanged from the original (the tail may pass over them).
// Written in the original's coordinates, raised by LIFT px (the bird higher over the gate).
//   node scripts/title-phoenix.mjs [lift=50]   -> design/gate/title-phoenix.png
import sharp from "sharp"
const ROOT = new URL("..", import.meta.url).pathname
const W = 1600, H = 900, LIFT = Number(process.argv[2] ?? 50)
const raw = (f) => sharp(ROOT + f).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer()
const [A, O] = await Promise.all([raw("design/gate/title-phoenix-source.png"), raw("sessions/art/intro-title.webp")])
const cl = (v) => Math.max(0, Math.min(1, v))
const sm = (e0, e1, v) => { const t = cl((v - e0) / (e1 - e0)); return t * t * (3 - 2 * t) }
const LAMPS = [[800, 270], [652, 330], [945, 328], [590, 460], [1007, 460], [637, 592], [963, 590], [800, 632]]
const out = Buffer.alloc(W * H * 4)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const p = (y * W + x) * 3, R = A[p], G = A[p + 1], B = A[p + 2]
    let a = Math.max(cl(((R - B) / (R + 1) - 0.55) / 0.2) * cl((R - 50) / 60), cl((R - B + 10) / 20) * cl((R - 180) / 40) * cl((G - B + 5) / 15))
    const changed = sm(25, 60, Math.abs(R - O[p]) + Math.abs(G - O[p + 1]) + Math.abs(B - O[p + 2]))
    for (const [lx, ly] of LAMPS) a *= Math.max(changed, sm(22, 30, Math.hypot(x - lx, y - ly)))
    // the two top side lamps sit just outside the wings: always cut (the repainted source has no unchanged pixels to tell them by)
    for (const [lx, ly] of [[652, 330], [945, 328]]) a *= sm(15, 20, Math.hypot(x - lx, y - ly))
    for (const [lx, ly] of [[637, 733], [963, 733]]) a *= sm(18, 26, Math.hypot(x - lx, y - ly)) // the low lamps' reflections on the plain
    // the side lamps low on the old gate and their reflections on the plain (red, where the tail is yellow)
    for (const lx of [637, 963]) { if (Math.abs(x - lx) < 30 && y > 560 && y < 645) a *= sm(0.42, 0.55, G / (R + 1)); if (Math.abs(x - lx) < 50 && y >= 645 && y < 720) a *= sm(0.62, 0.75, G / (R + 1)) }
    a *= 1 - sm(1.0, 1.15, Math.hypot((x - 802) / 560, (y - 400) / (y > 400 ? 400 : 300))) // only round the gate
    const q = (y * W + x) * 4
    out[q] = R; out[q + 1] = G; out[q + 2] = B; out[q + 3] = Math.round(a * 255)
  }
// only the bird: the largest 8-connected region of the key (drops the sunset, the reflections and
// stray lamps), its soft edge kept 3 px round it
const lab = new Int32Array(W * H).fill(-1), sizes = []
for (let i = 0; i < W * H; i++) {
  if (lab[i] >= 0 || out[i * 4 + 3] < 40) continue
  const id = sizes.length, st = [i]; lab[i] = id; let n = 0
  while (st.length) {
    const c = st.pop(); n++
    const cx = c % W, cy = (c / W) | 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
      const j = ny * W + nx
      if (lab[j] < 0 && out[j * 4 + 3] >= 40) { lab[j] = id; st.push(j) }
    }
  }
  sizes.push(n)
}
const big = sizes.indexOf(Math.max(...sizes))
const keep = new Uint8Array(W * H)
for (let i = 0; i < W * H; i++) if (lab[i] === big) { const x = i % W, y = (i / W) | 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H) keep[ny * W + nx] = 1 } }
const fin = Buffer.alloc(W * H * 4)
for (let y = LIFT; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x
  if (!keep[i]) continue
  const q = ((y - LIFT) * W + x) * 4
  out.copy(fin, q, i * 4, i * 4 + 4)
}
await sharp(fin, { raw: { width: W, height: H, channels: 4 } }).png().toFile(ROOT + "design/gate/title-phoenix.png")
console.log(`design/gate/title-phoenix.png (lift ${LIFT})`)
