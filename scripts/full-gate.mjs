// The whole gate of the opening shot, for the closing title: the opening picture shows a quarter
// of the ring, and the ring repeats every 40 degrees (nine chevrons), so the 40-degree sector round
// its chevron (lit, lock closed) is turned nine times round the centre. Neighbouring sectors are
// cross-faded over SEAM degrees each side of their joint, where the picture holds both.
//
//   node scripts/full-gate.mjs <out.png> [size] [symbols.png]
//
// symbols.png: the symbol track unwrapped for the whole circumference (clock angle -100 .. 260 deg
// of the opening picture, r 961 .. 838 top to bottom, .work/glyphs/fullring.py): the track band is
// taken from it instead of from the turned sector, so no symbol repeats round the ring; the chevron
// tips that reach into the track stay as they are.
//
// Output: a square RGBA picture of the ring alone (transparent inside and outside), chevron at 12.
import sharp from "sharp"

const ROOT = new URL("..", import.meta.url).pathname
const A = ROOT + "sessions/art/"
const [OUT, SIZE = "2200", SYMBOLS] = process.argv.slice(2)
const CX = 1212.4, CY = 1067 // the ring's centre in the opening picture (see ring-chevron.mjs)
const C = -56.05 // its chevron's clock angle
const R_IN = 806, R_OUT = 1084 // the ring's inner edge and outer rim, px (measured on a polar unwrap)
const SEAM = 2 // degrees
const BOX = [215, 330] // where the chevron's layers sit

const { data, info } = await sharp(A + "intro-ring.webp")
  .composite(["plate", "lamp", "", "lights"].map((n) => ({ input: A + `intro-ring-chevron${n ? "-" + n : ""}.png`, left: BOX[0], top: BOX[1] })))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const W = info.width, H = info.height
const sample = (x, y, k) => {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
  const at = (xx, yy) => data[(Math.max(0, Math.min(H - 1, yy)) * W + Math.max(0, Math.min(W - 1, xx))) * 3 + k]
  return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy
}
const src = (r, deg, k) => { const a = (deg * Math.PI) / 180; return sample(CX + r * Math.sin(a) - 0.5, CY - r * Math.cos(a) - 0.5, k) }

let SYM = null
if (SYMBOLS) {
  const r = await sharp(SYMBOLS).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  SYM = { d: r.data, w: r.info.width, h: r.info.height }
}
const T0 = 841, T1 = 958, TR1 = 961, TIP_R = 925, TIP_HALF = 4.5 // the track band, and the chevron tips in it
const sym = (r, a, k) => {
  // a: clock angle in the opening picture; bilinear in the unwrapped strip
  const pxd = SYM.w / 360, x = ((((a + 100) % 360) + 360) % 360) * pxd, y = TR1 - r
  const x0 = Math.floor(x), y0 = Math.max(0, Math.min(SYM.h - 2, Math.floor(y))), fx = x - x0, fy = Math.max(0, Math.min(1, y - y0))
  const g = (xx, yy) => SYM.d[(yy * SYM.w + (((xx % SYM.w) + SYM.w) % SYM.w)) * 4 + k]
  return g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy
}
const N = Number(SIZE), S = N / (2 * (R_OUT + 6)) // output px per picture px
const out = Buffer.alloc(N * N * 4)
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const dx = (i + 0.5 - N / 2) / S, dy = (j + 0.5 - N / 2) / S, r = Math.hypot(dx, dy)
    const alpha = Math.max(0, Math.min(1, r - R_IN + 0.5, R_OUT + 0.5 - r))
    if (alpha <= 0) continue
    const th = (Math.atan2(dx, -dy) * 180) / Math.PI // clockwise from 12
    const phi = ((((th + 20) % 40) + 40) % 40) - 20 // within the sector, -20 .. 20
    const o = (j * N + i) * 4
    for (let k = 0; k < 3; k++) {
      let v = src(r, C + phi, k)
      // across a joint, fade into the neighbouring sector's copy of the same place
      if (phi > 20 - SEAM) { const w = (phi - (20 - SEAM)) / (2 * SEAM); v = v * (1 - w) + src(r, C + phi - 40, k) * w }
      else if (phi < -20 + SEAM) { const w = (-20 + SEAM - phi) / (2 * SEAM); v = v * (1 - w) + src(r, C + phi + 40, k) * w }
      out[o + k] = Math.round(v)
    }
    if (SYM && r > T0 - 1 && r < T1 + 1 && !(r >= TIP_R && Math.abs(phi) < TIP_HALF)) {
      const a = C + th, sa = sym(r, a, 3) / 255
      const w = sa * Math.max(0, Math.min(1, r - (T0 - 1), T1 + 1 - r))
      if (w > 0) for (let k = 0; k < 3; k++) out[o + k] = Math.round(out[o + k] * (1 - w) + sym(r, a, k) * w)
    }
    out[o + 3] = Math.round(alpha * 255)
  }
await sharp(out, { raw: { width: N, height: N, channels: 4 } }).png().toFile(OUT)
console.log(`${OUT}: ${N}x${N}, ring ${(R_IN * S).toFixed(0)}-${(R_OUT * S).toFixed(0)} px`)
