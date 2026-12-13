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
const N = Number(SIZE), S = N / (2 * (R_OUT + 6)) // px per unit (the same scale as full-gate.mjs: comp.cjs, canon.cjs, end-gate.mjs read it so)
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

// ---- the chevrons: the opening's lit chevron, symmetric about its own axis. Its graphics are kept
// in design/gate/chevron-source/ (the opening's own layers are rebuilt from this gate, opening-gate.mjs).
// CHEV3_OFF=1 drops the bracket. CHEV_ONLY=plate,lamp,lock,lights picks the layers drawn (empty: no chevron); CHEV_ISOLATE=1 draws
// the chevrons alone on a transparent picture (no ring, no shadow, no glow)
const CHS = ROOT + "design/gate/chevron-source/"
const ONLY = process.env.CHEV_ONLY === undefined ? ["plate", "lamp", "", "lights"] : process.env.CHEV_ONLY.split(",").filter(Boolean).map((n) => (n === "lock" ? "" : n))
const ISOLATE = !!process.env.CHEV_ISOLATE
const chev = await sharp({ create: { width: 1600, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(ONLY.map((nm) => ({ input: CHS + `intro-ring-chevron${nm ? "-" + nm : ""}.png`, left: 215, top: 330 })))
  .raw().toBuffer()
const layer = async (nm) => sharp({ create: { width: 1600, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: CHS + `intro-ring-chevron-${nm}.png`, left: 215, top: 330 }]).raw().toBuffer()
const LAMP = await layer("lamp"), LIGHTS = await layer("lights")
const layerA = (buf, x, y) => { if (x < 0 || y < 0 || x >= 1599 || y >= 899) return 0; return buf[((y | 0) * 1600 + (x | 0)) * 4 + 3] / 255 }
const chevAt = (x, y, k) => {
  if (x < 0 || y < 0 || x >= 1599 || y >= 899) return 0
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = (y0 * 1600 + x0) * 4 + k
  return chev[q] * (1 - fx) * (1 - fy) + chev[q + 4] * fx * (1 - fy) + chev[q + 6400] * (1 - fx) * fy + chev[q + 6404] * fx * fy
}
const src = (r, phi, k, ax) => { const pa = ((C + ax + phi) * Math.PI) / 180; return chevAt(CX + r * Math.sin(pa) - 0.5, CY - r * Math.cos(pa) - 0.5, k) }
// the axis and footprint always from the whole chevron, whichever layers are drawn
const chevF = ONLY.length === 4 ? chev : await sharp({ create: { width: 1600, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(["plate", "lamp", "", "lights"].map((nm) => ({ input: CHS + `intro-ring-chevron${nm ? "-" + nm : ""}.png`, left: 215, top: 330 }))).raw().toBuffer()
const srcF = (r, phi, k, ax) => { const pa = ((C + ax + phi) * Math.PI) / 180, x = CX + r * Math.sin(pa) - 0.5, y = CY - r * Math.cos(pa) - 0.5; if (x < 0 || y < 0 || x >= 1599 || y >= 899) return 0; const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = (y0 * 1600 + x0) * 4 + k; return chevF[q] * (1 - fx) * (1 - fy) + chevF[q + 4] * fx * (1 - fy) + chevF[q + 6400] * (1 - fx) * fy + chevF[q + 6404] * fx * fy }
// its axis: the turn at which its two halves match best
let AX = 0, best = Infinity
for (let ax = -3; ax <= 3; ax += 0.05) {
  let e = 0
  for (let r = 880; r < 1100; r += 3) for (let ph = 0.3; ph < 9; ph += 0.3) e += Math.abs(srcF(r, ph, 3, ax) - srcF(r, -ph, 3, ax))
  if (e < best) { best = e; AX = ax }
}
// the chevron's outline cut clean: along the outer side of each leg of the V the source still
// carries a dark band of the gate it was painted on. Kept: the leg's light band, out to CUT.w units
// from the axis at r = CUT.r, widening CUT.s units per unit of radius, all the way out: the end caps
// beyond it (wings with the outer rivets) go too (CUT.cap: radius above which they would stay). Source units (the chevron before CHEV.scale).
// CHEV_CUT='{"w","s","r","cap"}' to tune; '{"w":0}' keeps the source as it is
const CUT = { w: 61, s: 0.82, r: 1024, cap: 1e9, ...JSON.parse(process.env.CHEV_CUT ?? "{}") }
if (CUT.w > 0)
  for (const buf of new Set([chev, chevF]))
    for (let y = 330; y < 620; y++) for (let x = 215; x < 480; x++) {
      const dx = x + 0.5 - CX, dy = y + 0.5 - CY, r = Math.hypot(dx, dy)
      let ph = (Math.atan2(dx, -dy) * 180) / Math.PI - (C + AX)
      ph = ((ph + 540) % 360) - 180
      const t = Math.abs((ph * Math.PI * r) / 180), lim = r >= CUT.cap ? 1e9 : CUT.w + CUT.s * (r - CUT.r)
      const k = Math.max(0, Math.min(1, lim - t + 0.5))
      buf[(y * 1600 + x) * 4 + 3] = Math.round(buf[(y * 1600 + x) * 4 + 3] * k)
    }
// the chevron's outer edge round the ring, not a shallow V: in the source it is lower on the lamp
// than at the ends of the legs. Each ray from the ring's centre is carried up to EDGE.rt (the colour
// of its last pixels extruded outwards, where one lies lower) and anything beyond EDGE.rt is cut, so the edge is a circle; at 1069.6 (the lamp's own top) the legs lose their last few units and nothing is added.
// CHEV_EDGE='{"rt":1069.6}' (source units); '{"rt":0}' leaves the edge as it is
const EDGE_ = { rt: 1069.6, ...JSON.parse(process.env.CHEV_EDGE ?? "{}") }
if (EDGE_.rt > 0) {
  const topAt = new Float32Array(1400) // by |angle| in 1/20 degree
  const polar = (x, y) => { const dx = x + 0.5 - CX, dy = y + 0.5 - CY, r = Math.hypot(dx, dy); let ph = (Math.atan2(dx, -dy) * 180) / Math.PI - (C + AX); ph = ((ph + 540) % 360) - 180; return [r, ph] }
  for (let y = 330; y < 620; y++) for (let x = 215; x < 480; x++) if (chevF[(y * 1600 + x) * 4 + 3] > 128) { const [r, ph] = polar(x, y), b = Math.round(Math.abs(ph) * 20); if (b < 1400 && r > topAt[b]) topAt[b] = r }
  for (let b = 1; b < 1399; b++) if (!topAt[b]) topAt[b] = Math.max(topAt[b - 1], topAt[b + 1]) // gaps between bins
  const smp = (buf, x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, o = []; for (let k = 0; k < 4; k++) { const q = (y0 * 1600 + x0) * 4 + k; o.push(buf[q] * (1 - fx) * (1 - fy) + buf[q + 4] * fx * (1 - fy) + buf[q + 6400] * (1 - fx) * fy + buf[q + 6404] * fx * fy) } return o }
  for (const buf of new Set([chev, chevF])) {
    const orig = Buffer.from(buf)
    for (let y = 330; y < 620; y++) for (let x = 215; x < 480; x++) {
      const [r, ph] = polar(x, y), b = Math.round(Math.abs(ph) * 20), o = (y * 1600 + x) * 4
      if (b >= 1400 || !topAt[b] || topAt[b] > 1090 || Math.abs(ph) > 12) continue
      if (r > topAt[b] - 1 && r <= EDGE_.rt + 1) {
        // carried up from just under the old edge, along the same ray
        const pa = ((C + AX + ph) * Math.PI) / 180, rr = topAt[b] - 2.5, c = smp(orig, CX + rr * Math.sin(pa) - 0.5, CY - rr * Math.cos(pa) - 0.5)
        const k = Math.max(0, Math.min(1, r - (topAt[b] - 1))) // soft start
        for (let q = 0; q < 4; q++) buf[o + q] = Math.round(orig[o + q] * (1 - k) + c[q] * k)
      }
      if (r > EDGE_.rt) buf[o + 3] = Math.round(buf[o + 3] * Math.max(0, Math.min(1, EDGE_.rt + 0.5 - r)))
    }
  }
}
// the bezel (lem) round the two panels of light slots: CHEV_LEM='{"a":2,"b":2,"hi":0.7,"dark":0.6,"order":"hi-dark"}'
// (a, b = width in source px of the inner and the outer band; the inner band is lightened by hi, the
// outer one darkened by dark; "dark-hi" swaps them). The slots of a panel are closed into one shape first.
const LEM = process.env.CHEV_LEM ? { a: 2, b: 2, hi: 0.7, dark: 0.6, order: "hi-dark", ...JSON.parse(process.env.CHEV_LEM) } : null
let LEMBUF = null
if (LEM) {
  const A = Buffer.alloc(1600 * 900)
  const fl = await layer("lights")
  for (let i = 0; i < 1600 * 900; i++) A[i] = fl[i * 4 + 3]
  const closed = await sharp(A, { raw: { width: 1600, height: 900, channels: 1 } }).blur(3).threshold(22).extractChannel(0).raw().toBuffer()
  // dilation by a disc of radius n (a max filter, separable square then trimmed by the circle test)
  const grow = async (buf, n) => {
    if (n <= 0) return buf
    const out = Buffer.alloc(1600 * 900)
    for (let y = 300; y < 650; y++) for (let x = 200; x < 520; x++) {
      let hit = 0
      for (let dy = -n; dy <= n && !hit; dy++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dy * dy <= n * n + 0.5 && buf[(y + dy) * 1600 + x + dx]) { hit = 255; break }
      out[y * 1600 + x] = hit
    }
    return out
  }
  const d1 = await grow(closed, Math.round(LEM.a)), d2 = await grow(closed, Math.round(LEM.a + LEM.b))
  const soft = async (buf) => sharp(buf, { raw: { width: 1600, height: 900, channels: 1 } }).blur(0.7).extractChannel(0).raw().toBuffer()
  const ra = await soft(Buffer.from(d1.map((v, i) => Math.max(0, v - closed[i])))), rb = await soft(Buffer.from(d2.map((v, i) => Math.max(0, v - d1[i]))))
  LEMBUF = { ra, rb }
}
const lemAt = (buf, r, phi) => { const pa = ((C + AX + phi) * Math.PI) / 180, x = CX + r * Math.sin(pa) - 0.5, y = CY - r * Math.cos(pa) - 0.5; if (x < 0 || y < 0 || x >= 1599 || y >= 899) return 0; const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = y0 * 1600 + x0; return (buf[q] * (1 - fx) * (1 - fy) + buf[q + 1] * fx * (1 - fy) + buf[q + 1600] * (1 - fx) * fy + buf[q + 1601] * fx * fy) / 255 }
const srcL = (buf, r, phi) => { const pa = ((C + AX + phi) * Math.PI) / 180; return layerA(buf, CX + r * Math.sin(pa) - 0.5, CY - r * Math.cos(pa) - 0.5) }
// its footprint: half width (units) at each radius, and where its lamp is
const CHW = new Float32Array(1200)
let lampR = 0, lampN = 0
for (let r = 850; r < 1100; r++) {
  for (let ph = 0; ph < 12; ph += 0.05) if (srcF(r, -ph, 3, AX) > 128) CHW[r] = (ph * Math.PI * r) / 180
  if (srcL(LAMP, r, 0) > 0.5) { lampR += r; lampN++ }
}
lampR /= lampN || 1
if (process.env.CHW_DUMP) { const rows = []; for (let r = 900; r < 1100; r += 10) rows.push(r + ":" + CHW[r].toFixed(0)); let lr = []; for (let r = 900; r < 1100; r += 10) { let w = 0; for (let ph = 0; ph < 12; ph += 0.05) if (srcL(LAMP, r, -ph) > 0.5) w = (ph * Math.PI * r) / 180; lr.push(r + ":" + w.toFixed(0)) } console.log("CHW", rows.join(" ")); console.log("LAMP", lr.join(" "), "lampR", lampR.toFixed(0)); process.exit(0) }
// how the chevron is fitted into this gate (CHEV='{...}')
const CH = { match: 0, shadow: 0, mount: 0, glow: 0, lights: 1, lamp: [1, 1, 1], bright: 1, contrast: 1, warm: [1, 1, 1], scale: 1, ...JSON.parse(process.env.CHEV ?? "{}") }
// CH.flush = r: the chevron's outer edge sits exactly at r (the gate's own outer edge is 1084): it is
// carried outwards (CH.shift, units) from where scaling about its lamp would leave it. CH.shift sets it by hand.
const SH = CH.flush ? CH.flush - lampR - (EDGE_.rt - lampR) * CH.scale : (CH.shift ?? 0)
const rsOf = (r) => lampR + (r - lampR - SH) / CH.scale // a gate radius -> the chevron's own (source) radius
// ---- the chevron drawn like the gate (CHEV2='{...}'): the same metal and light, 10 % bigger than
// the opening's (tip 945, top 1086, arms opening 0.9 units per unit of radius, about its lamp)
const CV = process.env.CHEV2 ? { k: 1.1, wings: 0, wingH: 30, arm: 38, bev: 4, step: 0, slats: 0, slatGlow: 0.5, ridge: 0, bolts: 1, lamp: [1, 0.55, 0.12], facets: 1, housing: 0, notch: 0, accent: 0, round: 0, ...JSON.parse(process.env.CHEV2) } : null
const RT = 945, RO = 1086, SL = 0.9, NL = Math.hypot(1, SL), LC = 1024
const CHEVRON = (t, r) => {
  const rr = LC + (r - LC) / CV.k, tt = Math.abs(t) / CV.k
  const outerV = (SL * (rr - RT) - tt) / NL, top = RO - rr
  let dv = Math.min(outerV, top), wing = -1
  if (CV.wings) wing = Math.min(top, rr - (RO - CV.wingH), SL * (RO - RT) + CV.wings - tt)
  const d = Math.max(dv, wing)
  if (d <= 0) return CV.housing && Math.min((SL * (rr - RT) + 16 - tt) / NL, rr - RT - 10) > 0 ? { housing: 1 } : null
  const bevel = CV.round ? Math.sin((Math.PI / 2) * cl(d / CV.bev)) : ss(0, CV.bev, d)
  let h = 13 + 6 * bevel, m = d < CV.bev ? "rim" : "plate", ec = null
  // the window for the lamp: an inner triangle
  const win = Math.min((SL * (rr - RT) - tt) / NL - CV.arm, RO - 16 - rr)
  if (CV.step && win > -10 && win <= 0) { h -= 2.5 * ss(-10, -8, win); m = "plate" }
  if (CV.ridge) { const mid = Math.abs((SL * (rr - RT) - tt) / NL - CV.arm / 2); if (mid < 2.2 && win < 0 && rr < RO - 16) h -= 1.6 * ss(2.2, 0.8, mid) }
  if (CV.notch) { const nd = Math.hypot(tt, RO - rr); if (nd < 14) h -= 4 * ss(14, 10, nd) }
  if (CV.slats && win < -4 && dv > CV.bev + 2) {
    // lit slats across the arms near the top
    const f = (((rr - (RO - 80)) % 10) + 10) % 10
    if (rr > RO - 80 && rr < RO - 18 && f < 4.2) { h -= 1.6; m = "dark"; if (CV.slats > 1) ec = CV.lamp.map((v) => v * CV.slatGlow * ss(0, 1.2, Math.min(f, 4.2 - f))) }
  }
  if (CV.accent && Math.abs(d - CV.bev - 3) < 1.4 && win < -3) m = "accent"
  if (win > 0) {
    // recessed lamp glass with a lip; facets from its centre to its corners
    h = 8 - 3 * ss(0, 3, win); m = "dark"
    const cy = RO - 16 - (RO - 16 - (RT + CV.arm * NL / SL)) / 3, ddx = tt, ddy = rr - cy
    let fac = 1
    if (CV.facets) { const a1 = Math.abs(Math.atan2(ddx, -ddy)), f2 = Math.abs(Math.atan2(ddx, ddy) - 0.95); fac = 0.82 + 0.18 * ss(0, 6, Math.min(Math.abs(ddx), Math.abs(f2 * Math.hypot(ddx, ddy)))) }
    const core = Math.exp(-((Math.hypot(ddx, ddy * 1.2) / 34) ** 2)), deep = CV.lamp.map((v, k) => v * [0.78, 0.2, 0.05][k])
    const hot = [1, 0.72, 0.32], g = Math.pow(core, 1.1)
    ec = deep.map((v, k) => fac * (0.35 + 0.65 * ss(0, 5, win)) * (v * (1 - g) + (hot[k] * 0.6 + CV.lamp[k] * 0.4) * g))
  }
  if (CV.bolts) for (const [bt, br] of [[0, RT + 18], ...(CV.wings ? [[SL * (RO - RT) + CV.wings - 12, RO - CV.wingH / 2]] : [[SL * (RO - 12 - RT) - 14, RO - 12]])]) {
    const q = Math.hypot(tt - bt, rr - br); if (q < 4.5) { h += 2.5 * Math.sqrt(1 - (q / 4.5) ** 2); m = "rim" }
  }
  return { h, m, ec, cover: cl(d * S * CV.k + 0.5) }
}
// ---- a bracket the original chevron is welded on (CHEV3='{...}'): drawn in the gate's metal, behind
// the chevron, following its V with a margin, wings along the ring's edge (in units of the opening's
// chevron, scaled with it about its lamp)
// CHEV4='{...}': the chevron seated in the outer ring without a bracket (pocket, collar, keystone,
// land, lip, plinth, steps, frame grooves, bolts, cz = the gap the blocks leave for it)
const SK = process.env.CHEV4 && !process.env.CHEV3_OFF ? JSON.parse(process.env.CHEV4) : null // CHEV3_OFF: no mount at all
const BR = process.env.CHEV3 && !process.env.CHEV3_OFF && !SK ? { k: 1.1, m: 12, wings: 30, slats: "h", bolts: 1, weld: 1, step: 0, cz: 9, notch: 0, align: "edge", wingH: 34, top: 1084, ...JSON.parse(process.env.CHEV3) } : null
// how far inside the bracket a point is (real units; negative outside)
const brD = (t, r) => {
  const k = BR.k, rr = 1024 + (r - 1024) / k, tt = Math.abs(t) / k
  const v = ((0.9 * (rr - 945) + BR.m - tt) / 1.345) * k, bot = (rr - (945 - BR.m * 0.7)) * k, top = BR.top - r
  let d = Math.min(v, bot, top), inWing = 0
  if (BR.wings) {
    const rrTop = 1024 + (BR.top - 1024) / k, half = (0.9 * (rrTop - 945) + BR.m + BR.wings) * k
    const w0 = BR.align === "tier" ? 1030 : BR.top - BR.wingH * k
    const w = Math.min(top, r - w0, half - Math.abs(t))
    if (w > d) { d = w; inWing = 1 }
  }
  return { d, inWing, rr, tt, side: tt - (0.9 * (rr - 945) + BR.m) }
}
const BRACKET = (t, r) => {
  const { d, inWing, rr, tt, side } = brD(t, r)
  if (d <= 0) return null
  let h = 13 + 3 * ss(0, 3, d), m = d < 3 ? "rim" : "plate"
  if (BR.step && inWing && r < BR.top - 22) h -= 2
  if (BR.slats && inWing && side > 4 && d > 4) {
    if (BR.slats === "h") { const f = (((r - 1000) % 7) + 7) % 7; if (f < 3) { h -= 1.4 * ss(0, 0.8, Math.min(f, 3 - f)); m = "dark" } }
    if (BR.slats === "v") { const f = ((tt % 8) + 8) % 8; if (f < 3.4) { h -= 1.6 * ss(0, 0.8, Math.min(f, 3.4 - f)); m = "dark" } }
  }
  if (BR.weld && d < 3.2) { h = 12 + 1.8 * Math.sin((Math.PI * d) / 3.2) * (0.75 + 0.25 * Math.sin((rr + tt) * 1.7)); m = "rim" }
  if (BR.bolts && inWing) {
    const rrTop = 1024 + (BR.top - 1024) / BR.k, half = (0.9 * (rrTop - 945) + BR.m + BR.wings) * BR.k, rb = BR.align === "tier" ? 1055 : BR.top - (BR.wingH * BR.k) / 2
    for (const bt of [half - 10, half - BR.wings * BR.k + 6]) { const q = Math.hypot(Math.abs(t) - bt, r - rb); if (q < 4.5) { h += 2.5 * Math.sqrt(1 - (q / 4.5) ** 2); m = "rim" } }
  }
  return { h, m }
}
// ---- the surface: height h (units), albedo, specular, emission, per pixel
const NP = N * N
const H = new Float32Array(NP), ALB = new Float32Array(NP * 3), SPEC = new Float32Array(NP), SHIN = new Float32Array(NP), EMI = new Float32Array(NP), ALPHA = new Float32Array(NP), EMC = new Float32Array(NP * 3)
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
const AN = { rim: [0.3, 0.31, 0.33], plate: [0.19, 0.195, 0.21], track: [0.11, 0.115, 0.125], dark: [0.135, 0.14, 0.15], patina: [0.07, 0.07, 0.075], pat: 0.3, wear: 0.7, spec: 0.75, cells: 32 }
const tint = (c, t) => c.map((v, i) => v * t[i])
const BLUE = [0.25, 0.55, 1]
const RIDGE = { k: "round", r0: 958, r1: 970, h0: 7, a: 4, m: "rim" }
const EDGE = (r0) => ({ k: "round", r0, r1: 1084, h0: 2, a: 7, m: "rim", half: 1 })
// the outer ring in the manner of the SG-1 and Atlantis gates (dark anthracite), 32 symbol cells
Object.assign(STYLES, {
  sg1:      { ...AN, outer: [RIDGE, { k: "rib", r0: 970, r1: 1010, h: 3, a: 4, p: 0.7, w: 0.35, m: "dark" }, { k: "flat", r0: 1010, r1: 1022, h: 9, m: "rim" },
              { k: "blocks", r0: 1022, r1: 1078, h: 8, a: 5, n: 3, gap: 1.2, taper: 0.6, m: "plate", bolts: { r: [1036, 1064], p: 40 / 3, off: 20 / 3 } }, EDGE(1078)] },
  sg1heavy: { ...AN, ao: process.env.GAO ? +process.env.GAO : 0.32, rim: tint(AN.rim, [0.95, 0.95, 0.95]), outer: [RIDGE, { k: "rib", r0: 970, r1: 1030, h: 2, a: 9, p: process.env.RIBP ? +process.env.RIBP : 1.1, w: 0.42, m: "dark" },
              { k: "blocks", r0: 1030, r1: 1080, h: 8, a: 7, n: 2, gap: 1.6, taper: 1, m: "plate" }, EDGE(1080)] },
  sg1steps: { ...AN, outer: [RIDGE, { k: "flat", r0: 970, r1: 985, h: 9, m: "plate" }, { k: "rib", r0: 985, r1: 1015, h: 3, a: 4, p: 0.6, w: 0.3, m: "dark" },
              { k: "flat", r0: 1015, r1: 1028, h: 10, m: "rim" }, { k: "flat", r0: 1028, r1: 1050, h: 12, m: "plate" },
              { k: "blocks", r0: 1050, r1: 1080, h: 12, a: 4, n: 4, gap: 0.9, taper: 0.3, m: "plate" }, EDGE(1080)] },
  atlantis: { ...AN, rim: [0.28, 0.3, 0.34], plate: [0.17, 0.185, 0.215], ecol: BLUE, outer: [{ k: "round", r0: 958, r1: 1000, h0: 6, a: 6, m: "rim" },
              { k: "light", r0: 1000, r1: 1012, h: 4, em: 0.4, m: "dark" }, { k: "round", r0: 1012, r1: 1084, h0: 3, a: 12, m: "plate", seams: { p: 10, off: 5 } }] },
  atlseg:   { ...AN, rim: [0.28, 0.3, 0.34], plate: [0.17, 0.185, 0.215], outer: [RIDGE, { k: "panels", r0: 970, r1: 1076, h: 9, p: 40 / 6, off: 0, alt: 3, m: "plate" }, EDGE(1076)] },
  hybrid:   { ...AN, outer: [RIDGE, { k: "rib", r0: 970, r1: 1005, h: 3, a: 4, p: 0.7, w: 0.35, m: "dark" }, { k: "round", r0: 1005, r1: 1084, h0: 3, a: 10, m: "plate", seams: { p: 20, off: 10 } }] },
  ribs:     { ...AN, plate: [0.16, 0.16, 0.17], outer: [RIDGE, { k: "rib", r0: 970, r1: 1060, h: 2, a: 6, p: 2, w: 0.5, m: "plate" }, { k: "flat", r0: 1060, r1: 1078, h: 9, m: "rim" }, EDGE(1078)] },
  atldouble:{ ...AN, rim: [0.28, 0.3, 0.34], plate: [0.17, 0.185, 0.215], ecol: BLUE, outer: [RIDGE, { k: "flat", r0: 970, r1: 990, h: 5, m: "dark" }, { k: "round", r0: 990, r1: 1004, h0: 5, a: 5, m: "rim" },
              { k: "light", r0: 1004, r1: 1016, h: 4, em: 0.35, m: "dark" }, { k: "round", r0: 1016, r1: 1030, h0: 5, a: 5, m: "rim" }, { k: "panels", r0: 1030, r1: 1084, h: 9, p: 40 / 3, off: 20 / 3, dome: 3, edge: 1, m: "plate" }] },
  riveted:  { ...AN, outer: [RIDGE, { k: "rib", r0: 970, r1: 1000, h: 3, a: 4, p: 0.7, w: 0.35, m: "dark" },
              { k: "panels", r0: 1000, r1: 1078, h: 9, p: 10, off: 5, m: "plate", bolts: { r: [1010, 1068], p: 2.5, off: 1.25 } }, EDGE(1078)] },
  louvres:  { ...AN, rim: [0.28, 0.3, 0.34], plate: [0.17, 0.185, 0.215], ecol: BLUE, outer: [RIDGE, { k: "flat", r0: 970, r1: 985, h: 8, m: "rim" },
              { k: "rib", r0: 985, r1: 1058, h: 9, a: -2.5, p: 2.5, w: 0.12, m: "plate" }, { k: "light", r0: 1058, r1: 1068, h: 5, em: 0.35, m: "dark" }, EDGE(1068)] },
})
const ST = { ...STYLES[process.env.GATE_STYLE ?? "bronze"], ...(process.env.STONE ? JSON.parse(process.env.STONE) : {}) }
// STONE='{"stone": {grain, crack, pits, chips}, rim, plate, track, dark, spec, patina, pat, metalRims}': the
// same gate cut in stone: speckled grain, cracks, pitting, chipped edges, no circular brushing
const CELLS = ST.cells ?? 45, CD = 360 / CELLS
const ECOL = ST.ecol ?? [1, 0.47, 0.12]
// the outer ring, tier by tier from the inside out
const OUTER = (r, th, arc) => {
  const T = ST.outer.find((t) => r >= t.r0 && r < t.r1) ?? ST.outer[ST.outer.length - 1]
  const u = cl((r - T.r0) / (T.r1 - T.r0)), q = { h: T.h ?? 0, m: T.m, em: 0 }
  const chamfer = (c) => c * (ss(T.r0 + c, T.r0, r) + ss(T.r1 - c, T.r1, r))
  if (T.k === "round") q.h = T.h0 + T.a * (T.half ? Math.cos((Math.PI / 2) * u) : Math.sin(Math.PI * u))
  if (T.k === "flat") q.h = T.h - chamfer(2)
  if (T.k === "rib") { const f = arc(angDist(th, T.p, 0)) / arc(T.p); q.h = T.h + T.a * ss(T.w, T.w * 0.45, f) - chamfer(1.5) }
  if (T.k === "light") { q.h = T.h - 2 * ss(T.r0 + 2, T.r0, r) * 0 ; q.em = T.em * Math.exp(-(((r - (T.r0 + T.r1) / 2) / ((T.r1 - T.r0) / 5)) ** 2)) }
  if (T.k === "blocks") {
    q.h = T.h - chamfer(1.5)
    const ph = ((th % 40) + 40) % 40, cz = SK && SK.cz ? SK.cz : BR ? BR.cz : 9, len = (40 - 2 * cz) / T.n
    for (let b = 0; b < T.n; b++) {
      const half = (len - T.gap) / 2 - T.taper * u, c = cz + len * (b + 0.5)
      const ed = Math.min(arc(half - Math.abs(ph - c)), (r - T.r0 - 2), (T.r1 - 2 - r))
      let e2 = ed
      if (BR && BR.notch) { const phi = ((((th + 20) % 40) + 40) % 40) - 20; e2 = Math.min(ed, -brD(arc(phi), r).d - BR.notch) }
      if (e2 > 0) { q.h = T.h + T.a * ss(0, 3, e2); q.m = T.m }
    }
  }
  if (T.k === "panels") {
    const sd = arc(angDist(th, T.p, T.off)), idx = Math.floor((((th - T.off) / T.p) % 1e4 + 1e4))
    q.h = T.h + (T.alt && idx % 2 ? T.alt : 0) + (T.dome ? T.dome * Math.sin(Math.PI * u) : 0) - 5 * ss(3, 0.8, sd) - chamfer(2)
  }
  if (SK) {
    // CHEV4: how the chevron is seated in the outer ring (no wings). e = distance outside the
    // chevron's outline (negative inside it), phi = degrees from the nearest chevron's axis
    const phi = ((((th + 20) % 40) + 40) % 40) - 20, aphi = Math.abs(phi), at = arc(aphi)
    const ri = Math.round(cl(rsOf(r), 850, 1099)), hw = CHW[ri] * CH.scale
    const tipR = lampR - (lampR - 945) * CH.scale + SH
    const e = hw > 0 ? (at - hw) * 0.74 : Math.hypot(at, Math.max(0, tipR - r))
    const prof = (lo, hi, x) => ss(lo, lo + 1.5, x) * ss(hi, hi - 1.5, x) // 0..1 inside [lo, hi], chamfered
    for (const P of [].concat(SK.plinth ?? [])) { // trapezoid plinths under the chevron (radial sides, r0 out to the rim); several = levels
      const u = cl((r - P.r0) / (1084 - P.r0)), half = arc(P.a0 + (P.a1 - P.a0) * u)
      const k = prof(-half, half, at * Math.sign(phi || 1)) * prof(P.r0, 1084, r)
      if (k > 0) { q.h = q.h * (1 - k) + P.h * k; if (k > 0.5) q.m = P.m ?? "plate" }
    }
    if (SK.keystone) { // the block under the chevron is one wedge (an arch's keystone)
      const K = SK.keystone, kr0 = K.r0 ?? 1030
      if (r >= kr0 && r < 1080) {
        const ed = Math.min(arc(K.a - aphi), r - kr0 - 1.5, 1080 - 1.5 - r)
        if (aphi < K.a + 1.2) { q.h = ed > 0 ? 8 + (K.h ?? 9) * ss(0, 3, ed) : 6; q.m = ed > 0 ? "plate" : "dark" }
      }
    }
    if (SK.land) { // the ribs and blocks give way to a smooth band under the chevron
      const L = SK.land, k = ss(L.a + 0.8, L.a, aphi) * ss(L.r0 ?? 970, (L.r0 ?? 970) + 2, r) * ss(1080, 1078, r)
      if (k > 0) { q.h = q.h * (1 - k) + L.h * k; if (k > 0.5) q.m = L.m ?? "plate" }
    }
    if (SK.lip) { // the outer rim swells over the chevron's head
      const Lp = SK.lip, k = ss(Lp.a, Lp.a * 0.6, aphi) * ss(1062, 1074, r)
      q.h += Lp.h * k * Math.sin(Math.PI * cl((r - 1060) / 26))
    }
    if (SK.collar) { // a raised rim round the outline
      const C = SK.collar, x = e - C.m
      if (x > 0 && x < C.w && r > 958) { q.h = Math.max(q.h, C.h + 2 * Math.sin((Math.PI * x) / C.w)); q.m = "rim" }
    }
    for (const st of SK.steps ?? []) if (e < st.m && r > 958) { const k = ss(st.m, st.m - 1.5, e); q.h = q.h * (1 - k) + st.h * k; q.m = st.mat ?? "plate" }
    if (SK.pocket) { // a recess fitted to the outline: the chevron sits in it
      const Pk = SK.pocket
      if (e < Pk.m && r > 958) { const k = ss(Pk.m, Pk.m - (Pk.wall ?? 2.5), e); q.h = q.h * (1 - k) + Pk.f * k; if (k > 0.5) q.m = Pk.mat ?? "dark" }
    }
    for (const fr of SK.frame ?? []) if (r > 960) q.h -= fr.d * ss(fr.w, fr.w * 0.4, Math.abs(e - fr.m))
    if (SK.bolts) for (const rb of SK.bolts.r) {
      const ri2 = Math.round(cl(rsOf(rb), 850, 1099)), bt = CHW[ri2] * CH.scale + SK.bolts.m / 0.74
      const qd = Math.hypot(at - bt, r - rb)
      if (qd < 4.5) { q.h += 2.5 * Math.sqrt(1 - (qd / 4.5) ** 2); q.m = "rim" }
    }
  }
  if (CH.mount) {
    // a housing the chevron sits in: its footprint plus a margin, raised (or cut in when negative)
    const phi = ((((th + 20) % 40) + 40) % 40) - 20, ri = Math.round(cl(rsOf(r), 850, 1099))
    const hw = CHW[ri] * CH.scale + 14 + (r - 990) * 0.08
    const ed = Math.min(hw - arc(Math.abs(phi)), r - 978)
    if (hw > 14 && ed > 0) { q.h += CH.mount * ss(0, 4, ed); q.m = "plate" }
  }
  if (T.seams) q.h -= 4 * ss(2.5, 0.7, arc(angDist(th, T.seams.p, T.seams.off)))
  if (T.bolts) for (const rb of T.bolts.r) { const d = Math.hypot(arc(angDist(th, T.bolts.p, T.bolts.off)), r - rb); if (d < 4.5) { q.h = Math.max(q.h, q.h + 2.5 * Math.sqrt(1 - (d / 4.5) ** 2)); q.m = "rim" } }
  return q
}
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
    if (r < R_IN - 3 || r > R_OUT + (CV ? 12 : 3)) continue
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
      const dd = arc(angDist(th, CD, CD / 2)) // dividers between cells (cells centred on k * CD deg)
      if (dd < 5) { h = Math.max(h, 4 * ss(5, 2.6, dd)); if (dd < 4) { alb = STEEL; sp = 0.75; sh = 70 } }
      // a stud at each end of each divider
      for (const rs of [849, 950]) {
        const q = Math.hypot(dd, r - rs)
        if (q < 4.2) { h = Math.max(h, 4 + 2.2 * Math.sqrt(1 - (q / 4.2) ** 2)); alb = STEEL; sp = 0.9; sh = 80 }
      }
    } else if (ST.outer) {
      const q = OUTER(r, th, arc)
      h = q.h; alb = q.m === "rim" ? STEEL : q.m === "dark" ? DARK : PLATE; sp = q.m === "rim" ? 0.8 : 0.45; sh = q.m === "rim" ? 70 : 40; em = q.em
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
    let ecol = null
    if (BR && r > 900) {
      const phi = ((((th + 20) % 40) + 40) % 40) - 20, q = BRACKET((phi * Math.PI * r) / 180, r)
      if (q) { h = q.h; em = 0; alb = q.m === "rim" ? STEEL : q.m === "dark" ? DARK : PLATE; sp = q.m === "rim" ? 0.8 : 0.45; sh = q.m === "rim" ? 70 : 40 }
    }
    if (CV && r > 900) {
      const phi = ((((th + 20) % 40) + 40) % 40) - 20, q = CHEVRON((phi * Math.PI * r) / 180, r)
      if (q && q.housing) { h += 4; alb = PLATE }
      else if (q) {
        h = q.h; ecol = q.ec; em = 0
        alb = q.m === "rim" ? STEEL : q.m === "dark" ? DARK : q.m === "accent" ? [0.42, 0.3, 0.18] : PLATE
        sp = q.m === "rim" ? 0.85 : q.m === "dark" ? 0.35 : 0.5; sh = q.m === "rim" ? 75 : 45
        ALPHA[p] = Math.max(ALPHA[p], q.cover)
      }
    }
    // circular brushing everywhere (varies across the radius only)
    const br0 = 0.94 + 0.08 * vnoise(r * 2.3) + 0.04 * vnoise(r * 9.1 + th * 0.02)
    // wear: large soft patches and fine grain, so it is metal that has been used, not a drawing
    const wear = fbm(dx / 55, dy / 55) * ST.wear + 0.5 * (1 - ST.wear), grain = vn2(dx / 2.2, dy / 2.2)
    const br = br0 * (0.8 + 0.34 * wear) * (0.94 + 0.1 * grain)
    // fine scratches along the ring
    const scr = vnoise(r * 0.9 + 37) > 0.93 && vnoise(th * 0.7 + r * 0.05) > 0.6 ? 1.15 : 1
    let brS = br
    if (ST.stone && !(ST.metalRims && alb === STEEL)) {
      const g = ST.stone
      // speckle and mottling instead of brushing
      brS = (0.82 + 0.3 * fbm(dx / 40 + 3, dy / 40 + 7)) * (1 + (g.grain ?? 0.15) * (hash2(Math.floor(dx * 1.7), Math.floor(dy * 1.7)) - 0.5) * 2)
      // damage only from damageR0 out (default 958: the outer ring; the symbol track stays whole)
      const dmg = r >= (g.damageR0 ?? 958) ? 1 : 0
      // cracks, irregular: the field is warped, their width and depth wander, some deep, some faint
      if (dmg) {
        const wx = dx + 38 * (fbm(dx / 90 + 2, dy / 90 + 8) - 0.5), wy = dy + 38 * (fbm(dx / 90 + 6, dy / 90 + 1) - 0.5)
        const cK = g.crack ?? 0.5
        // long cracks
        const c1 = 1 - Math.abs(2 * fbm(wx / 120 + 11, wy / 120 + 5) - 1)
        const w1 = 0.045 * cK * (0.25 + 1.5 * fbm(dx / 45 + 4, dy / 45 + 9)) // wider and narrower along their run
        const d1 = 1 + 4.5 * Math.pow(fbm(dx / 60 + 13, dy / 60 + 2), 2) // deep in places, shallow elsewhere
        if (c1 > 1 - w1) { const t = (c1 - (1 - w1)) / w1; h -= d1 * t; brS *= 1 - (0.25 + 0.4 * (d1 / 5.5)) * t }
        // hairline cracks, only in some patches
        const patch = ss(0.55, 0.7, fbm(dx / 70 + 21, dy / 70 + 17))
        const c2 = 1 - Math.abs(2 * vn2(wx / 22 + 3, wy / 22 + 7) - 1), w2 = 0.05 * cK * patch
        if (w2 > 0 && c2 > 1 - w2) { const t = (c2 - (1 - w2)) / w2; h -= 0.8 * t; brS *= 1 - 0.25 * t }
      }
      // pitting
      const pit = vn2(dx / 2.6 + 17, dy / 2.6 + 3)
      if (dmg && pit > 1 - 0.18 * (g.pits ?? 0.5)) h -= 1.2 * (g.pits ?? 0.5)
      // chipped edges: raised parts lose bits where a coarse noise says so
      if (dmg && h > 6) h -= (g.chips ?? 0.5) * 3 * ss(0.62, 0.8, fbm(dx / 11 + 1, dy / 11 + 9))
    }
    // use, not dirt (STONE.wear2, 0..1): random nicks and notches, and some surfaces rougher than
    // others; on the outer ring fully, in the symbol track and on the lips lightly (still clean-cut)
    let rough = 1
    if (ST.stone && ST.stone.wear2) {
      const Wk = ST.stone.wear2 * (r >= 958 ? 1 : 0.45)
      // where it is rough and where smooth
      const R = ss(0.35, 0.7, fbm(dx / 95 + 33, dy / 95 + 71))
      h += Wk * R * 1.1 * (vn2(dx / 1.6 + 5, dy / 1.6 + 9) - 0.5)
      brS *= 1 + Wk * R * 0.12 * (vn2(dx / 0.9 + 2, dy / 0.9 + 4) - 0.5)
      rough = 1 - 0.55 * Wk * R + 0.25 * Wk * (1 - R)
      // nicks: in a grid of cells, some cells hold a short notch at a random angle, length and depth
      const CS = 16, ci = Math.floor(dx / CS), cj = Math.floor(dy / CS)
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const a = ci + ox, b = cj + oy, hh = hash2(a * 1.31 + 7, b * 2.17 + 3)
        if (hh > 0.3 * Wk * (0.5 + R)) continue
        const cxn = (a + hash2(a + 0.5, b + 9.1)) * CS, cyn = (b + hash2(a + 4.2, b + 0.7)) * CS
        const an = hash2(a + 2.9, b + 5.3) * Math.PI, L = 3 + 10 * hash2(a + 8.1, b + 1.9), dep = 0.6 + 2.2 * hash2(a + 3.3, b + 6.6)
        const ux = Math.cos(an), uy = Math.sin(an), qx = dx - cxn, qy = dy - cyn
        const along = qx * ux + qy * uy, across = Math.abs(-qx * uy + qy * ux)
        if (Math.abs(along) < L && across < 1.4) { const t = (1 - across / 1.4) * (1 - (Math.abs(along) / L) ** 4); h -= dep * t; brS *= 1 - 0.12 * t }
      }
    }
    alb = alb.map((v) => (v * brS) / br)
    H[p] = h; WEAR[p] = fbm(dx / 23 + 9, dy / 23 + 4)
    if (ST.crystal) { const c = Math.abs(Math.sin((dx * 0.8 + dy * 0.3) * 0.9 + 3 * fbm(dx / 9, dy / 9))) ; alb = alb.map((v) => v * (0.9 + 0.12 * (c > 0.9 ? 1 : 0))) }
    ALB[p * 3] = alb[0] * br; ALB[p * 3 + 1] = alb[1] * br; ALB[p * 3 + 2] = alb[2] * br
    SPEC[p] = rough * ST.spec * sp * (0.7 + 0.35 * vnoise(r * 4.7)) * (0.75 + 0.5 * wear) * scr; SHIN[p] = sh; EMI[p] = em
    if (ecol) { EMC[p * 3] = ecol[0]; EMC[p * 3 + 1] = ecol[1]; EMC[p * 3 + 2] = ecol[2] }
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
// LROT=deg turns the light about the view axis (for a gate shown turned, e.g. the opening's)
const L = (() => { const f = ((+process.env.LROT || 0) * Math.PI) / 180, v0 = [-0.42, -0.62, 0.66], v = [v0[0] * Math.cos(f) - v0[1] * Math.sin(f), v0[0] * Math.sin(f) + v0[1] * Math.cos(f), v0[2]], n = Math.hypot(...v); return v.map((x) => x / n) })()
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
    const ao = cl(1 - (ST.ao ?? 0.16) * Math.max(0, BH[p] - H[p]), 0.25, 1)
    const o = p * 4
    for (let k = 0; k < 3; k++) {
      const v = ALB[p * 3 + k] * (0.32 * ao + 1.05 * diff) + spec * 0.85 + SPEC[p] * 0.08 * sky * ao
      // patina settles in the cavities and in patches
      const pw = cl((Math.max(0, BH[p] - H[p] - 1.2) * 0.22 + ss(0.56, 0.8, WEAR[p]) * 0.7) * ST.pat)
      const pv = v * (1 - pw) + ST.patina[k] * (0.35 + 0.6 * diff) * pw
      out[o + k] = Math.round(cl(pv) * 255)
    }
    // the inlay's warm glow, the chevrons' colour
    if (EMC[p * 3] || EMC[p * 3 + 1]) for (let k = 0; k < 3; k++) out[o + k] = Math.min(255, out[o + k] * 0.35 + EMC[p * 3 + k] * 255)
    const e = EMI[p]
    if (e > 0) for (let k = 0; k < 3; k++) out[o + k] = Math.min(255, out[o + k] + e * 255 * ECOL[k])
    out[o + 3] = Math.round(ALPHA[p] * 255)
  }

// ---- the symbols, one per cell, with a soft shadow into the track
const gl = await sharp(GLYPHS).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const GW = gl.info.width, GH = gl.info.height, GD = gl.data, SPR = 130, YC = 67.5, RC = 899.5, GS = CELLS < 40 ? 1.2 : 1 // centred in the track; bigger in bigger cells
const gs = (x, y, k) => {
  if (x < 0 || y < 0 || x >= GW - 1 || y >= GH - 1) return 0
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = (y0 * GW + x0) * 4 + k
  return GD[q] * (1 - fx) * (1 - fy) + GD[q + 4] * fx * (1 - fy) + GD[q + GW * 4] * (1 - fx) * fy + GD[q + GW * 4 + 4] * fx * fy
}
const glyphAt = (r, th, k) => {
  const cell = Math.round(th / CD), c = ((cell % CELLS) + CELLS) % CELLS, dth = th - cell * CD
  const x = SPR / 2 + (dth * Math.PI * RC) / 180 / GS, y = YC + (RC - r) / GS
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

if (ISOLATE) out.fill(0)
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const dx = (i + 0.5 - N / 2) / S, dy = (j + 0.5 - N / 2) / S, r = Math.hypot(dx, dy)
    if (CV || r < 870 || r > R_OUT + 8) continue
    const th = (Math.atan2(dx, -dy) * 180) / Math.PI
    const phi = ((((th + 20) % 40) + 40) % 40) - 20
    if (Math.abs(phi) > 13) continue
    const m = -Math.abs(phi) // the left half, mirrored onto the right
    // scaled about its own centre (the lamp), not about the gate's
    const rs = rsOf(r), pa = (m * r) / rs / CH.scale
    const ca = src(rs, pa, 3, AX) / 255
    const o = (j * N + i) * 4
    // its glow on the ring round the lamp
    if (CH.glow && !ISOLATE) { const d = Math.hypot((phi * Math.PI * r) / 180, r - (lampR + SH)), g = CH.glow * Math.exp(-((d / 70) ** 2)) * (1 - ca); for (let k = 0; k < 3; k++) out[o + k] = Math.min(255, out[o + k] + g * 255 * [1, 0.45, 0.12][k]) }
    // its shadow on the ring (the light comes from the upper left)
    if (CH.shadow && !ISOLATE) {
      const sx = dx + 5, sy = dy + 7, sr = Math.hypot(sx, sy), sth = (Math.atan2(sx, -sy) * 180) / Math.PI, sph = -Math.abs(((((sth + 20) % 40) + 40) % 40) - 20)
      const sr2 = rsOf(sr), sp2 = (sph * sr) / sr2 / CH.scale
      const sa = Math.max(src(sr2, sp2, 3, AX), src(sr2 + 3, sp2, 3, AX)) / 255 * (1 - ca)
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(out[o + k] * (1 - CH.shadow * 0.7 * sa))
    }
    if (ca <= 0) continue
    const ra = out[o + 3] / 255, na = ca + ra * (1 - ca)
    let c = [0, 1, 2].map((k) => src(rs, pa, k, AX))
    const lamp = srcL(LAMP, rs, pa), lights = srcL(LIGHTS, rs, pa) * (1 - lamp), metal = 1 - Math.max(lamp, lights)
    const l = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2], gm = (STEEL[0] + STEEL[1] + STEEL[2]) / 3
    // its metal in the gate's metal: the same hue, its own light and shade
    const g = STEEL.map((v) => Math.pow(l / 255, CH.contrast) * 255 * (v / gm) * CH.bright)
    c = c.map((v, k) => (v * (1 - CH.match * metal) + g[k] * CH.match * metal) * (1 + (CH.warm[k] - 1) * metal))
    c = c.map((v, k) => v * (1 + (CH.lamp[k] - 1) * lamp))
    if (LEM) {
      const ba = lemAt(LEMBUF.ra, rs, pa) * (1 - lamp) * (1 - lights), bb = lemAt(LEMBUF.rb, rs, pa) * (1 - lamp) * (1 - lights)
      const [ia, ib] = LEM.order === "dark-hi" ? [-LEM.dark, LEM.hi] : [LEM.hi, -LEM.dark]
      for (let k = 0; k < 3; k++) { c[k] *= 1 + ba * ia + bb * ib; if (ba * ia > 0) c[k] = Math.min(255, c[k] + 60 * ba * ia) }
    }
    if (CH.lights !== 1) c = c.map((v, k) => v * (1 - lights) + (v * CH.lights + g[k] * (1 - CH.lights)) * lights)
    for (let k = 0; k < 3; k++) out[o + k] = Math.round(cl((c[k] * ca + out[o + k] * ra * (1 - ca)) / na, 0, 255))
    out[o + 3] = Math.round(na * 255)
  }
await sharp(out, { raw: { width: N, height: N, channels: 4 } }).png().toFile(OUT)
console.log(`${OUT}: ${N}x${N}, chevron axis ${AX.toFixed(2)} deg off the opening's`)
