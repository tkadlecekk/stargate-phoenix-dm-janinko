// The gate as ONE piece (replaces full-gate.mjs's turned sector, which repeated its symbols and
// carried bits of the track baked into its chevrons and a toothed outer edge):
//   1. a whole ring painted in one go (no chevrons, empty track), straightened into a perfect
//      circle: per direction its inner and outer edge are found and mapped onto R_IN .. R_OUT
//   2. the symbol track for the whole circumference (local/glyphs/fullring.py), every symbol
//      different, laid into the track band
//   3. nine chevrons, every 40 degrees, from the opening's clean chevron layers (lock, plate, lit
//      lamp, lights), the same as the opening's lit chevron
//
//   node scripts/gate-whole.mjs <ring.webp> <symbols.png> <out.png> [size]
// Output: square RGBA, the ring alone (transparent inside and out), chevron at 12, same geometry as
// full-gate.mjs (outer rim R_OUT, inner edge R_IN in the opening picture's px, scaled to `size`).
import sharp from "sharp"

const ROOT = new URL("..", import.meta.url).pathname
const A = ROOT + "sessions/art/"
const [RING, SYMBOLS, OUT, SIZE = "2200"] = process.argv.slice(2)
const CX = 1212.4, CY = 1067, C = -56.05 // the opening ring's centre and its chevron's clock angle
const R_IN = 806, R_OUT = 1084, T0 = 841, T1 = 958, TR1 = 961
const BOX = [215, 330]
const cl = (v) => Math.max(0, Math.min(1, v))

// 1. the painted ring: find its centre and, per direction, its inner and outer edge
const ring = await sharp(RING).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const RW = ring.info.width, RH = ring.info.height, RD = ring.data
const lum = (x, y) => { const i = (y * RW + x) * 3; return (RD[i] + RD[i + 1] + RD[i + 2]) / 3 }
const isRing = (x, y) => x >= 0 && y >= 0 && x < RW && y < RH && lum(x, y) > 14
let sx = 0, sy = 0, n = 0
for (let y = 0; y < RH; y += 2) for (let x = 0; x < RW; x += 2) if (isRing(x, y)) { sx += x; sy += y; n++ }
let rcx = sx / n, rcy = sy / n
const DIRS = 720
const edges = () => {
  const inner = new Float32Array(DIRS), outer = new Float32Array(DIRS)
  for (let d = 0; d < DIRS; d++) {
    const a = (d / DIRS) * 2 * Math.PI, ux = Math.sin(a), uy = -Math.cos(a)
    let rin = 0, rout = 0
    // outer: last ring pixel going out; inner: first ring pixel going out (runs of 3 to skip specks)
    let run = 0
    for (let r = 20; r < Math.min(RW, RH); r++) {
      if (isRing(Math.round(rcx + ux * r), Math.round(rcy + uy * r))) { if (++run === 3 && !rin) rin = r - 2 } else run = 0
    }
    run = 0
    for (let r = Math.min(RW, RH); r > 20; r--) {
      if (isRing(Math.round(rcx + ux * r), Math.round(rcy + uy * r))) { if (++run === 3) { rout = r + 2; break } } else run = 0
    }
    inner[d] = rin; outer[d] = rout
  }
  return { inner, outer }
}
let E = edges()
// re-centre on the edges' midpoints once (the mass centre is pulled by uneven texture)
{
  let ax = 0, ay = 0
  for (let d = 0; d < DIRS; d++) { const a = (d / DIRS) * 2 * Math.PI, m = (E.inner[d] + E.outer[d]) / 2; ax += Math.sin(a) * m; ay += -Math.cos(a) * m }
  rcx += (2 * ax) / DIRS; rcy += (2 * ay) / DIRS
  E = edges()
}
// smooth the edges round the circle (a painted edge wobbles; a rivet is not an edge)
const smooth = (arr, k) => arr.map((_, d) => { let s = 0; for (let j = -k; j <= k; j++) s += arr[(d + j + DIRS) % DIRS]; return s / (2 * k + 1) })
const IN = smooth(E.inner, 6), OUTR = smooth(E.outer, 6)
// where its track lies: the mean brightness across the ring (all directions), the track is the dark
// stone band between the bright metal of the inner rim and of the groove
const PROF = 200, prof = new Float32Array(PROF)
for (let d = 0; d < DIRS; d += 2) {
  const a = (d / DIRS) * 2 * Math.PI
  for (let b = 0; b < PROF; b++) {
    const rr = E.inner[d] + ((b + 0.5) / PROF) * (E.outer[d] - E.inner[d])
    prof[b] += lum(Math.round(rcx + Math.sin(a) * rr), Math.round(rcy - Math.cos(a) * rr))
  }
}
const ps = prof.map((_, b) => { let v = 0, c = 0; for (let j = -3; j <= 3; j++) if (prof[b + j] !== undefined) { v += prof[b + j]; c++ } return v / c })
// the darkest stretch in the middle of the ring is the track; its edges are where it gets brighter
let lo = 0.15 * PROF | 0, best = 1e9
for (let b = (0.1 * PROF) | 0; b < 0.75 * PROF; b++) if (ps[b] < best) { best = ps[b]; lo = b }
const thr = best + 0.35 * (Math.max(...ps) - best)
let b0 = lo, b1 = lo
while (b0 > 0 && ps[b0] < thr) b0--
while (b1 < PROF - 1 && ps[b1] < thr) b1++
const F0 = b0 / PROF, F1 = b1 / PROF
// our r -> fraction across the painted ring, piecewise: inner rim, track, groove + outer rim
const fr = (r) => {
  const g0 = (T0 - R_IN) / (R_OUT - R_IN), g1 = (T1 - R_IN) / (R_OUT - R_IN), u = (r - R_IN) / (R_OUT - R_IN)
  if (u < g0) return (u / g0) * F0
  if (u < g1) return F0 + ((u - g0) / (g1 - g0)) * (F1 - F0)
  return F1 + ((u - g1) / (1 - g1)) * (1 - F1)
}
console.log("painted track at", F0.toFixed(3), "-", F1.toFixed(3), "of the ring width")
const ringAt = (x, y, k) => {
  x = Math.max(0, Math.min(RW - 1.001, x)); y = Math.max(0, Math.min(RH - 1.001, y))
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * RW + x0) * 3 + k
  return RD[i] * (1 - fx) * (1 - fy) + RD[i + 3] * fx * (1 - fy) + RD[i + RW * 3] * (1 - fx) * fy + RD[i + RW * 3 + 3] * fx * fy
}

// 2. the symbol strip
const symR = await sharp(SYMBOLS).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const SW = symR.info.width, SH = symR.info.height, SD = symR.data
const sym = (r, a, k) => {
  const x = ((((a + 100) % 360) + 360) % 360) * (SW / 360), y = TR1 - r
  const x0 = Math.floor(x), y0 = Math.max(0, Math.min(SH - 2, Math.floor(y))), fx = x - x0, fy = cl(y - y0)
  const g = (xx, yy) => SD[(yy * SW + (((xx % SW) + SW) % SW)) * 4 + k]
  return g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy
}

// 3. the chevron: the opening's clean layers, in the opening picture's coordinates
const chev = await sharp({ create: { width: 1600, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(["plate", "lamp", "", "lights"].map((nm) => ({ input: A + `intro-ring-chevron${nm ? "-" + nm : ""}.png`, left: BOX[0], top: BOX[1] })))
  .raw().toBuffer()
const chevAt = (x, y, k) => {
  if (x < 0 || y < 0 || x >= 1599 || y >= 899) return 0
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * 1600 + x0) * 4 + k
  return chev[i] * (1 - fx) * (1 - fy) + chev[i + 4] * fx * (1 - fy) + chev[i + 6400] * (1 - fx) * fy + chev[i + 6404] * fx * fy
}

const N = Number(SIZE), S = N / (2 * (R_OUT + 6))
const out = Buffer.alloc(N * N * 4)
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const dx = (i + 0.5 - N / 2) / S, dy = (j + 0.5 - N / 2) / S, r = Math.hypot(dx, dy)
    const alpha = cl(Math.min(r - R_IN + 0.5, R_OUT + 0.5 - r))
    if (alpha <= 0) continue
    const th = (Math.atan2(dx, -dy) * 180) / Math.PI // clockwise from 12
    // the painted ring, straightened: r in R_IN..R_OUT -> that direction's inner..outer edge
    const dd = ((((th / 360) * DIRS) % DIRS) + DIRS) % DIRS, d0 = Math.floor(dd) % DIRS, d1 = (d0 + 1) % DIRS, f = dd - Math.floor(dd)
    const ri = IN[d0] * (1 - f) + IN[d1] * f, ro = OUTR[d0] * (1 - f) + OUTR[d1] * f
    const rr = ri + fr(r) * (ro - ri), a = (th * Math.PI) / 180
    let c = [0, 1, 2].map((k) => ringAt(rcx + Math.sin(a) * rr, rcy - Math.cos(a) * rr, k))
    // the symbol track
    if (r > T0 - 1 && r < T1 + 1) {
      const sa = (sym(r, C + th, 3) / 255) * cl(Math.min(r - (T0 - 1), T1 + 1 - r))
      if (sa > 0) c = c.map((v, k) => v * (1 - sa) + sym(r, C + th, k) * sa)
    }
    // the nearest chevron (every 40 degrees), sampled from the opening's chevron at angle C
    const phi = ((((th + 20) % 40) + 40) % 40) - 20, pa = ((C + phi) * Math.PI) / 180
    const px = CX + r * Math.sin(pa) - 0.5, py = CY - r * Math.cos(pa) - 0.5
    const ca = chevAt(px, py, 3) / 255
    if (ca > 0) c = c.map((v, k) => v * (1 - ca) + chevAt(px, py, k) * ca)
    const o = (j * N + i) * 4
    out[o] = Math.round(c[0]); out[o + 1] = Math.round(c[1]); out[o + 2] = Math.round(c[2]); out[o + 3] = Math.round(alpha * 255)
  }
await sharp(out, { raw: { width: N, height: N, channels: 4 } }).png().toFile(OUT)
console.log(`${OUT}: ${N}x${N}; painted ring centre (${rcx.toFixed(1)}, ${rcy.toFixed(1)}), edges ${Math.min(...IN).toFixed(0)}-${Math.max(...IN).toFixed(0)} / ${Math.min(...OUTR).toFixed(0)}-${Math.max(...OUTR).toFixed(0)} px`)
