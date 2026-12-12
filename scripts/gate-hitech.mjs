// The gate, drawn precisely as geometry (no painted ring, nothing turned or repeated by hand):
// every band is an exact function of radius and angle, lit from a height field, so every edge is a
// true circle and every divider a true radius. Bands from the inside out (radii in the opening
// picture's px, as full-gate.mjs):
//   806-826 polished inner lip        826-838 machined band with slots every 2 deg
//   841-958 symbol track: 45 cells of 8 deg, raised dividers with studs, a symbol in every cell
//   958-972 polished ridge            972-1070 armour plates (seams at 20 + 40k), bolts, an energy
//   channel with a faint glowing inlay, machined grooves      1070-1084 polished outer rim
// and nine chevrons every 40 deg: the opening's lit chevron (plate, lamp, lights), made exactly
// symmetric about its own axis (its left half, mirrored), so neither side sits higher.
//   node scripts/gate-hitech.mjs <glyphs45.png> <out.png> [size]
import sharp from "sharp"

const ROOT = new URL("..", import.meta.url).pathname
const A = ROOT + "sessions/art/"
const [GLYPHS, OUT, SIZE = "2200"] = process.argv.slice(2)
const CX = 1212.4, CY = 1067, C = -56.05
const R_IN = 806, R_OUT = 1084
const N = Number(SIZE), S = N / (2 * (R_OUT + 8)) // px per unit
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ss = (e0, e1, v) => { const t = cl((v - e0) / (e1 - e0)); return t * t * (3 - 2 * t) }
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
const hash2 = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v) }
const vn2 = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  return (hash2(i, j) * (1 - u) + hash2(i + 1, j) * u) * (1 - v) + (hash2(i, j + 1) * (1 - u) + hash2(i + 1, j + 1) * u) * v
}
const fbm = (x, y) => 0.5 * vn2(x, y) + 0.25 * vn2(x * 2.03, y * 2.01) + 0.125 * vn2(x * 4.1, y * 3.97) + 0.125 * vn2(x * 8.3, y * 8.1)
const vnoise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u }

// ---- the surface: height h (units), albedo, specular, emission, per pixel
const NP = N * N
const H = new Float32Array(NP), ALB = new Float32Array(NP * 3), SPEC = new Float32Array(NP), SHIN = new Float32Array(NP), EMI = new Float32Array(NP), ALPHA = new Float32Array(NP)
// ---- styles: the same geometry, as the work of an old civilisation (GATE_STYLE=<name>)
const STYLES = {
  bronze:   { rim: [0.5, 0.36, 0.2], plate: [0.36, 0.26, 0.15], track: [0.17, 0.13, 0.09], dark: [0.22, 0.16, 0.1], orn: "meander", inlay: null, patina: [0.22, 0.46, 0.4], pat: 0.75, wear: 1, spec: 0.8 },
  irongold: { rim: [0.27, 0.26, 0.25], plate: [0.2, 0.19, 0.185], track: [0.11, 0.105, 0.1], dark: [0.15, 0.14, 0.135], orn: "braid", inlay: [0.86, 0.64, 0.26], patina: [0.38, 0.19, 0.09], pat: 0.45, wear: 1.2, spec: 0.6 },
  obsidian: { rim: [0.72, 0.56, 0.26], plate: [0.075, 0.075, 0.085], track: [0.05, 0.05, 0.058], dark: [0.07, 0.07, 0.08], orn: "glyphs", inlay: [0.85, 0.66, 0.3], patina: [0.3, 0.25, 0.15], pat: 0.2, wear: 0.7, spec: 1.2 },
  egypt:    { rim: [0.55, 0.4, 0.22], plate: [0.56, 0.46, 0.33], track: [0.3, 0.25, 0.18], dark: [0.4, 0.33, 0.24], orn: "lotus", inlay: [0.14, 0.24, 0.55], patina: [0.3, 0.22, 0.14], pat: 0.5, wear: 1.3, spec: 0.35 },
  maya:     { rim: [0.4, 0.4, 0.36], plate: [0.33, 0.34, 0.3], track: [0.17, 0.18, 0.16], dark: [0.24, 0.25, 0.22], orn: "stepfret", inlay: [0.2, 0.48, 0.32], patina: [0.18, 0.4, 0.28], pat: 0.6, wear: 1.4, spec: 0.4 },
  silver:   { rim: [0.62, 0.62, 0.64], plate: [0.45, 0.45, 0.47], track: [0.2, 0.2, 0.21], dark: [0.3, 0.3, 0.31], orn: "zigzag", inlay: [0.1, 0.1, 0.11], patina: [0.08, 0.08, 0.09], pat: 0.8, wear: 1, spec: 1 },
  copper:   { rim: [0.62, 0.34, 0.2], plate: [0.46, 0.25, 0.15], track: [0.2, 0.12, 0.08], dark: [0.3, 0.17, 0.11], orn: "scales", inlay: [0.2, 0.62, 0.6], patina: [0.24, 0.55, 0.5], pat: 0.55, wear: 1.1, spec: 0.8 },
  amber:    { rim: [0.36, 0.34, 0.32], plate: [0.21, 0.2, 0.2], track: [0.1, 0.1, 0.1], dark: [0.14, 0.135, 0.13], orn: "rings", inlay: [0.55, 0.3, 0.08], glow: 0.35, patina: [0.25, 0.2, 0.15], pat: 0.4, wear: 1.1, spec: 0.7 },
  meteor:   { rim: [0.52, 0.5, 0.47], plate: [0.34, 0.33, 0.31], track: [0.15, 0.145, 0.14], dark: [0.22, 0.21, 0.2], orn: "sun", inlay: [0.78, 0.7, 0.45], patina: [0.35, 0.2, 0.1], pat: 0.5, wear: 1.3, spec: 0.75, crystal: 1 },
  bluesteel:{ rim: [0.44, 0.47, 0.54], plate: [0.25, 0.28, 0.34], track: [0.11, 0.12, 0.15], dark: [0.17, 0.19, 0.23], orn: "scroll", inlay: [0.75, 0.76, 0.78], patina: [0.16, 0.14, 0.12], pat: 0.5, wear: 1, spec: 0.9 },
}
const ST = STYLES[process.env.GATE_STYLE ?? "bronze"]
const STEEL = ST.rim, PLATE = ST.plate, TRACK = ST.track, DARK = ST.dark
const WEAR = new Float32Array(NP)
// the frieze's ornament: 1 where it is cut into the plate; u along the ring (in tiles), v across (0..1)
const BM = (rows) => (u, v) => { const W = rows[0].length, Hh = rows.length; const x = Math.floor((((u % 1) + 1) % 1) * W), y = Math.floor(cl(v, 0, 0.999) * Hh); return rows[y][x] === "#" ? 1 : 0 }
const line = (d, w) => ss(w, w * 0.45, Math.abs(d))
const ORN = {
  meander: BM(["########.", "#.......#", "#.#####.#", "#.#...#.#", "#.#.#.#.#", "#...#...#", "#####.###"].map((r) => r)),
  stepfret: BM(["#.......", "##......", "###...##", "####..##", "##..####", "##...###", "......##", ".......#"]),
  zigzag: (u, v) => { const t = Math.abs(((u * 2) % 1 + 1) % 1 * 2 - 1); return Math.max(line(v - (0.15 + 0.3 * t), 0.06), line(v - (0.55 + 0.3 * t), 0.06)) },
  braid: (u, v) => { const a = 0.5 + 0.34 * Math.sin(2 * Math.PI * u), b = 0.5 - 0.34 * Math.sin(2 * Math.PI * u); return Math.max(line(v - a, 0.07), line(v - b, 0.07), line(v - 0.5, 0.025) * 0) },
  scales: (u, v) => { const row = Math.floor(v * 3), uu = u * 2 + (row % 2) * 0.5, f = ((uu % 1) + 1) % 1, y = v * 3 - row; return line(Math.hypot(f - 0.5, y) - 0.5, 0.06) },
  rings: (u, v) => { const f = ((u * 2 % 1) + 1) % 1, g = (((u * 2 + 0.5) % 1) + 1) % 1; return Math.max(line(Math.hypot(f - 0.5, (v - 0.5) * 0.5) - 0.3, 0.035), line(Math.hypot(g - 0.5, (v - 0.5) * 0.5) - 0.3, 0.035) * 0.9) },
  sun: (u, v) => { const f = ((u * 3 % 1) + 1) % 1, t = Math.abs(f * 2 - 1); return (v < 0.5 ? (v * 2 < 1 - t ? 1 : 0) : ((v - 0.5) * 2 > t ? 1 : 0)) * (Math.abs(v - 0.5) > 0.04 ? 1 : 0) },
  lotus: (u, v) => { const f = ((u * 2 % 1) + 1) % 1, d = Math.hypot(f - 0.5, (v - 0.85) * 0.9); return Math.max(line(d - 0.42, 0.05), line(d - 0.26, 0.04), line(Math.hypot(f - 0.5, v - 0.2) - 0.06, 0.05)) },
  scroll: (u, v) => { const f = ((u * 1.5 % 1) + 1) % 1, cx = 0.5, cy = 0.45, dx = f - cx, dy = (v - cy) * 0.66, rr = Math.hypot(dx, dy), an = Math.atan2(dy, dx); const sp = ((rr - 0.06 - 0.045 * ((an / (2 * Math.PI) + 1) % 1)) % 0.09 + 0.09) % 0.09; return rr < 0.33 ? line(sp - 0.045, 0.02) : line(v - 0.9, 0.06) },
  glyphs: (u, v) => { const t = Math.floor(u * 1.4), f = ((u * 1.4 % 1) + 1) % 1; let m = line(Math.min(Math.abs(v - 0.06), Math.abs(v - 0.94)), 0.03); for (let k = 0; k < 4; k++) { const x0 = 0.15 + 0.7 * hash(t * 13 + k), y0 = 0.2 + 0.6 * hash(t * 7 + k * 3), x1 = 0.15 + 0.7 * hash(t * 5 + k * 11), y1 = 0.2 + 0.6 * hash(t * 17 + k); const ex = x1 - x0, ey = y1 - y0, q = cl(((f - x0) * ex + (v - y0) * ey) / (ex * ex + ey * ey + 1e-6)); m = Math.max(m, line(Math.hypot(f - x0 - q * ex, v - y0 - q * ey), 0.035), line(Math.hypot(f - x0, v - y0) - 0.03, 0.03)) } return m },
}
const angDist = (th, period, offset) => { const m = ((((th - offset) % period) + period) % period); return Math.min(m, period - m) } // deg
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const dx = (i + 0.5 - N / 2) / S, dy = (j + 0.5 - N / 2) / S, r = Math.hypot(dx, dy)
    const p = j * N + i
    const a = cl(Math.min(r - R_IN, R_OUT - r) * S + 0.5)
    ALPHA[p] = a
    if (r < R_IN - 3 || r > R_OUT + 3) continue
    const th = (Math.atan2(dx, -dy) * 180) / Math.PI, arc = (deg) => (deg * Math.PI * r) / 180
    let h = 0, alb = PLATE, sp = 0.35, sh = 40, em = 0
    if (r < 826) { // polished inner lip, rounded
      h = 6 + 5 * Math.sin((Math.PI * cl((r - R_IN) / 20)))
      alb = STEEL; sp = 0.9; sh = 90
    } else if (r < 838) { // machined band with slots
      h = 7; alb = DARK; sp = 0.45; sh = 50
      const ds = arc(angDist(th, 2, 1)), slot = ss(2.2, 1.2, ds) * ss(828, 829.5, r) * ss(836, 834.5, r)
      h -= 2.5 * slot
    } else if (r < 841) { // wall down into the track
      h = 7 - 7 * ss(838, 841, r); alb = DARK; sp = 0.4
    } else if (r < 958) { // the track
      alb = TRACK; sp = 0.22; sh = 25
      h = 1.6 * (ss(846, 841, r) + ss(953, 958, r)) // fillets at its walls
      const dd = arc(angDist(th, 8, 4)) // dividers between cells (cells centred on k * 8 deg)
      if (dd < 5) { h = Math.max(h, 4 * ss(5, 2.6, dd)); if (dd < 4) { alb = STEEL; sp = 0.75; sh = 70 } }
      // a stud at each end of each divider
      for (const rs of [849, 950]) {
        const q = Math.hypot(dd, r - rs)
        if (q < 4.2) { h = Math.max(h, 4 + 2.2 * Math.sqrt(1 - (q / 4.2) ** 2)); alb = STEEL; sp = 0.9; sh = 80 }
      }
    } else if (r < 972) { // polished ridge
      h = 8 + 4 * Math.sin(Math.PI * cl((r - 958) / 14)); alb = STEEL; sp = 0.95; sh = 100
    } else if (r < 1070) { // armour plates
      h = 11; alb = PLATE; sp = 0.5; sh = 45
      const seam = arc(Math.min(angDist(th, 40, 20), angDist(th, 40, 0)))
      h -= 7 * ss(4, 1.2, seam) // seam with chamfered plate ends
      h -= 3 * (ss(976, 972, r) + ss(1066, 1070, r)) // chamfered plate edges
      // a bead row above and below the frieze
      for (const rb of [982, 1058]) { const db = (((th * Math.PI * r) / 180 % 9) + 9) % 9 - 4.5, q = Math.hypot(db, r - rb); if (q < 2.6) h = Math.max(h, 11 + 1.6 * Math.sqrt(1 - (q / 2.6) ** 2)) }
      // the frieze: an ornament cut into the plate, with an inlay in the cut
      if (r > 992 && r < 1048) {
        const u = (th * Math.PI * 1020) / 180 / 56, v = (r - 992) / 56
        const o = ORN[ST.orn](u, v) * ss(3, 7, seam)
        h -= 2.4 * o
        if (o > 0.4 && ST.inlay) { alb = ST.inlay; sp = 0.9; sh = 70; em = (ST.glow ?? 0) * o }
      }
      h -= 1.2 * (ss(990, 992, r) * ss(1050, 1048, r)) // the frieze is a sunk panel
      // bolts near the seams between chevrons
      for (const rb of [988, 1048]) for (const s2 of [-1, 1]) {
        const db = arc(angDist(th, 40, 20 + s2 * 3.2)), q = Math.hypot(db, r - rb)
        if (q < 6) { h = Math.max(h, 11 + 3 * Math.sqrt(1 - (q / 6) ** 2) * (q < 4.6 ? 1 : 0.4)); alb = STEEL; sp = 0.9; sh = 80 }
      }
      // brushing per plate (a little different on each)
      const plate = Math.floor((((th - 20) % 360) + 360) % 360 / 40)
      const k = 0.93 + 0.1 * hash(plate * 7.3)
      alb = alb.map((v) => v * k)
    } else { // polished outer rim, rounded down to the edge
      h = 11 - 9 * ss(1070, R_OUT, r) ** 1.5; alb = STEEL; sp = 0.9; sh = 90
    }
    // circular brushing everywhere (varies across the radius only)
    const br0 = 0.94 + 0.08 * vnoise(r * 2.3) + 0.04 * vnoise(r * 9.1 + th * 0.02)
    // wear: large soft patches and fine grain, so it is metal that has been used, not a drawing
    const wear = fbm(dx / 55, dy / 55) * ST.wear + 0.5 * (1 - ST.wear), grain = vn2(dx / 2.2, dy / 2.2)
    const br = br0 * (0.8 + 0.34 * wear) * (0.94 + 0.1 * grain)
    // fine scratches along the ring
    const scr = vnoise(r * 0.9 + 37) > 0.93 && vnoise(th * 0.7 + r * 0.05) > 0.6 ? 1.15 : 1
    H[p] = h; WEAR[p] = fbm(dx / 23 + 9, dy / 23 + 4)
    if (ST.crystal) { const c = Math.abs(Math.sin((dx * 0.8 + dy * 0.3) * 0.9 + 3 * fbm(dx / 9, dy / 9))) ; alb = alb.map((v) => v * (0.9 + 0.12 * (c > 0.9 ? 1 : 0))) }
    ALB[p * 3] = alb[0] * br; ALB[p * 3 + 1] = alb[1] * br; ALB[p * 3 + 2] = alb[2] * br
    SPEC[p] = ST.spec * sp * (0.7 + 0.35 * vnoise(r * 4.7)) * (0.75 + 0.5 * wear) * scr; SHIN[p] = sh; EMI[p] = em
  }

// ---- cavities darker (ambient occlusion from the height field)
// (three box passes each way, about a gaussian of 6 units)
const boxBlur = (src, rad) => {
  let a = Float32Array.from(src), t = new Float32Array(NP)
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < N; y++) { let acc = 0; const o = y * N; for (let x = -rad; x <= rad; x++) acc += a[o + cl(x, 0, N - 1)]; for (let x = 0; x < N; x++) { t[o + x] = acc / (2 * rad + 1); acc += a[o + Math.min(N - 1, x + rad + 1)] - a[o + Math.max(0, x - rad)] } }
    for (let x = 0; x < N; x++) { let acc = 0; for (let y = -rad; y <= rad; y++) acc += t[cl(y, 0, N - 1) * N + x]; for (let y = 0; y < N; y++) { a[y * N + x] = acc / (2 * rad + 1); acc += t[Math.min(N - 1, y + rad + 1) * N + x] - t[Math.max(0, y - rad) * N + x] } }
  }
  return a
}
const BH = boxBlur(H, Math.max(1, Math.round(6 * S)))

// ---- light it
const L = (() => { const v = [-0.42, -0.62, 0.66], n = Math.hypot(...v); return v.map((x) => x / n) })()
const Hh = (() => { const v = [L[0], L[1], L[2] + 1], n = Math.hypot(...v); return v.map((x) => x / n) })()
const out = Buffer.alloc(NP * 4)
for (let j = 1; j < N - 1; j++)
  for (let i = 1; i < N - 1; i++) {
    const p = j * N + i
    if (ALPHA[p] <= 0) continue
    const gx = ((H[p + 1] - H[p - 1]) / 2) * S, gy = ((H[p + N] - H[p - N]) / 2) * S
    let nx = -gx, ny = -gy, nz = 1; const nn = Math.hypot(nx, ny, nz); nx /= nn; ny /= nn; nz /= nn
    const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2])
    const nh = Math.max(0, nx * Hh[0] + ny * Hh[1] + nz * Hh[2])
    const spec = SPEC[p] * Math.pow(nh, SHIN[p])
    const sky = 0.5 + 0.5 * -ny // reflection of a brighter sky above
    const ao = cl(1 - 0.16 * Math.max(0, BH[p] - H[p]), 0.35, 1)
    const o = p * 4
    for (let k = 0; k < 3; k++) {
      const v = ALB[p * 3 + k] * (0.32 * ao + 1.05 * diff) + spec * 0.85 + SPEC[p] * 0.08 * sky * ao
      // patina settles in the cavities and in patches
      const pw = cl((Math.max(0, BH[p] - H[p] - 1.2) * 0.22 + ss(0.56, 0.8, WEAR[p]) * 0.7) * ST.pat)
      const pv = v * (1 - pw) + ST.patina[k] * (0.35 + 0.6 * diff) * pw
      out[o + k] = Math.round(cl(pv) * 255)
    }
    // the inlay's warm glow, the chevrons' colour
    const e = EMI[p]
    if (e > 0) { out[o] = Math.min(255, out[o] + e * 255); out[o + 1] = Math.min(255, out[o + 1] + e * 120); out[o + 2] = Math.min(255, out[o + 2] + e * 30) }
    out[o + 3] = Math.round(ALPHA[p] * 255)
  }

// ---- the symbols, one per cell, with a soft shadow into the track
const gl = await sharp(GLYPHS).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const GW = gl.info.width, GH = gl.info.height, GD = gl.data, SPR = 130, YC = 67.5, RC = 961 - YC
const gs = (x, y, k) => {
  if (x < 0 || y < 0 || x >= GW - 1 || y >= GH - 1) return 0
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = (y0 * GW + x0) * 4 + k
  return GD[q] * (1 - fx) * (1 - fy) + GD[q + 4] * fx * (1 - fy) + GD[q + GW * 4] * (1 - fx) * fy + GD[q + GW * 4 + 4] * fx * fy
}
const glyphAt = (r, th, k) => {
  const cell = Math.round(th / 8), c = ((cell % 45) + 45) % 45, dth = th - cell * 8
  const x = SPR / 2 + (dth * Math.PI * RC) / 180, y = 961 - r
  if (x < 4 || x > SPR - 4) return 0
  return gs(c * SPR + x, y, k)
}
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const dx = (i + 0.5 - N / 2) / S, dy = (j + 0.5 - N / 2) / S, r = Math.hypot(dx, dy)
    if (r < 843 || r > 956) continue
    const th = (Math.atan2(dx, -dy) * 180) / Math.PI, o = (j * N + i) * 4
    // shadow: the symbol seen from 3 units towards the light
    const sr = Math.hypot(dx + 2.2, dy + 3.2), sth = (Math.atan2(dx + 2.2, -(dy + 3.2)) * 180) / Math.PI
    const sa = glyphAt(sr, sth, 3) / 255
    if (sa > 0) for (let k = 0; k < 3; k++) out[o + k] = Math.round(out[o + k] * (1 - 0.55 * sa))
    const ga = glyphAt(r, th, 3) / 255
    if (ga > 0) for (let k = 0; k < 3; k++) out[o + k] = Math.round(out[o + k] * (1 - ga) + Math.min(255, glyphAt(r, th, k) * 1.12) * ga)
  }

// ---- the chevrons: the opening's lit chevron, symmetric about its own axis
const chev = await sharp({ create: { width: 1600, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(["plate", "lamp", "", "lights"].map((nm) => ({ input: A + `intro-ring-chevron${nm ? "-" + nm : ""}.png`, left: 215, top: 330 })))
  .raw().toBuffer()
const chevAt = (x, y, k) => {
  if (x < 0 || y < 0 || x >= 1599 || y >= 899) return 0
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = (y0 * 1600 + x0) * 4 + k
  return chev[q] * (1 - fx) * (1 - fy) + chev[q + 4] * fx * (1 - fy) + chev[q + 6400] * (1 - fx) * fy + chev[q + 6404] * fx * fy
}
const src = (r, phi, k, ax) => { const pa = ((C + ax + phi) * Math.PI) / 180; return chevAt(CX + r * Math.sin(pa) - 0.5, CY - r * Math.cos(pa) - 0.5, k) }
// its axis: the turn at which its two halves match best
let AX = 0, best = Infinity
for (let ax = -3; ax <= 3; ax += 0.05) {
  let e = 0
  for (let r = 880; r < 1100; r += 3) for (let ph = 0.3; ph < 9; ph += 0.3) e += Math.abs(src(r, ph, 3, ax) - src(r, -ph, 3, ax))
  if (e < best) { best = e; AX = ax }
}
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const dx = (i + 0.5 - N / 2) / S, dy = (j + 0.5 - N / 2) / S, r = Math.hypot(dx, dy)
    if (r < 870 || r > R_OUT + 8) continue
    const th = (Math.atan2(dx, -dy) * 180) / Math.PI
    const phi = ((((th + 20) % 40) + 40) % 40) - 20
    if (Math.abs(phi) > 11) continue
    const m = -Math.abs(phi) // the left half, mirrored onto the right
    const ca = src(r, m, 3, AX) / 255
    if (ca <= 0) continue
    const o = (j * N + i) * 4, ra = out[o + 3] / 255, na = ca + ra * (1 - ca)
    for (let k = 0; k < 3; k++) out[o + k] = Math.round((src(r, m, k, AX) * ca + out[o + k] * ra * (1 - ca)) / na)
    out[o + 3] = Math.round(na * 255)
  }
await sharp(out, { raw: { width: N, height: N, channels: 4 } }).png().toFile(OUT)
console.log(`${OUT}: ${N}x${N}, chevron axis ${AX.toFixed(2)} deg off the opening's`)
