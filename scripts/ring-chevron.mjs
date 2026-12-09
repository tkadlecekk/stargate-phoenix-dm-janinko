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
const { data, info } = await sharp(ART + "intro-ring.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true })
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
// the lock's own lights: a row of small lamps let into each bar of the V (dark glass when off),
// on the centre line of each bar's inner face (measured: right bar x = 164 + 0.53 (y - 140),
// bottom bar y = 198 + 0.02 (x - 100)), so they run straight along the bar,
// and a layer with them lit, which the renderer shows only while the lock is open
const LIGHTS = [
  ...[0, 1, 2].map((n) => { const s = 0.07 + n * 0.32, e = s + 0.2; const P = [155.5, 124], Q = [183.1, 176]; return [P[0] + (Q[0] - P[0]) * s, P[1] + (Q[1] - P[1]) * s, P[0] + (Q[0] - P[0]) * e, P[1] + (Q[1] - P[1]) * e] }),
  ...[0, 1, 2].map((n) => { const s = 0.07 + n * 0.32, e = s + 0.2; const P = [98, 198], Q = [184, 199.7]; return [P[0] + (Q[0] - P[0]) * s, P[1] + (Q[1] - P[1]) * s, P[0] + (Q[0] - P[0]) * e, P[1] + (Q[1] - P[1]) * e] }),
]
const segDist = (px, py, [x1, y1, x2, y2]) => {
  const vx = x2 - x1, vy = y2 - y1, u = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / (vx * vx + vy * vy)))
  return Math.hypot(px - x1 - u * vx, py - y1 - u * vy)
}
const HALF = 2.6 // half the width of a lamp, px (the right bar's face is only ~8 px wide at its foot)
const lockLit = Buffer.alloc(BW * BH * 4)
const lockLitN = [0, 1, 2].map(() => Buffer.alloc(BW * BH * 4))
const lightA = new Uint8Array(BW * BH)
const lightD = new Float32Array(BW * BH).fill(99)
const lightN = new Uint8Array(BW * BH) // which lamp of its bar (0 outer ... 2 inner, by the V's point)
for (let j = 0; j < BH; j++)
  for (let i = 0; i < BW; i++) {
    const m = j * BW + i, o = m * 4
    const ds = LIGHTS.map((L) => segDist(i + 0.5, j + 0.5, L))
    const d = Math.min(...ds)
    lightN[m] = ds.indexOf(d) % 3
    if (d > HALF + 2.6) continue
    const glass = Math.max(0, Math.min(1, HALF + 0.5 - d)) // 1 inside the lamp, soft edge
    const socket = Math.max(0, Math.min(1, HALF + 1.5 - d)) * (1 - glass) // a dark recess round it
    const bezel = Math.max(0, 1 - Math.abs(d - (HALF + 1.9)) / 0.7) // a thin bright metal rim round the socket
    // off: dark smoky amber glass in a shadowed socket, a metal bezel round it
    const off = [40, 22, 12]
    for (let k = 0; k < 3; k++) {
      const base = chev[o + k] * (1 - glass) * (1 - 0.7 * socket) + off[k] * glass
      chev[o + k] = Math.round(Math.min(255, base + bezel * 70 * (1 - glass)))
    }
    lightA[m] = Math.round(glass * 255)
    lightD[m] = d
  }
// lit: hot core, orange edge, and a little light on the bar round each lamp
const lgA = await sharp(Buffer.from(lightA), { raw: { width: BW, height: BH, channels: 1 } }).blur(4.5).raw().toBuffer()
for (let m = 0; m < BW * BH; m++) {
  const o = m * 4, g = (lgA[m] / 255) * (chev[o + 3] / 255), la = lightA[m] / 255
  if (la <= 0 && g <= 0.01) continue
  const w = Math.max(0, 1 - lightD[m] / HALF), core = ramp(0.55 + 1.0 * w), glow = [255, 105, 20].map((c, k) => Math.min(255, chev[o + k] + c * 1.3 * g))
  for (let k = 0; k < 3; k++) lockLit[o + k] = Math.round(la * core[k] + (1 - la) * glow[k])
  lockLit[o + 3] = Math.round(Math.max(la, Math.min(1, g * 3)) * chev[o + 3])
  // each lamp with the glow nearest to it, in its own layer, so they can light one after another
  let n = lightN[m]
  if (la <= 0) { let best = 99; for (let k = 0; k < LIGHTS.length; k++) { const dd = segDist((m % BW) + 0.5, Math.floor(m / BW) + 0.5, LIGHTS[k]); if (dd < best) { best = dd; n = k % 3 } } }
  lockLitN[n].set(lockLit.subarray(o, o + 4), o)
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
await sharp(chev, raw).png().toFile(ART + "intro-ring-chevron.png")
await sharp(plate, raw).png().toFile(ART + "intro-ring-chevron-plate.png")
await sharp(bed, raw).png().toFile(ART + "intro-ring-chevron-bed.png")
await sharp(lampOut, raw).png().toFile(ART + "intro-ring-chevron-lamp.png")
await sharp(lockLit, raw).png().toFile(ART + "intro-ring-chevron-lights.png")
for (const n of [0, 1, 2]) await sharp(lockLitN[n], raw).png().toFile(ART + `intro-ring-chevron-lights-${n + 1}.png`)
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
