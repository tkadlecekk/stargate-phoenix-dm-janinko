// Cut the chevron that locks in the opening shot out of the opening picture as three layers with
// the same box (all laid at the same x, y over the picture):
//   intro-ring-chevron-bed.png  what lies under the chevron (the outer ring copied from beside it),
//                               so the chevron can move without leaving a hole
//   intro-ring-chevron-plate.png the lamp plate inside the V (stays put)
//   intro-ring-chevron.png      the lock: the V around the plate (moves)
//   intro-ring-chevron-lamp.png the chevron's lamp lit (orange), with a soft glow
//   intro-ring-chevron-lights.png the lock's own small lamps lit (shown while it is open)
// Usage: node scripts/ring-chevron.mjs [debug.png]
import { createRequire } from "node:module"
const sharp = createRequire(import.meta.url)("sharp")
const ROOT = new URL("..", import.meta.url).pathname
const ART = ROOT + "sessions/art/"
const OUT = process.env.OUT_DIR ? process.env.OUT_DIR.replace(/\/?$/, "/") : ART // LIGHT_DESIGN mocks go elsewhere
const CX = 1212.4, CY = 1067 // ring centre (fitted on the inner edge, rms 1.2 px)
const C = -56.05 // the chevron's clock angle (picture turned by -16 degrees)
// the layers' box in the picture, and the outlines in it (px, traced on a 4x enlargement)
const X0 = 215, Y0 = 330, BW = 258, BH = 278
// the two bars of the V and the lamp plate between them, up to the gate's outer rim
const CHEVRON = [[137, 110], [155, 82], [172, 65], [190, 96], [186, 106], [210, 185], [217, 206], [210, 214], [150, 219], [100, 227], [52, 241], [45, 234], [60, 209], [77, 186], [85, 180]]
const LAMP = [[138, 109], [84, 182], [183, 189]] // the whole plate lights
// the fixed lamp plate inside the V, up to the bars' inner edges; the rest of CHEVRON is the lock
const PLATE = [[140, 104], [79, 184], [185, 190]] // includes the rim line along its outer side
const BESIDE = 7.2 // the bed is copied from this many degrees beside the chevron, on the same side
const svgPoly = (poly, fill) => `<polygon points="${poly.map(([x, y]) => `${x},${y}`).join(" ")}" fill="${fill}"/>`
const { data, info } = await sharp(process.env.RING_IMAGE || ART + "intro-ring.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width, H = info.height
const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${BW}" height="${BH}">${body}</svg>`)
const mask = async (poly, grow = 0, blur = 0.6) => {
  let m = sharp(svg(svgPoly(poly, "#fff") + (grow ? `` : ""))).greyscale()
  if (blur) m = m.blur(blur)
  return (await m.raw().toBuffer())
}
const bilinear = (sx, sy, k) => {
  const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0
  const p = (yy, xx) => data[(Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))) * 3 + k]
  return (p(y0, x0) * (1 - fx) + p(y0, x0 + 1) * fx) * (1 - fy) + (p(y0 + 1, x0) * (1 - fx) + p(y0 + 1, x0 + 1) * fx) * fy
}
// glow colour by intensity: dark red -> orange -> yellow -> near white
const ramp = (I) => {
  const st = [[0, [40, 6, 2]], [0.35, [150, 38, 6]], [0.7, [235, 100, 18]], [1.05, [255, 170, 55]], [1.6, [255, 236, 190]]]
  let a = st[0], b = st[st.length - 1]
  for (let n = 0; n < st.length - 1; n++) if (I >= st[n][0] && I <= st[n + 1][0]) { a = st[n]; b = st[n + 1] }
  const u = Math.max(0, Math.min(1, (I - a[0]) / (b[0] - a[0] || 1)))
  return a[1].map((c, k) => c + (b[1][k] - c) * u)
}
const segDist0 = (px, py, [x1, y1, x2, y2]) => {
  const vx = x2 - x1, vy = y2 - y1, u = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / (vx * vx + vy * vy)))
  return Math.hypot(px - x1 - u * vx, py - y1 - u * vy)
}
const chevA = await mask(CHEVRON)
// the bed has the chevron's own outline, so at rest the chevron covers it exactly
const bedA = chevA
// the lamp burns hottest in its middle
const LC = [0, 1].map((k) => LAMP.reduce((s, p) => s + p[k], 0) / LAMP.length)
const LR = Math.max(...LAMP.map(([x, y]) => Math.hypot(x - LC[0], y - LC[1])))
const lampA = await mask(LAMP, 0, 1.2)
const plateA = await mask(PLATE, 0, 0.6)
const plate = Buffer.alloc(BW * BH * 4)
const chev = Buffer.alloc(BW * BH * 4), bed = Buffer.alloc(BW * BH * 4), lamp = Buffer.alloc(BW * BH * 4)
for (let j = 0; j < BH; j++)
  for (let i = 0; i < BW; i++) {
    const x = X0 + i, y = Y0 + j, o = (j * BW + i) * 4, m = j * BW + i
    if (x < 0 || y < 0 || x >= W || y >= H) continue
    const src = (y * W + x) * 3
    // chevron: the picture under the mask
    // the lock: the V's bars, without the plate; the plate stays put
    chev[o] = data[src]; chev[o + 1] = data[src + 1]; chev[o + 2] = data[src + 2]; chev[o + 3] = Math.round(chevA[m] * (1 - plateA[m] / 255))
    plate[o] = data[src]; plate[o + 1] = data[src + 1]; plate[o + 2] = data[src + 2]; plate[o + 3] = Math.min(chevA[m], plateA[m])
    // bed: the same radius, BESIDE degrees further out on the same side of the centre line
    const dx = x - CX, dy = y - CY, r = Math.hypot(dx, dy)
    const a = (Math.atan2(dx, -dy) * 180) / Math.PI
    const a2 = ((a + (a >= C ? BESIDE : -BESIDE)) * Math.PI) / 180
    const sx = CX + r * Math.sin(a2), sy = CY - r * Math.cos(a2)
    // darkened: what shows when the chevron lifts reads as the shadowed socket it sits in
    for (let k = 0; k < 3; k++) bed[o + k] = Math.round(0.3 * bilinear(sx, sy, k))
    bed[o + 3] = bedA[m]
    // lamp: the plate is a faceted amber lens in a metal rim, lit from behind. The lens keeps
    // its facets (the picture's shading, amplified) and burns hottest in the middle; the metal
    // rim round it stays metal, only catching an orange reflection.
    const L = (0.3 * data[src] + 0.59 * data[src + 1] + 0.11 * data[src + 2]) / 255
    const core = Math.max(0, 1 - Math.hypot(i - LC[0], j - LC[1]) / LR) // 1 in the middle, 0 at the corners
    const edge = Math.min(...LAMP.map((p, n) => segDist0(i + 0.5, j + 0.5, [...p, ...LAMP[(n + 1) % LAMP.length]])))
    const glass = Math.max(0, Math.min(1, (edge - 3.5) / 3)) // 0 on the rim, 1 on the lens
    // smoked glass lit from behind (proposal 8): deep red-orange in the corners, a hot spot in
    // the middle, the facet ridges and scratches (the picture's bright lines) burning brighter
    const I = Math.min(1.6, (0.1 + 2.6 * L) * (0.2 + 1.1 * Math.pow(core, 1.4)) + 0.9 * Math.pow(core, 6))
    const lens = ramp(I)
    // the metal rim: metal, with a hot orange line along its inner edge where the glass meets it
    const lip = Math.max(0, 1 - Math.abs(edge - 3.2) / 1.6)
    const rim = [0, 1, 2].map((k) => data[src + k] * 0.62 + [255, 130, 40][k] * (0.06 + 0.7 * lip) * (0.35 + 0.65 * core))
    for (let k = 0; k < 3; k++) lamp[o + k] = Math.min(255, Math.round(glass * lens[k] + (1 - glass) * rim[k]))
    lamp[o + 3] = lampA[m]
  }
// the lock's own lights, let into the two legs of the V (dark glass when off), and a layer with
// them lit, which the renderer shows only while the lock is open. Each leg is given by its two long
// edges (measured on the lock's outline): a point is (u along the leg, f across it, 0 = the edge on
// the V's inside, 1 = the outer edge), so the lamps follow the leg whatever its taper.
// Each lamp is a capsule [x1, y1, x2, y2, half-width]; LIGHT_DESIGN picks one of the designs below.
// a leg: its two long edges as lines [point, direction], and its centre line from a to b; a point
// (u, f) lies on the perpendicular to the centre line at u, so "across" is square to the leg
const leg = (inner, outer, a, b) => (u, f) => {
  const c = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], dl = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = [-(b[1] - a[1]) / dl, (b[0] - a[0]) / dl]
  const hit = ([p, d]) => { const t = ((p[0] - c[0]) * d[1] - (p[1] - c[1]) * d[0]) / (n[0] * d[1] - n[1] * d[0]); return [c[0] + n[0] * t, c[1] + n[1] * t] }
  const pi = hit(inner), po = hit(outer)
  return [pi[0] + (po[0] - pi[0]) * f, pi[1] + (po[1] - pi[1]) * f]
}
// measured on the ORIGINAL picture (the visible flat face of each leg, from a luminance map; the
// lock's outline is no guide - the plate overlaps the right leg and the outline takes in the dark
// outer flank), checked by drawing the lines over a 5x enlargement
const EDGES = [
  // the right leg: inner edge x = 148 + 0.60 (y - 125), outer edge x = 175.5 + 0.51 (y - 125)
  [[[148, 125], [0.6, 1]], [[175.5, 125], [0.51, 1]]],
  // the bottom leg: inner (top) edge y = 185 + 0.045 (x - 80), outer edge y = 210 - 0.017 (x - 80)
  [[[80, 185], [1, 0.045]], [[80, 210], [1, -0.017]]],
]
const LEGS = [
  leg(...EDGES[0], [157.9, 118], [192.1, 180]),
  leg(...EDGES[1], [95, 197.7], [178, 198.75]),
]
// gate-style slits: each runs parallel to the gate's outer rim (square to the chevron's radial
// axis), from one long edge of the leg to the other, so a slit on one leg lines up with its
// partner on the other. r is the distance along the outward axis; the outermost slit sits at
// R_OUT (inside the bolts) and the rest step inwards by `pitch`.
// the chevron's own up: square to the line through the two legs' top bolts (153, 104) and (83, 197),
// so both legs' tops are level. The painted chevron is not symmetric: the ring's radius (C) and the
// bisector of its inner edges are 2.5 and 6 degrees off this and would start the slits lower on one leg.
const AXIS = -143.5 // degrees
const OUTWARD = [Math.cos((AXIS * Math.PI) / 180), Math.sin((AXIS * Math.PI) / 180)]
const TANGENT = [-OUTWARD[1], OUTWARD[0]] // across the V, from its bottom leg to its right leg
// the V's root: where the two inner edges meet
const V_ROOT = (() => { const [[p, d], [q, e]] = [EDGES[0][0], EDGES[1][0]]; const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0]); return [p[0] + d[0] * t, p[1] + d[1] * t] })()
// the legs widen towards the open end of the V: as painted at the root, WIDEN times as wide at the
// top (R_TOP), growing outwards (the inner edges round the plate stay)
const WIDEN = 1.3
const BEVEL = 4 // px of the inner edge's bevel, kept unstretched
const dot = (p, q) => p[0] * q[0] + p[1] * q[1]
const R_TOP = -184 // the legs' top bolts, along OUTWARD (both at -184 +- 0.5)
const R_OUT = -194
const dot0 = (p, q) => p[0] * q[0] + p[1] * q[1]
const grow = (r) => 1 + (WIDEN - 1) * Math.max(0, Math.min(1, (r - dot0(V_ROOT, OUTWARD)) / (R_TOP - dot0(V_ROOT, OUTWARD))))
const cutOld = (i, r) => EDGES[i].map(([p, d]) => { const t = (r - dot0(p, OUTWARD)) / dot0(d, OUTWARD); return [p[0] + d[0] * t, p[1] + d[1] * t] })
// a leg's cross-section at r, along the rim direction: [inner point, outer point] of the WIDENED leg
const cut = (i, r) => { const [pi, po] = cutOld(i, r), g = grow(r), l = Math.hypot(po[0] - pi[0], po[1] - pi[1]), k = (BEVEL + (l - BEVEL) * g) / l; return [pi, [pi[0] + (po[0] - pi[0]) * k, pi[1] + (po[1] - pi[1]) * k]] }
const rim = (i, { n = 6, pitch = 5, half = 1.2, half2 = half, start = 0, m = 0.03, gamma = 1, split = 0, double = 0, alt = 0 }) =>
  [...Array(n).keys()].flatMap((k) => {
    const t = n > 1 ? k / (n - 1) : 0, r = R_OUT - start - pitch * (n - 1) * t ** gamma, h = half + (half2 - half) * t
    const [pi, po] = cut(i, r), at = (f) => [pi[0] + (po[0] - pi[0]) * f, pi[1] + (po[1] - pi[1]) * f]
    const mm = alt && k % 2 ? alt : m
    const one = (dr) => { const [qi, qo] = cut(i, r + dr), a2 = (f) => [qi[0] + (qo[0] - qi[0]) * f, qi[1] + (qo[1] - qi[1]) * f]; return split ? [seg(a2(mm), a2(0.5 - split), h), seg(a2(0.5 + split), a2(1 - mm), h)] : [seg(a2(mm), a2(1 - mm), h)] }
    return double ? [...one(-double / 2), ...one(double / 2)] : one(0)
  })
const seg = (a, b, half) => [...a, ...b, half]
const along = (leg, f, count, len, half) => [...Array(count).keys()].map((n) => { const s = (n + 0.5) / count - len / 2; return seg(leg(s, f), leg(s + len, f), half) })
const across = (leg, count, f0, f1, half) => [...Array(count).keys()].map((n) => { const u = (n + 0.5) / count; return seg(leg(u, f0), leg(u, f1), half) })
const marks = (leg, count, half) => [...Array(count).keys()].flatMap((n) => { const u = (n + 0.5) / count; return [seg(leg(u - 0.06, 0.2), leg(u + 0.04, 0.45), half), seg(leg(u + 0.04, 0.45), leg(u - 0.06, 0.7), half)] })
// transverse slits from the leg's outer (wide) end towards its middle: n slits over u0..u1 (gamma > 1
// packs them tighter at the outer end), each from f0 to f1 across the leg at the first slit, easing
// to g0..g1 at the last
const slits = (L, { u0 = 0.03, u1 = 0.55, n = 9, f0 = 0.2, f1 = 0.8, g0 = f0, g1 = f1, half = 0.8, gamma = 1 }) =>
  [...Array(n).keys()].map((k) => { const t = n > 1 ? k / (n - 1) : 0, u = u0 + (u1 - u0) * t ** gamma; return seg(L(u, f0 + (g0 - f0) * t), L(u, f1 + (g1 - f1) * t), half) })
// flat-ended gate slits: { leg, r, half, f0, f1 } - a band |r' - r| <= half across the leg from f0 to
// f1 of its (widened) width, so each end runs parallel to the leg's edge instead of rounding off
const flat = (i, { n = 6, pitch = 6, half = 1.2, m = 0.04, split = 0 }) =>
  [...Array(n).keys()].flatMap((k) => {
    const r = R_OUT - pitch * k
    return split ? [{ leg: i, r, half, f0: m, f1: 0.5 - split }, { leg: i, r, half, f0: 0.5 + split, f1: 1 - m }] : [{ leg: i, r, half, f0: m, f1: 1 - m }]
  })
const DESIGNS = {
  1: (L) => along(L, 0.44, 3, 0.22, 2.6), // three capsules, a little towards the V's inside
  2: (L) => along(L, 0.5, 3, 0.22, 2.6), // three capsules, dead centre
  3: (L) => [seg(L(0.04, 0.45), L(0.96, 0.45), 2.0)], // one long strip
  4: (L) => across(L, 5, 0.22, 0.68, 1.4), // five slits across the leg
  5: (L) => across(L, 3, 0.18, 0.72, 2.2), // three broad bars across the leg
  6: (L) => across(L, 8, 0.25, 0.65, 0.9), // a fine grille of eight slits
  7: (L) => [0, 1, 2, 3].map((n) => { const p = L((n + 0.5) / 4, 0.45); return seg(p, p, 3.0) }), // four round lamps
  8: (L) => [seg(L(0.06, 0.3), L(0.94, 0.3), 1.1), seg(L(0.06, 0.62), L(0.94, 0.62), 1.1)], // two thin strips
  9: (L) => marks(L, 3, 1.2), // three small arrow marks pointing along the leg
  10: (L) => along(L, 0.44, 2, 0.36, 2.8), // two long capsules
  51: (L, i) => flat(i, { pitch: 6, half: 1.2, split: 0.06 }),
  52: (L, i) => flat(i, { pitch: 6, half: 1.0, split: 0.06 }),
  53: (L, i) => flat(i, { pitch: 7, half: 1.2, split: 0.06 }),
  54: (L, i) => flat(i, { pitch: 7, half: 1.2, split: 0.06 }),
  55: (L, i) => flat(i, { pitch: 6, half: 1.2 }),
  56: (L, i) => flat(i, { pitch: 6, half: 1.0 }),
  57: (L, i) => flat(i, { pitch: 7, half: 1.2 }),
  58: (L, i) => flat(i, { pitch: 7, half: 1.4 }),
  59: (L, i) => flat(i, { n: 5, pitch: 7, half: 1.4, split: 0.06 }),
  60: (L, i) => flat(i, { n: 7, pitch: 5.5, half: 1.0, split: 0.06 }),
  61: (L, i) => flat(i, { pitch: 6.5, half: 1.2, split: 0.1 }),
  62: (L, i) => flat(i, { pitch: 5, half: 1.2, split: 0.06 }),
  21: (L, i) => rim(i, { n: 6, pitch: 5, half: 1.2 }),
  22: (L, i) => rim(i, { n: 6, pitch: 4.5, half: 1.4 }),
  23: (L, i) => rim(i, { n: 6, pitch: 6, half: 1.0 }),
  24: (L, i) => rim(i, { n: 5, pitch: 6, half: 1.4 }),
  25: (L, i) => rim(i, { n: 5, pitch: 7, half: 1.8 }),
  26: (L, i) => rim(i, { n: 7, pitch: 4.5, half: 1.1 }),
  27: (L, i) => rim(i, { n: 7, pitch: 5.5, half: 1.3 }),
  28: (L, i) => rim(i, { n: 8, pitch: 4, half: 1.0 }),
  29: (L, i) => rim(i, { n: 8, pitch: 5, half: 1.2 }),
  30: (L, i) => rim(i, { n: 9, pitch: 4, half: 0.9 }),
  31: (L, i) => rim(i, { n: 10, pitch: 3.6, half: 0.8 }),
  32: (L, i) => rim(i, { n: 6, pitch: 5, half: 1.2, m: 0.12 }),
  33: (L, i) => rim(i, { n: 6, pitch: 5, half: 1.2, start: 8 }),
  34: (L, i) => rim(i, { n: 6, pitch: 5, half: 1.2, start: -3 }),
  35: (L, i) => rim(i, { n: 6, pitch: 5, half: 1.6, half2: 0.8 }),
  36: (L, i) => rim(i, { n: 6, pitch: 5, half: 0.8, half2: 1.6 }),
  37: (L, i) => rim(i, { n: 6, pitch: 6, half: 1.2, gamma: 1.6 }),
  38: (L, i) => rim(i, { n: 8, pitch: 5.5, half: 1.0 }),
  39: (L, i) => rim(i, { n: 4, pitch: 8, half: 2.4 }),
  40: (L, i) => rim(i, { n: 12, pitch: 3, half: 0.6 }),
  41: (L, i) => rim(i, { n: 6, pitch: 6, half: 0.55, double: 2.2 }),
  42: (L, i) => rim(i, { n: 6, pitch: 5, half: 1.2, alt: 0.22 }),
  43: (L, i) => rim(i, { n: 6, pitch: 5, half: 1.2, split: 0.06 }),
  44: (L, i) => rim(i, { n: 7, pitch: 5, half: 1.5 }),
  45: (L, i) => rim(i, { n: 5, pitch: 5, half: 1.0 }),
  46: (L, i) => rim(i, { n: 6, pitch: 4, half: 1.5 }),
  47: (L, i) => rim(i, { n: 8, pitch: 4.5, half: 1.4 }),
  48: (L, i) => rim(i, { n: 7, pitch: 4, half: 1.0 }),
  49: (L, i) => rim(i, { n: 6, pitch: 5.5, half: 1.6 }),
  50: (L, i) => rim(i, { n: 9, pitch: 4.5, half: 1.0 }),
  11: (L) => slits(L, { n: 9 }),
  12: (L) => slits(L, { n: 12, u1: 0.6, half: 0.6 }),
  13: (L) => slits(L, { n: 7, u1: 0.5, f0: 0.15, f1: 0.85, half: 1.0 }),
  14: (L) => slits(L, { n: 10, u1: 0.6, f0: 0.12, f1: 0.88, g0: 0.32, g1: 0.68 }), // shortening towards the middle
  15: (L) => slits(L, { n: 10, u1: 0.62, gamma: 1.5 }), // tighter at the outer end
  16: (L) => [...slits(L, { n: 9, f0: 0.14, f1: 0.44, half: 0.7 }), ...slits(L, { n: 9, f0: 0.56, f1: 0.86, half: 0.7 })], // two columns
  17: (L) => slits(L, { n: 8, f0: 0.08, f1: 0.92, half: 0.9 }), // nearly the full width
  18: (L) => slits(L, { n: 11, u1: 0.65, f0: 0.25, f1: 0.75, half: 0.7 }),
  19: (L) => slits(L, { n: 8, u1: 0.5, half: 1.2 }), // fewer, bolder
  20: (L) => slits(L, { n: 14, u1: 0.6, f0: 0.18, f1: 0.82, half: 0.5 }), // very fine
}
const DESIGN = process.env.LIGHT_DESIGN || "51"
const ALL = LEGS.flatMap((L, i) => DESIGNS[DESIGN](L, i))
const LIGHTS = ALL.filter(Array.isArray) // capsules
const BARS = ALL.filter((b) => !Array.isArray(b)) // flat-ended slits
// the recess round a lamp: its width (px) and whether a bright metal bezel rims it
const SOCKETS = { 52: [0.8, false], 54: [0.8, false], 56: [0.8, false], 58: [0.8, false], 59: [1.0, true], 60: [0.8, false], 61: [1.0, true] }
const [SOCKET, BEZEL] = SOCKETS[DESIGN] ?? [1.5, true]
// widen the legs in the lock layer: each pixel outside a leg's inner edge is taken from nearer
// that edge, along the rim direction - the face stretches by grow(r), what lies beyond it shifts
{
  const src = Buffer.from(chev)
  const sample = (x, y, k) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
    const at = (xx, yy) => (xx < 0 || yy < 0 || xx >= BW || yy >= BH ? 0 : src[(yy * BW + xx) * 4 + k] * (k === 3 ? 1 : src[(yy * BW + xx) * 4 + 3]))
    return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy
  }
  for (let j = 0; j < BH; j++)
    for (let i = 0; i < BW; i++) {
      const p = [i + 0.5, j + 0.5], leg = dot0([p[0] - V_ROOT[0], p[1] - V_ROOT[1]], TANGENT) > 0 ? 0 : 1
      const dir = leg === 0 ? TANGENT : [-TANGENT[0], -TANGENT[1]]
      const r = dot0(p, OUTWARD), [qi, qo] = cutOld(leg, r), g = grow(r)
      const d = dot0([p[0] - qi[0], p[1] - qi[1]], dir), wf = dot0([qo[0] - qi[0], qo[1] - qi[1]], dir)
      // the inner bevel (BEVEL px) stays as painted; the face beyond it stretches, the rest shifts
      if (d <= BEVEL || g === 1) continue
      const w = wf - BEVEL, e = d - BEVEL, sd = BEVEL + (e <= g * w ? e / g : e - (g - 1) * w)
      const sx = qi[0] + dir[0] * sd - 0.5, sy = qi[1] + dir[1] * sd - 0.5
      const o = (j * BW + i) * 4, a = sample(sx, sy, 3)
      for (let k = 0; k < 3; k++) chev[o + k] = a > 0 ? Math.round(sample(sx, sy, k) / a) : 0
      chev[o + 3] = Math.round(a)
    }
}

const segDist = (px, py, [x1, y1, x2, y2]) => {
  const vx = x2 - x1, vy = y2 - y1, l2 = vx * vx + vy * vy, u = l2 ? Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / l2)) : 0
  return Math.hypot(px - x1 - u * vx, py - y1 - u * vy)
}
const lockLit = Buffer.alloc(BW * BH * 4)
const lightA = new Uint8Array(BW * BH)
const lightW = new Float32Array(BW * BH) // 1 on a lamp's centre line, 0 at its edge
for (let j = 0; j < BH; j++)
  for (let i = 0; i < BW; i++) {
    const m = j * BW + i, o = m * 4
    let e = 99, w = 0 // e: distance outside the nearest lamp's edge
    for (const L of LIGHTS) { const d = segDist(i + 0.5, j + 0.5, L); if (d - L[4] < e) { e = d - L[4]; w = Math.max(0, 1 - d / L[4]) } }
    if (BARS.length) {
      const p = [i + 0.5, j + 0.5], leg = dot0([p[0] - V_ROOT[0], p[1] - V_ROOT[1]], TANGENT) > 0 ? 0 : 1, r = dot0(p, OUTWARD)
      const [pi, po] = cut(leg, r), len = Math.hypot(po[0] - pi[0], po[1] - pi[1]), f = dot0([p[0] - pi[0], p[1] - pi[1]], [(po[0] - pi[0]) / len, (po[1] - pi[1]) / len]) / len
      for (const b of BARS) {
        if (b.leg !== leg) continue
        const dr = Math.abs(r - b.r), eb = Math.max(dr - b.half, (b.f0 - f) * len, (f - b.f1) * len)
        if (eb < e) { e = eb; w = Math.max(0, 1 - dr / b.half) }
      }
    }
    if (e > SOCKET + 1.1) continue
    const glass = Math.max(0, Math.min(1, 0.5 - e)) // 1 inside the lamp, soft edge
    const socket = Math.max(0, Math.min(1, SOCKET - e)) * (1 - glass) // a dark recess round it
    const bezel = BEZEL ? Math.max(0, 1 - Math.abs(e - (SOCKET + 0.4)) / 0.7) : 0 // a thin bright metal rim round the socket
    // off: dark smoky amber glass in a shadowed socket, a metal bezel round it
    const off = [40, 22, 12]
    for (let k = 0; k < 3; k++) {
      const base = chev[o + k] * (1 - glass) * (1 - 0.7 * socket) + off[k] * glass
      chev[o + k] = Math.round(Math.min(255, base + bezel * 70 * (1 - glass)))
    }
    lightA[m] = Math.round(glass * 255)
    lightW[m] = w
  }
// lit: hot core, orange edge, and a little light on the leg round each lamp
const lgA = await sharp(Buffer.from(lightA), { raw: { width: BW, height: BH, channels: 1 } }).blur(4.5).raw().toBuffer()
for (let m = 0; m < BW * BH; m++) {
  const o = m * 4, g = (lgA[m] / 255) * (chev[o + 3] / 255), la = lightA[m] / 255
  if (la <= 0 && g <= 0.01) continue
  const core = ramp(0.55 + 1.0 * lightW[m]), glow = [255, 105, 20].map((c, k) => Math.min(255, chev[o + k] + c * 1.3 * g))
  for (let k = 0; k < 3; k++) lockLit[o + k] = Math.round(la * core[k] + (1 - la) * glow[k])
  lockLit[o + 3] = Math.round(Math.max(la, Math.min(1, g * 3)) * chev[o + 3])
}
// glow: the light the lamp throws on its own plate, added to the picture (baked; it rides with the
// plate, so it stays on the plate - the bars have their own lamps)
const glowA = await sharp(svg(svgPoly(LAMP, "#fff"))).greyscale().blur(7).raw().toBuffer()
const lampOut = Buffer.alloc(BW * BH * 4)
for (let m = 0; m < BW * BH; m++) {
  const o = m * 4, la = lamp[o + 3] / 255, g = (glowA[m] / 255) * (plateA[m] / 255)
  const glow = [255, 105, 20].map((c, k) => Math.min(255, chev[o + k] + c * 0.35 * g))
  const a = Math.max(la, Math.min(1, g * 4))
  if (a <= 0) continue
  for (let k = 0; k < 3; k++) lampOut[o + k] = Math.round(la * lamp[o + k] + (1 - la) * glow[k])
  lampOut[o + 3] = Math.round(a * 255)
}
const raw = { raw: { width: BW, height: BH, channels: 4 } }
await sharp(chev, raw).png().toFile(OUT + "intro-ring-chevron.png")
await sharp(plate, raw).png().toFile(OUT + "intro-ring-chevron-plate.png")
await sharp(bed, raw).png().toFile(OUT + "intro-ring-chevron-bed.png")
await sharp(lampOut, raw).png().toFile(OUT + "intro-ring-chevron-lamp.png")
await sharp(lockLit, raw).png().toFile(OUT + "intro-ring-chevron-lights.png")
// the chevron's outward direction (for the renderer's move), per pixel of travel
const t = (C * Math.PI) / 180
console.log(JSON.stringify({ x: X0, y: Y0, w: BW, h: BH, outward: [+Math.sin(t).toFixed(4), +(-Math.cos(t)).toFixed(4)] }))
const DEBUG = process.argv[2]
if (DEBUG) {
  const crop = await sharp(ART + "intro-ring.webp").extract({ left: X0, top: Y0, width: BW, height: BH }).png().toBuffer()
  const magenta = await sharp({ create: { width: BW, height: BH, channels: 3, background: "#f0f" } }).png().toBuffer()
  const tiles = [
    crop,
    await sharp(magenta).composite([{ input: ART + "intro-ring-chevron.png" }]).png().toBuffer(),
    await sharp(crop).composite([{ input: ART + "intro-ring-chevron-bed.png" }]).png().toBuffer(),
    await sharp(crop).composite([{ input: ART + "intro-ring-chevron-bed.png" }, { input: ART + "intro-ring-chevron-plate.png", left: Math.round(-8 * Math.sin(t)), top: Math.round(8 * Math.cos(t)) }, { input: ART + "intro-ring-chevron.png", left: Math.round(12 * Math.sin(t)), top: Math.round(-12 * Math.cos(t)) }, { input: ART + "intro-ring-chevron-lights.png", left: Math.round(12 * Math.sin(t)), top: Math.round(-12 * Math.cos(t)) }]).png().toBuffer(),
    await sharp(crop).composite([{ input: ART + "intro-ring-chevron-lamp.png" }]).png().toBuffer(),
  ]
  await sharp({ create: { width: BW * 5 + 40, height: BH, channels: 3, background: "#222" } })
    .composite(tiles.map((b, i) => ({ input: b, left: i * (BW + 10), top: 0 })))
    .png().toFile(DEBUG)
}
