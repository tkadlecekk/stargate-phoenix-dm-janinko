// Re-dress the fasteners on the opening shot's chevron: paint out the socket-head bolts and, by
// style, put something better in their place. Works on the ring picture, so the chevron's
// layers (scripts/ring-chevron.mjs) pick the change up.
//
//   node scripts/chevron-bolts.mjs <in.webp> <out.webp> <style>
//
// styles: none | rivet | rivet-small | flush | hex | caps-only | pairs | panel
import sharp from "sharp"

const [IN, OUT, STYLE = "rivet"] = process.argv.slice(2)
// the bolts, in picture pixels: [x, y, the direction the surface runs (for painting out), on the V?]
const BOLTS = [
  // (centres measured on a 10x zoom of the picture)
  [368, 434.5, [0.51, 0.86], true], // top of the right leg
  [299, 529, [1, 0.03], true], // top of the bottom leg
  [413.5, 527, [0.74, 0.67], true], // the V's root
  [388.5, 420.8, [0.56, -0.83], false], // the ring piece above the chevron
  [290, 554, [1, 0], false], // the ring piece below it
]
const R = 6.6 // the old bolt with its rim and shadow, px
const LIGHT = [-0.55, -0.7, 0.45] // from the upper left, as the picture is lit

const { data, info } = await sharp(IN).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width, H = info.height
const px = (x, y, k) => {
  const xi = Math.max(0, Math.min(W - 1, Math.round(x))), yi = Math.max(0, Math.min(H - 1, Math.round(y)))
  return data[(yi * W + xi) * 3 + k]
}
const out = Buffer.from(data)
const set = (x, y, rgb, a = 1) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return
  const o = (y * W + x) * 3
  for (let k = 0; k < 3; k++) out[o + k] = Math.round(Math.max(0, Math.min(255, out[o + k] * (1 - a) + rgb[k] * a)))
}

for (const [bx, by, d] of BOLTS) {
  // paint out: across the disc, interpolate between the two points where a line along the surface
  // leaves it, plus the fine grain of a patch two diameters along
  const n = Math.hypot(d[0], d[1]), u = [d[0] / n, d[1] / n]
  for (let y = Math.floor(by - R - 2); y <= by + R + 2; y++)
    for (let x = Math.floor(bx - R - 2); x <= bx + R + 2; x++) {
      const qx = x + 0.5 - bx, qy = y + 0.5 - by, rho = Math.hypot(qx, qy)
      if (rho > R + 1.5) continue
      const t = qx * u[0] + qy * u[1], perp = [qx - t * u[0], qy - t * u[1]], pl = Math.hypot(...perp)
      if (pl >= R + 1) continue
      const half = Math.sqrt((R + 1) ** 2 - pl * pl)
      const a = [bx + perp[0] - u[0] * half, by + perp[1] - u[1] * half], b = [bx + perp[0] + u[0] * half, by + perp[1] + u[1] * half]
      const f = (t + half) / (2 * half)
      const off = 2.2 * R, gx = x + 0.5 + u[0] * off, gy = y + 0.5 + u[1] * off
      const fill = [0, 1, 2].map((k) => {
        const base = px(...a, k) * (1 - f) + px(...b, k) * f
        const avg = [[-1, 0], [1, 0], [0, -1], [0, 1]].reduce((s, [dx, dy]) => s + px(gx + dx, gy + dy, k), 0) / 4
        return base + 0.8 * (px(gx, gy, k) - avg)
      })
      set(x, y, fill, Math.max(0, Math.min(1, R + 1.5 - rho)))
    }
}

// the metal colour round a fastener, for shading the new one
const metal = (bx, by) => {
  const s = [0, 0, 0]
  let c = 0
  for (let a = 0; a < 12; a++) { const x = bx + 9 * Math.cos(a), y = by + 9 * Math.sin(a); for (let k = 0; k < 3; k++) s[k] += out[(Math.round(y) * W + Math.round(x)) * 3 + k]; c++ }
  return s.map((v) => v / c)
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const L = (() => { const l = Math.hypot(...LIGHT); return LIGHT.map((v) => v / l) })()
// draw a shape given by a function shade(dx, dy) -> [rgb, alpha] | null, supersampled 4x4
const draw = (bx, by, r, shade) => {
  for (let y = Math.floor(by - r - 3); y <= by + r + 3; y++)
    for (let x = Math.floor(bx - r - 3); x <= bx + r + 3; x++) {
      const acc = [0, 0, 0]
      let wa = 0
      for (let sy = 0; sy < 4; sy++)
        for (let sx = 0; sx < 4; sx++) {
          const s = shade(x + (sx + 0.5) / 4 - bx, y + (sy + 0.5) / 4 - by)
          if (!s) continue
          for (let k = 0; k < 3; k++) acc[k] += s[0][k] * s[1]
          wa += s[1]
        }
      if (wa > 0) set(x, y, acc.map((v) => v / wa), wa / 16)
    }
}
const dome = (bx, by, r) => {
  const m = metal(bx, by)
  // a soft contact shadow, then the dome
  draw(bx + 0.8, by + 0.9, r + 1.2, (dx, dy) => { const q = Math.hypot(dx, dy); return q < r + 1.2 ? [m.map((v) => v * 0.25), Math.min(1, (r + 1.2 - q)) * 0.8] : null })
  draw(bx, by, r, (dx, dy) => {
    const q = Math.hypot(dx, dy) / r
    if (q >= 1) return null
    const nz = Math.sqrt(1 - q * q * 0.85), N = [dx / r, dy / r, nz], l = Math.max(0, dot(N, L))
    const h = [0, 0, 2 * dot(N, L)].map((v, k) => 2 * dot(N, L) * N[k] - L[k])[2] // reflection z
    const spec = Math.pow(Math.max(0, h), 14) * 190
    return [m.map((v) => v * (0.3 + 1.15 * l) + spec), Math.min(1, (1 - q) * r * 1.2)]
  })
}
const flush = (bx, by, r) => {
  const m = metal(bx, by)
  draw(bx, by, r + 0.8, (dx, dy) => {
    const q = Math.hypot(dx, dy)
    if (q > r + 0.8) return null
    if (q > r - 0.8) { const lit = -(dx * L[0] + dy * L[1]) / q; return [m.map((v) => v * (0.5 - 0.35 * lit)), 1] } // the countersink's bevel
    const lit = 0.04 * (-(dx * L[0] + dy * L[1]))
    return [m.map((v) => v * (1.18 + lit)), 1]
  })
}
const hex = (bx, by, r) => {
  const m = metal(bx, by)
  draw(bx + 0.8, by + 0.9, r + 1, (dx, dy) => { const q = Math.hypot(dx, dy); return q < r + 1 ? [m.map((v) => v * 0.25), Math.min(1, r + 1 - q) * 0.8] : null })
  draw(bx, by, r, (dx, dy) => {
    // hexagon: max over three axes; facets lit by their outward direction, flat top
    const ang = Math.atan2(dy, dx), seg = Math.round(ang / (Math.PI / 3)) * (Math.PI / 3)
    const ext = dx * Math.cos(seg) + dy * Math.sin(seg)
    const lim = r * Math.cos(Math.PI / 6)
    if (ext > lim) return null
    if (ext > lim - 1.4) { const lit = -(Math.cos(seg) * L[0] + Math.sin(seg) * L[1]); return [m.map((v) => v * (0.7 + 0.9 * lit)), 1] }
    return [m.map((v) => v * 1.12), 1]
  })
}
const panel = (bx, by, r, d) => {
  const m = metal(bx, by), n = Math.hypot(d[0], d[1]), u = [d[0] / n, d[1] / n], v = [-u[1], u[0]]
  draw(bx, by, r + 2, (dx, dy) => {
    const a = dx * u[0] + dy * u[1], b = dx * v[0] + dy * v[1], ea = Math.abs(a) - r, eb = Math.abs(b) - r * 0.6
    const e = Math.max(ea, eb)
    if (e > 0.6) return null
    if (e > -0.6) { const side = ea > eb ? Math.sign(a) * (u[0] * L[0] + u[1] * L[1]) : Math.sign(b) * (v[0] * L[0] + v[1] * L[1]); return [m.map((c) => c * (0.75 - 0.7 * side)), 1] }
    return [m.map((c) => c * 0.7), 1]
  })
}

for (const [bx, by, d, onV] of BOLTS) {
  const n = Math.hypot(d[0], d[1]), u = [d[0] / n, d[1] / n]
  if (STYLE === "none") continue
  if (STYLE === "rivet") dome(bx, by, 3.3)
  else if (STYLE === "rivet-small") dome(bx, by, 2.5)
  else if (STYLE === "flush") flush(bx, by, 3.0)
  else if (STYLE === "hex") hex(bx, by, 4.0)
  else if (STYLE === "caps-only") { if (!onV) dome(bx, by, 2.8) }
  else if (STYLE === "pairs") { dome(bx - u[0] * 3.2, by - u[1] * 3.2, 2.1); dome(bx + u[0] * 3.2, by + u[1] * 3.2, 2.1) }
  else if (STYLE === "panel") panel(bx, by, 4.5, d)
  else throw new Error(`unknown style ${STYLE}`)
}
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 95 }).toFile(OUT)
console.log(`${OUT}: ${STYLE}`)
